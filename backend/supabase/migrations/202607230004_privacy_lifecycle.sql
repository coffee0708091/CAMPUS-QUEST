begin;

-- Private source rows never become the public representation. Visibility is
-- recorded on the experience, but every non-owner read goes through a derived,
-- immutable snapshot below.
alter table public.experiences
  add column if not exists visibility text not null default 'private',
  add column if not exists visibility_crew_id uuid,
  add column if not exists visibility_school_scope text,
  add column if not exists lifecycle_state text not null default 'active',
  add column if not exists trashed_at timestamptz,
  add column if not exists purge_after timestamptz,
  add column if not exists purge_requested_at timestamptz,
  add column if not exists purged_at timestamptz;

update public.experiences
set visibility = 'private'
where visibility is null
   or visibility not in ('private', 'crew', 'school', 'public');

update public.experiences
set lifecycle_state = 'active',
    trashed_at = null,
    purge_after = null,
    purge_requested_at = null,
    purged_at = null
where lifecycle_state is null
   or lifecycle_state not in ('active', 'trashed', 'purge_pending', 'purged');

alter table public.experiences
  alter column visibility set default 'private',
  alter column visibility set not null,
  alter column lifecycle_state set default 'active',
  alter column lifecycle_state set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.experiences'::regclass
      and conname = 'experiences_visibility_check'
  ) then
    alter table public.experiences
      add constraint experiences_visibility_check
      check (visibility in ('private', 'crew', 'school', 'public'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.experiences'::regclass
      and conname = 'experiences_visibility_crew_fkey'
  ) then
    alter table public.experiences
      add constraint experiences_visibility_crew_fkey
      foreign key (visibility_crew_id)
      references public.crews(id) on delete set null;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.experiences'::regclass
      and conname = 'experiences_visibility_scope_check'
  ) then
    alter table public.experiences
      add constraint experiences_visibility_scope_check
      check (
        (visibility = 'crew'
          and visibility_crew_id is not null
          and visibility_school_scope is null)
        or
        (visibility = 'school'
          and visibility_crew_id is null
          and visibility_school_scope is not null)
        or
        (visibility in ('private', 'public')
          and visibility_crew_id is null
          and visibility_school_scope is null)
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.experiences'::regclass
      and conname = 'experiences_lifecycle_state_check'
  ) then
    alter table public.experiences
      add constraint experiences_lifecycle_state_check
      check (lifecycle_state in ('active', 'trashed', 'purge_pending', 'purged'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.experiences'::regclass
      and conname = 'experiences_lifecycle_timestamps_check'
  ) then
    alter table public.experiences
      add constraint experiences_lifecycle_timestamps_check
      check (
        (lifecycle_state = 'active'
          and trashed_at is null
          and purge_after is null
          and purge_requested_at is null
          and purged_at is null)
        or
        (lifecycle_state = 'trashed'
          and trashed_at is not null
          and purge_after is not null
          and purge_requested_at is null
          and purged_at is null)
        or
        (lifecycle_state = 'purge_pending'
          and trashed_at is not null
          and purge_after is not null
          and purge_requested_at is not null
          and purged_at is null)
        or
        (lifecycle_state = 'purged'
          and trashed_at is not null
          and purge_after is not null
          and purge_requested_at is not null
          and purged_at is not null)
      );
  end if;
end;
$$;

create index if not exists experiences_user_lifecycle_idx
  on public.experiences (user_id, lifecycle_state, created_at desc);
create index if not exists experiences_trash_retention_idx
  on public.experiences (purge_after)
  where lifecycle_state in ('trashed', 'purge_pending');
create index if not exists experiences_visibility_crew_idx
  on public.experiences (visibility_crew_id)
  where visibility = 'crew';

-- The outbox is the database authority for deletion. Storage cleanup happens
-- only after the source row is locked and the deletion intent is committed.
create table if not exists public.storage_deletion_outbox (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null check (char_length(bucket_id) between 1 and 100),
  object_name text not null check (char_length(object_name) between 1 and 500),
  experience_id uuid,
  user_id uuid not null,
  reason text not null check (reason in ('draft_discarded', 'experience_purged')),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'deleted', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  claimed_at timestamptz,
  deleted_at timestamptz,
  last_error_code text check (
    last_error_code is null
    or (
      char_length(last_error_code) between 1 and 64
      and last_error_code ~ '^[A-Z0-9_]+$'
    )
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, object_name)
);

create index if not exists storage_deletion_outbox_pending_idx
  on public.storage_deletion_outbox (available_at, created_at)
  where status in ('pending', 'failed');
create index if not exists storage_deletion_outbox_experience_idx
  on public.storage_deletion_outbox (experience_id, created_at desc)
  where experience_id is not null;

create schema if not exists internal;
revoke all on schema internal from public, anon, authenticated;
grant usage on schema internal to service_role;

create or replace function internal.enqueue_experience_storage_deletions(
  p_experience_id uuid,
  p_user_id uuid,
  p_reason text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_reason not in ('draft_discarded', 'experience_purged') then
    raise exception using errcode = 'P0001', message = 'INVALID_DELETION_REASON';
  end if;

  insert into public.storage_deletion_outbox (
    bucket_id, object_name, experience_id, user_id, reason
  )
  select
    'experience-files',
    storage_object.object_name,
    p_experience_id,
    p_user_id,
    p_reason
  from (
    select a.storage_key as object_name
    from public.experience_attachments a
    where a.experience_id = p_experience_id
      and a.user_id = p_user_id
    union
    select e.file_path
    from public.experiences e
    where e.id = p_experience_id
      and e.user_id = p_user_id
      and e.file_path is not null
  ) storage_object
  on conflict (bucket_id, object_name) do update set
    experience_id = excluded.experience_id,
    user_id = excluded.user_id,
    reason = excluded.reason,
    status = case
      when public.storage_deletion_outbox.status = 'deleted' then 'deleted'
      else 'pending'
    end,
    available_at = case
      when public.storage_deletion_outbox.status = 'deleted'
        then public.storage_deletion_outbox.available_at
      else now()
    end,
    claimed_at = case
      when public.storage_deletion_outbox.status = 'deleted'
        then public.storage_deletion_outbox.claimed_at
      else null
    end,
    last_error_code = case
      when public.storage_deletion_outbox.status = 'deleted'
        then public.storage_deletion_outbox.last_error_code
      else null
    end,
    updated_at = now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function internal.enqueue_experience_storage_deletions(uuid, uuid, text)
  from public, anon, authenticated, service_role;

-- Replace the 002 hard delete with a DB-first, transactional outbox handoff.
create or replace function public.discard_experience_draft(
  p_experience_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_status text;
  v_lifecycle_state text;
  v_active_job boolean := false;
  v_outbox_count integer;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select e.status, e.lifecycle_state
  into v_status, v_lifecycle_state
  from public.experiences e
  where e.id = p_experience_id and e.user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_lifecycle_state <> 'active' or v_status not in ('draft', 'failed') then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;

  if to_regclass('public.analysis_jobs') is not null then
    execute
      'select exists (
         select 1
         from public.analysis_jobs
         where experience_id = $1
           and status in (''queued'', ''processing'')
       )'
    into v_active_job
    using p_experience_id;
  end if;

  if v_active_job then
    raise exception using errcode = 'P0001', message = 'ANALYSIS_JOB_ACTIVE';
  end if;

  v_outbox_count := internal.enqueue_experience_storage_deletions(
    p_experience_id,
    v_user_id,
    'draft_discarded'
  );

  delete from public.experiences
  where id = p_experience_id and user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'experience_id', p_experience_id,
    'storage_deletion_pending', v_outbox_count
  );
end;
$$;

-- Authenticated users must never delete Storage first. The service-role outbox
-- consumer is the only Storage deletion path.
drop policy if exists experience_files_delete_unconfirmed_own on storage.objects;

-- Versioned, derived-only publication. No source text, Storage key, attachment
-- metadata, provider identifier, or raw analysis JSON is accepted here.
create table if not exists public.experience_public_snapshots (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  snapshot_version integer not null check (snapshot_version > 0),
  source_experience_version integer not null check (source_experience_version > 0),
  request_id uuid not null unique,
  publication_state text not null default 'staged'
    check (publication_state in ('staged', 'published', 'superseded', 'withdrawn')),
  visibility text not null default 'private'
    check (visibility in ('private', 'crew', 'school', 'public')),
  crew_id uuid references public.crews(id) on delete set null,
  school_scope text,
  title text not null check (char_length(title) between 1 and 120),
  summary text not null check (char_length(summary) between 1 and 1000),
  body text check (body is null or char_length(body) between 1 and 5000),
  tags text[] not null default '{}'::text[] check (cardinality(tags) <= 20),
  category text check (
    category is null
    or category in ('study', 'play', 'community', 'project', 'career')
  ),
  activity_type text check (
    activity_type is null
    or activity_type in (
      'project', 'competition', 'club', 'course', 'volunteer',
      'internship', 'part_time', 'research', 'certificate', 'other'
    )
  ),
  owner_approved_at timestamptz,
  published_at timestamptz,
  superseded_at timestamptz,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  unique (experience_id, snapshot_version),
  constraint experience_public_snapshots_experience_owner_fkey
    foreign key (experience_id, owner_id)
    references public.experiences(id, user_id) on delete cascade,
  constraint experience_public_snapshots_scope_check check (
    (visibility = 'crew' and crew_id is not null and school_scope is null)
    or
    (visibility = 'school' and crew_id is null and school_scope is not null)
    or
    (visibility in ('private', 'public') and crew_id is null and school_scope is null)
  ),
  constraint experience_public_snapshots_publication_check check (
    (publication_state = 'staged'
      and owner_approved_at is null
      and published_at is null
      and superseded_at is null
      and withdrawn_at is null)
    or
    (publication_state = 'published'
      and owner_approved_at is not null
      and published_at is not null
      and superseded_at is null
      and withdrawn_at is null)
    or
    (publication_state = 'superseded'
      and owner_approved_at is not null
      and published_at is not null
      and superseded_at is not null
      and withdrawn_at is null)
    or
    (publication_state = 'withdrawn'
      and owner_approved_at is not null
      and published_at is not null
      and superseded_at is null
      and withdrawn_at is not null)
  )
);

create unique index if not exists experience_public_snapshots_one_published_idx
  on public.experience_public_snapshots (experience_id)
  where publication_state = 'published';
create index if not exists experience_public_snapshots_owner_idx
  on public.experience_public_snapshots (owner_id, created_at desc);
create index if not exists experience_public_snapshots_public_idx
  on public.experience_public_snapshots (published_at desc)
  where publication_state = 'published' and visibility = 'public';
create index if not exists experience_public_snapshots_crew_idx
  on public.experience_public_snapshots (crew_id, published_at desc)
  where publication_state = 'published' and visibility = 'crew';
create index if not exists experience_public_snapshots_school_idx
  on public.experience_public_snapshots (school_scope, published_at desc)
  where publication_state = 'published' and visibility = 'school';

create table if not exists public.experience_publication_reviews (
  snapshot_id uuid primary key
    references public.experience_public_snapshots(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  scan_status text not null
    check (scan_status in ('clear', 'review_required', 'blocked')),
  sensitivity_labels text[] not null default '{}'::text[]
    check (cardinality(sensitivity_labels) <= 30),
  scanner_version text not null check (char_length(scanner_version) between 1 and 120),
  owner_acknowledged boolean not null default false,
  owner_approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists experience_publication_reviews_owner_idx
  on public.experience_publication_reviews (owner_id, created_at desc);

create or replace function public.current_user_school_scope()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_scope text;
begin
  if v_user_id is null
     or to_regclass('public.school_email_verifications') is null then
    return null;
  end if;

  execute
    'select lower(split_part(se.school_email, ''@'', 2))
     from public.school_email_verifications se
     where se.user_id = $1
       and se.verified_at is not null
     order by se.verified_at desc
     limit 1'
  into v_scope
  using v_user_id;

  return nullif(v_scope, '');
exception
  when undefined_column then
    return null;
end;
$$;

create or replace function public.can_view_experience_snapshot(
  p_experience_id uuid,
  p_owner_id uuid,
  p_publication_state text,
  p_visibility text,
  p_crew_id uuid,
  p_school_scope text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is not null and v_user_id = p_owner_id then
    return true;
  end if;

  if p_publication_state <> 'published'
     or not exists (
       select 1
       from public.experiences e
       where e.id = p_experience_id
         and e.lifecycle_state = 'active'
     ) then
    return false;
  end if;

  if p_visibility = 'public' then
    return true;
  end if;

  if v_user_id is null then
    return false;
  end if;

  if p_visibility = 'school' then
    return p_school_scope is not null
      and p_school_scope = public.current_user_school_scope();
  end if;

  if p_visibility = 'crew' then
    return p_crew_id is not null
      and exists (
        select 1
        from public.crew_members cm
        where cm.crew_id = p_crew_id
          and cm.user_id = v_user_id
      );
  end if;

  return false;
end;
$$;

create or replace function public.stage_experience_publication(
  p_experience_id uuid,
  p_request_id uuid,
  p_title text,
  p_summary text,
  p_body text,
  p_tags text[],
  p_category text,
  p_activity_type text,
  p_scan_status text,
  p_sensitivity_labels text[],
  p_scanner_version text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_experience public.experiences%rowtype;
  v_snapshot public.experience_public_snapshots%rowtype;
  v_snapshot_version integer;
  v_title text := btrim(coalesce(p_title, ''));
  v_summary text := btrim(coalesce(p_summary, ''));
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_category text := nullif(lower(btrim(coalesce(p_category, ''))), '');
  v_activity_type text := nullif(lower(btrim(coalesce(p_activity_type, ''))), '');
  v_scanner_version text := btrim(coalesce(p_scanner_version, ''));
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;

  select * into v_snapshot
  from public.experience_public_snapshots
  where request_id = p_request_id;

  if found then
    if v_snapshot.experience_id <> p_experience_id then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('ok', true, 'snapshot', to_jsonb(v_snapshot));
  end if;

  if p_request_id is null
     or char_length(v_title) not between 1 and 120
     or char_length(v_summary) not between 1 and 1000
     or (v_body is not null and char_length(v_body) > 5000)
     or p_tags is null
     or cardinality(p_tags) > 20
     or exists (
       select 1
       from unnest(p_tags) tag
       where char_length(btrim(coalesce(tag, ''))) not between 1 and 60
     )
     or (v_category is not null
       and v_category not in ('study', 'play', 'community', 'project', 'career'))
     or (v_activity_type is not null
       and v_activity_type not in (
         'project', 'competition', 'club', 'course', 'volunteer',
         'internship', 'part_time', 'research', 'certificate', 'other'
       ))
     or p_scan_status not in ('clear', 'review_required', 'blocked')
     or p_sensitivity_labels is null
     or cardinality(p_sensitivity_labels) > 30
     or exists (
       select 1
       from unnest(p_sensitivity_labels) label
       where label is null
          or char_length(label) not between 1 and 64
          or label !~ '^[A-Z0-9_]+$'
     )
     or (p_scan_status = 'clear' and cardinality(p_sensitivity_labels) <> 0)
     or (p_scan_status <> 'clear' and cardinality(p_sensitivity_labels) = 0)
     or char_length(v_scanner_version) not between 1 and 120 then
    raise exception using errcode = 'P0001', message = 'INVALID_PUBLICATION_SNAPSHOT';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.lifecycle_state <> 'active'
     or v_experience.status <> 'confirmed' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;

  select coalesce(max(s.snapshot_version), 0) + 1
  into v_snapshot_version
  from public.experience_public_snapshots s
  where s.experience_id = p_experience_id;

  insert into public.experience_public_snapshots (
    experience_id,
    owner_id,
    snapshot_version,
    source_experience_version,
    request_id,
    title,
    summary,
    body,
    tags,
    category,
    activity_type
  ) values (
    v_experience.id,
    v_experience.user_id,
    v_snapshot_version,
    v_experience.version,
    p_request_id,
    v_title,
    v_summary,
    v_body,
    array(select distinct btrim(tag) from unnest(p_tags) tag order by 1),
    v_category,
    v_activity_type
  )
  returning * into v_snapshot;

  insert into public.experience_publication_reviews (
    snapshot_id,
    owner_id,
    scan_status,
    sensitivity_labels,
    scanner_version
  ) values (
    v_snapshot.id,
    v_snapshot.owner_id,
    p_scan_status,
    p_sensitivity_labels,
    v_scanner_version
  );

  return jsonb_build_object(
    'ok', true,
    'snapshot', to_jsonb(v_snapshot),
    'review', jsonb_build_object(
      'scan_status', p_scan_status,
      'sensitivity_labels', p_sensitivity_labels
    )
  );
end;
$$;

create or replace function public.publish_experience_snapshot(
  p_snapshot_id uuid,
  p_expected_experience_version integer,
  p_visibility text,
  p_crew_id uuid default null,
  p_acknowledge_sensitive boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_snapshot public.experience_public_snapshots%rowtype;
  v_experience public.experiences%rowtype;
  v_review public.experience_publication_reviews%rowtype;
  v_visibility text := lower(btrim(coalesce(p_visibility, '')));
  v_school_scope text;
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_expected_experience_version is null
     or p_expected_experience_version < 1
     or v_visibility not in ('private', 'crew', 'school', 'public') then
    raise exception using errcode = 'P0001', message = 'INVALID_PUBLICATION';
  end if;

  select * into v_snapshot
  from public.experience_public_snapshots
  where id = p_snapshot_id and owner_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'SNAPSHOT_NOT_FOUND';
  end if;
  if v_snapshot.publication_state <> 'staged' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;

  select * into v_experience
  from public.experiences
  where id = v_snapshot.experience_id and user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.lifecycle_state <> 'active'
     or v_experience.status <> 'confirmed' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if v_experience.version <> p_expected_experience_version
     or v_snapshot.source_experience_version <> p_expected_experience_version then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
  end if;

  select * into v_review
  from public.experience_publication_reviews
  where snapshot_id = p_snapshot_id
  for update;

  if not found
     or v_review.scan_status = 'blocked'
     or (
       v_review.scan_status = 'review_required'
       and not coalesce(p_acknowledge_sensitive, false)
     ) then
    raise exception using errcode = 'P0001', message = 'PUBLICATION_REVIEW_REQUIRED';
  end if;

  if v_visibility = 'crew' then
    if p_crew_id is null
       or not exists (
         select 1
         from public.crew_members cm
         where cm.crew_id = p_crew_id and cm.user_id = v_user_id
       ) then
      raise exception using errcode = 'P0001', message = 'CREW_MEMBERSHIP_REQUIRED';
    end if;
  elsif p_crew_id is not null then
    raise exception using errcode = 'P0001', message = 'INVALID_VISIBILITY_SCOPE';
  end if;

  if v_visibility = 'school' then
    v_school_scope := public.current_user_school_scope();
    if v_school_scope is null then
      raise exception using errcode = 'P0001', message = 'VERIFIED_SCHOOL_EMAIL_REQUIRED';
    end if;
  end if;

  update public.experience_public_snapshots
  set publication_state = 'superseded',
      superseded_at = v_now
  where experience_id = v_snapshot.experience_id
    and publication_state = 'published';

  update public.experience_public_snapshots
  set publication_state = 'published',
      visibility = v_visibility,
      crew_id = case when v_visibility = 'crew' then p_crew_id else null end,
      school_scope = case when v_visibility = 'school' then v_school_scope else null end,
      owner_approved_at = v_now,
      published_at = v_now
  where id = p_snapshot_id
  returning * into v_snapshot;

  update public.experience_publication_reviews
  set owner_acknowledged = (
        v_review.scan_status = 'review_required'
        and coalesce(p_acknowledge_sensitive, false)
      ),
      owner_approved_at = v_now,
      updated_at = v_now
  where snapshot_id = p_snapshot_id;

  update public.experiences
  set visibility = v_visibility,
      visibility_crew_id = case when v_visibility = 'crew' then p_crew_id else null end,
      visibility_school_scope = case
        when v_visibility = 'school' then v_school_scope
        else null
      end,
      version = version + 1
  where id = v_snapshot.experience_id
  returning * into v_experience;

  return jsonb_build_object(
    'ok', true,
    'snapshot', to_jsonb(v_snapshot),
    'experience_version', v_experience.version
  );
end;
$$;

create or replace function public.withdraw_experience_publication(
  p_experience_id uuid,
  p_expected_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_experience public.experiences%rowtype;
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id and user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if p_expected_version is null or v_experience.version <> p_expected_version then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
  end if;

  update public.experience_public_snapshots
  set publication_state = 'withdrawn',
      withdrawn_at = v_now
  where experience_id = p_experience_id
    and publication_state = 'published';

  update public.experiences
  set visibility = 'private',
      visibility_crew_id = null,
      visibility_school_scope = null,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  return jsonb_build_object(
    'ok', true,
    'experience_id', p_experience_id,
    'visibility', 'private',
    'version', v_experience.version
  );
end;
$$;

-- Trash preserves source and scoring for restoration. Permanent purge is a
-- separate service action after an owner request or the retention deadline.
create or replace function public.trash_experience(
  p_experience_id uuid,
  p_expected_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_experience public.experiences%rowtype;
  v_active_job boolean := false;
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id and user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.lifecycle_state <> 'active'
     or v_experience.status = 'processing' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if p_expected_version is null or v_experience.version <> p_expected_version then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
  end if;

  if to_regclass('public.analysis_jobs') is not null then
    execute
      'select exists (
         select 1
         from public.analysis_jobs
         where experience_id = $1
           and status in (''queued'', ''processing'')
       )'
    into v_active_job
    using p_experience_id;
  end if;

  if v_active_job then
    raise exception using errcode = 'P0001', message = 'ANALYSIS_JOB_ACTIVE';
  end if;

  update public.experience_public_snapshots
  set publication_state = 'withdrawn',
      withdrawn_at = v_now
  where experience_id = p_experience_id
    and publication_state = 'published';

  update public.experiences
  set lifecycle_state = 'trashed',
      trashed_at = v_now,
      purge_after = v_now + interval '30 days',
      purge_requested_at = null,
      purged_at = null,
      visibility = 'private',
      visibility_crew_id = null,
      visibility_school_scope = null,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  return jsonb_build_object(
    'ok', true,
    'experience_id', p_experience_id,
    'lifecycle_state', v_experience.lifecycle_state,
    'restore_until', v_experience.purge_after,
    'version', v_experience.version
  );
end;
$$;

create or replace function public.restore_experience(
  p_experience_id uuid,
  p_expected_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_experience public.experiences%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id and user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.lifecycle_state <> 'trashed'
     or v_experience.purge_after <= now() then
    raise exception using errcode = 'P0001', message = 'RESTORE_WINDOW_EXPIRED';
  end if;
  if p_expected_version is null or v_experience.version <> p_expected_version then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
  end if;

  update public.experiences
  set lifecycle_state = 'active',
      trashed_at = null,
      purge_after = null,
      purge_requested_at = null,
      purged_at = null,
      visibility = 'private',
      visibility_crew_id = null,
      visibility_school_scope = null,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  return jsonb_build_object(
    'ok', true,
    'experience_id', p_experience_id,
    'lifecycle_state', v_experience.lifecycle_state,
    'visibility', v_experience.visibility,
    'version', v_experience.version
  );
end;
$$;

-- The caller must perform recent-user reauthentication before invoking this RPC.
-- The DB records intent; only service_role can execute the irreversible purge.
create or replace function public.request_experience_purge(
  p_experience_id uuid,
  p_expected_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_experience public.experiences%rowtype;
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id and user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.lifecycle_state <> 'trashed' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if p_expected_version is null or v_experience.version <> p_expected_version then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
  end if;

  update public.experiences
  set lifecycle_state = 'purge_pending',
      purge_requested_at = v_now,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  return jsonb_build_object(
    'ok', true,
    'experience_id', p_experience_id,
    'lifecycle_state', v_experience.lifecycle_state,
    'version', v_experience.version
  );
end;
$$;

-- Recalculation deliberately clears achievements that no longer meet their
-- threshold. The 002 refresh function preserves first_unlocked_at for history,
-- which is not sufficient for deletion reversal.
create or replace function public.recalculate_user_progress(
  p_user_id uuid,
  p_as_of timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_progress jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_user_id is null or p_as_of is null then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  v_progress := public.refresh_user_progress(p_user_id, p_as_of);

  update public.achievement_progress
  set current_tier = null,
      next_target = target_count,
      first_unlocked_at = null,
      updated_at = p_as_of
  where user_id = p_user_id
    and progress_value < target_count;

  delete from public.user_achievements ua
  where ua.user_id = p_user_id
    and not exists (
      select 1
      from public.achievement_progress ap
      where ap.user_id = ua.user_id
        and ap.achievement_id = ua.achievement_id
        and ap.progress_value >= ap.target_count
        and ap.first_unlocked_at is not null
    );

  return v_progress;
end;
$$;

-- Admin identities are provisioned out-of-band by the database owner. Runtime
-- roles cannot grant themselves access.
create table if not exists public.admin_role_assignments (
  user_id uuid not null references auth.users(id) on delete cascade,
  admin_role text not null
    check (admin_role in ('support_reader', 'privacy_officer', 'ops_auditor')),
  granted_by uuid references auth.users(id) on delete restrict,
  reason text not null check (char_length(reason) between 8 and 500),
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  primary key (user_id, admin_role),
  check (expires_at is null or expires_at > granted_at),
  check (revoked_at is null or revoked_at >= granted_at)
);

create index if not exists admin_role_assignments_active_idx
  on public.admin_role_assignments (user_id, admin_role, expires_at)
  where revoked_at is null;

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  actor_role text,
  action text not null check (
    char_length(action) between 1 and 80
    and action ~ '^[a-z0-9_]+$'
  ),
  target_type text not null check (
    char_length(target_type) between 1 and 80
    and target_type ~ '^[a-z0-9_]+$'
  ),
  target_id uuid,
  request_id uuid not null,
  reason text not null check (char_length(reason) between 8 and 500),
  outcome text not null check (outcome in ('allowed', 'denied', 'not_found')),
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_actor_idx
  on public.admin_audit_logs (actor_user_id, created_at desc);
create index if not exists admin_audit_logs_target_idx
  on public.admin_audit_logs (target_type, target_id, created_at desc);

create or replace function internal.has_active_admin_role(
  p_user_id uuid,
  p_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_role_assignments ar
    where ar.user_id = p_user_id
      and ar.admin_role = any(p_roles)
      and ar.revoked_at is null
      and (ar.expires_at is null or ar.expires_at > now())
  );
$$;

create or replace function internal.prevent_admin_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = 'ADMIN_AUDIT_IMMUTABLE';
end;
$$;

drop trigger if exists admin_audit_logs_immutable
  on public.admin_audit_logs;
create trigger admin_audit_logs_immutable
before update or delete on public.admin_audit_logs
for each row execute function internal.prevent_admin_audit_mutation();

create or replace function public.admin_read_experience_source(
  p_admin_user_id uuid,
  p_experience_id uuid,
  p_reason text,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_role text;
  v_experience public.experiences%rowtype;
  v_attachments jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_admin_user_id is null
     or p_experience_id is null
     or p_request_id is null
     or char_length(v_reason) not between 8 and 500 then
    raise exception using errcode = 'P0001', message = 'INVALID_ADMIN_ACCESS_REQUEST';
  end if;

  select ar.admin_role
  into v_role
  from public.admin_role_assignments ar
  where ar.user_id = p_admin_user_id
    and ar.admin_role in ('support_reader', 'privacy_officer')
    and ar.revoked_at is null
    and (ar.expires_at is null or ar.expires_at > now())
  order by case ar.admin_role when 'privacy_officer' then 1 else 2 end
  limit 1;

  if v_role is null then
    insert into public.admin_audit_logs (
      actor_user_id, actor_role, action, target_type, target_id,
      request_id, reason, outcome
    ) values (
      p_admin_user_id, null, 'read_experience_source', 'experience',
      p_experience_id, p_request_id, v_reason, 'denied'
    );
    return jsonb_build_object(
      'ok', false,
      'error', jsonb_build_object('code', 'ADMIN_ROLE_REQUIRED')
    );
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id;

  if not found or v_experience.lifecycle_state = 'purged' then
    insert into public.admin_audit_logs (
      actor_user_id, actor_role, action, target_type, target_id,
      request_id, reason, outcome
    ) values (
      p_admin_user_id, v_role, 'read_experience_source', 'experience',
      p_experience_id, p_request_id, v_reason, 'not_found'
    );
    return jsonb_build_object(
      'ok', false,
      'error', jsonb_build_object('code', 'EXPERIENCE_NOT_FOUND')
    );
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'storage_key', a.storage_key,
    'original_name', a.original_name,
    'declared_mime', a.declared_mime,
    'declared_size', a.declared_size,
    'verified_mime', a.verified_mime,
    'verified_size', a.verified_size,
    'sha256', a.sha256,
    'status', a.status
  ) order by a.sort_order), '[]'::jsonb)
  into v_attachments
  from public.experience_attachments a
  where a.experience_id = p_experience_id;

  insert into public.admin_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    request_id, reason, outcome
  ) values (
    p_admin_user_id, v_role, 'read_experience_source', 'experience',
    p_experience_id, p_request_id, v_reason, 'allowed'
  );

  return jsonb_build_object(
    'ok', true,
    'experience', to_jsonb(v_experience),
    'attachments', v_attachments
  );
end;
$$;

create or replace function public.purge_experience(
  p_experience_id uuid,
  p_requested_by uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_experience public.experiences%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_admin_purge boolean := false;
  v_retention_due boolean;
  v_active_job boolean := false;
  v_outbox_count integer;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_experience_id is null or char_length(v_reason) not between 8 and 500 then
    raise exception using errcode = 'P0001', message = 'INVALID_PURGE_REQUEST';
  end if;

  select e.user_id into v_user_id
  from public.experiences e
  where e.id = p_experience_id;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'error', jsonb_build_object('code', 'EXPERIENCE_NOT_FOUND')
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select * into v_experience
  from public.experiences
  where id = p_experience_id
  for update;

  v_retention_due := v_experience.lifecycle_state = 'trashed'
    and v_experience.purge_after <= v_now;
  v_admin_purge := p_requested_by is not null
    and p_requested_by <> v_experience.user_id
    and internal.has_active_admin_role(
      p_requested_by,
      array['privacy_officer']::text[]
    );

  if not (
    (v_experience.lifecycle_state = 'purge_pending'
      and (
        p_requested_by = v_experience.user_id
        or v_admin_purge
      ))
    or
    (v_retention_due
      and (
        p_requested_by is null
        or p_requested_by = v_experience.user_id
        or v_admin_purge
      ))
  ) then
    raise exception using errcode = 'P0001', message = 'PURGE_NOT_AUTHORIZED';
  end if;

  if to_regclass('public.analysis_jobs') is not null then
    execute
      'select exists (
         select 1
         from public.analysis_jobs
         where experience_id = $1
           and status in (''queued'', ''processing'')
       )'
    into v_active_job
    using p_experience_id;
  end if;

  if v_active_job then
    raise exception using errcode = 'P0001', message = 'ANALYSIS_JOB_ACTIVE';
  end if;

  v_outbox_count := internal.enqueue_experience_storage_deletions(
    p_experience_id,
    v_experience.user_id,
    'experience_purged'
  );

  if to_regprocedure(
    'public.purge_experience_derived_data(uuid,uuid)'
  ) is not null then
    execute
      'select public.purge_experience_derived_data($1, $2)'
    using p_experience_id, v_experience.user_id;
  else
    if to_regclass('public.activity_folder_experiences') is not null then
      execute
        'delete from public.activity_folder_experiences
         where experience_id = $1 and user_id = $2'
      using p_experience_id, v_experience.user_id;
    end if;
    if to_regclass('public.analysis_results') is not null then
      execute
        'delete from public.analysis_results
         where experience_id = $1 and user_id = $2'
      using p_experience_id, v_experience.user_id;
    end if;
  end if;

  delete from public.experience_public_snapshots
  where experience_id = p_experience_id;
  delete from public.score_events
  where experience_id = p_experience_id and user_id = v_experience.user_id;
  delete from public.processing_runs
  where experience_id = p_experience_id and user_id = v_experience.user_id;
  delete from public.experience_attachments
  where experience_id = p_experience_id and user_id = v_experience.user_id;

  update public.experiences
  set title = null,
      category = null,
      activity_type = null,
      study_play = null,
      activity_date = null,
      organization = null,
      description = null,
      evidence_type = null,
      confidence = null,
      needs_confirmation = true,
      source_text = '',
      source_text_legacy = null,
      file_path = null,
      file_name = null,
      file_mime = null,
      file_size = null,
      status = 'failed',
      processing_mode = null,
      processing_started_at = null,
      processing_attempts = 0,
      processing_request_id = null,
      error_code = 'PURGED',
      last_error = null,
      confirmed_at = null,
      visibility = 'private',
      visibility_crew_id = null,
      visibility_school_scope = null,
      lifecycle_state = 'purged',
      purge_requested_at = coalesce(purge_requested_at, v_now),
      purged_at = v_now,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  perform public.recalculate_user_progress(v_experience.user_id, v_now);

  if v_admin_purge then
    insert into public.admin_audit_logs (
      actor_user_id, actor_role, action, target_type, target_id,
      request_id, reason, outcome
    ) values (
      p_requested_by,
      'privacy_officer',
      'purge_experience',
      'experience',
      p_experience_id,
      gen_random_uuid(),
      v_reason,
      'allowed'
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'experience_id', p_experience_id,
    'lifecycle_state', v_experience.lifecycle_state,
    'storage_deletion_pending', v_outbox_count
  );
end;
$$;

alter table public.storage_deletion_outbox enable row level security;
alter table public.experience_public_snapshots enable row level security;
alter table public.experience_publication_reviews enable row level security;
alter table public.admin_role_assignments enable row level security;
alter table public.admin_audit_logs enable row level security;

drop policy if exists experience_public_snapshots_read on public.experience_public_snapshots;
create policy experience_public_snapshots_read
on public.experience_public_snapshots for select
to anon, authenticated
using (
  (select public.can_view_experience_snapshot(
    experience_id,
    owner_id,
    publication_state,
    visibility,
    crew_id,
    school_scope
  ))
);

drop policy if exists experience_publication_reviews_owner_read
  on public.experience_publication_reviews;
create policy experience_publication_reviews_owner_read
on public.experience_publication_reviews for select
to authenticated
using ((select auth.uid()) = owner_id);

revoke all on public.storage_deletion_outbox
  from public, anon, authenticated, service_role;
revoke all on public.experience_public_snapshots
  from public, anon, authenticated, service_role;
revoke all on public.experience_publication_reviews
  from public, anon, authenticated, service_role;
revoke all on public.admin_role_assignments
  from public, anon, authenticated, service_role;
revoke all on public.admin_audit_logs
  from public, anon, authenticated, service_role;

grant all on public.storage_deletion_outbox to service_role;
grant all on public.experience_public_snapshots to service_role;
grant all on public.experience_publication_reviews to service_role;
grant select on public.admin_role_assignments to service_role;
grant select, insert on public.admin_audit_logs to service_role;

-- Public consumers use the snapshot id; stable owner/source identifiers and
-- school scope remain internal to RLS and trusted RPCs.
grant select (
  id,
  snapshot_version,
  source_experience_version,
  publication_state,
  visibility,
  crew_id,
  title,
  summary,
  body,
  tags,
  category,
  activity_type,
  owner_approved_at,
  published_at,
  superseded_at,
  withdrawn_at,
  created_at
) on public.experience_public_snapshots to anon, authenticated;

grant select (
  snapshot_id,
  scan_status,
  sensitivity_labels,
  owner_acknowledged,
  owner_approved_at,
  created_at,
  updated_at
) on public.experience_publication_reviews to authenticated;

revoke all on function public.current_user_school_scope()
  from public, anon, authenticated, service_role;
revoke all on function public.can_view_experience_snapshot(
  uuid, uuid, text, text, uuid, text
) from public, anon, authenticated, service_role;
revoke all on function public.stage_experience_publication(
  uuid, uuid, text, text, text, text[], text, text, text, text[], text
) from public, anon, authenticated, service_role;
revoke all on function public.publish_experience_snapshot(
  uuid, integer, text, uuid, boolean
) from public, anon, authenticated, service_role;
revoke all on function public.withdraw_experience_publication(uuid, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.trash_experience(uuid, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.restore_experience(uuid, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.request_experience_purge(uuid, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.recalculate_user_progress(uuid, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function internal.has_active_admin_role(uuid, text[])
  from public, anon, authenticated, service_role;
revoke all on function internal.prevent_admin_audit_mutation()
  from public, anon, authenticated, service_role;
revoke all on function public.admin_read_experience_source(
  uuid, uuid, text, uuid
) from public, anon, authenticated, service_role;
revoke all on function public.purge_experience(uuid, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.discard_experience_draft(uuid)
  from public, anon, authenticated, service_role;

grant execute on function public.current_user_school_scope()
  to authenticated;
grant execute on function public.can_view_experience_snapshot(
  uuid, uuid, text, text, uuid, text
) to anon, authenticated;
grant execute on function public.stage_experience_publication(
  uuid, uuid, text, text, text, text[], text, text, text, text[], text
) to service_role;
grant execute on function public.publish_experience_snapshot(
  uuid, integer, text, uuid, boolean
) to authenticated;
grant execute on function public.withdraw_experience_publication(uuid, integer)
  to authenticated;
grant execute on function public.trash_experience(uuid, integer)
  to authenticated;
grant execute on function public.restore_experience(uuid, integer)
  to authenticated;
grant execute on function public.request_experience_purge(uuid, integer)
  to authenticated;
grant execute on function public.recalculate_user_progress(uuid, timestamptz)
  to service_role;
grant execute on function public.admin_read_experience_source(
  uuid, uuid, text, uuid
) to service_role;
grant execute on function public.purge_experience(uuid, uuid, text)
  to service_role;
grant execute on function public.discard_experience_draft(uuid)
  to authenticated;

comment on column public.experiences.visibility is
  'Audience of the currently published derived snapshot. Source columns remain owner-only.';
comment on column public.experiences.lifecycle_state is
  'Source retention state, independent of AI processing status.';
comment on table public.storage_deletion_outbox is
  'DB-first intent log consumed by a service-role Storage cleanup worker.';
comment on table public.experience_public_snapshots is
  'Versioned derived-only publication; never stores source text or Storage object references.';
comment on table public.admin_audit_logs is
  'Append-only audit trail. Raw content and secrets are intentionally excluded.';

commit;
