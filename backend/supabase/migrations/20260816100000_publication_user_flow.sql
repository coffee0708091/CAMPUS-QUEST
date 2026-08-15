begin;

-- Prepare a derived-only publication snapshot whenever an owned, confirmed
-- experience reaches a new publishable version. Raw source text, attachment
-- paths, provider data, and analysis payloads are intentionally excluded.
create or replace function internal.stage_owner_publication_snapshot(
  p_experience_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_experience public.experiences%rowtype;
  v_snapshot_id uuid;
  v_snapshot_version integer;
begin
  select * into v_experience
  from public.experiences
  where id = p_experience_id
  for update;

  if not found
     or v_experience.status <> 'confirmed'
     or v_experience.lifecycle_state <> 'active'
     or nullif(btrim(coalesce(v_experience.title, '')), '') is null
     or nullif(btrim(coalesce(v_experience.description, '')), '') is null then
    return null;
  end if;

  select s.id into v_snapshot_id
  from public.experience_public_snapshots s
  where s.experience_id = v_experience.id
    and s.source_experience_version = v_experience.version
    and s.publication_state = 'staged'
  order by s.snapshot_version desc
  limit 1;

  if found then
    return v_snapshot_id;
  end if;

  select coalesce(max(s.snapshot_version), 0) + 1
  into v_snapshot_version
  from public.experience_public_snapshots s
  where s.experience_id = v_experience.id;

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
    gen_random_uuid(),
    btrim(v_experience.title),
    btrim(v_experience.description),
    null,
    case
      when v_experience.category is null then '{}'::text[]
      else array[v_experience.category]
    end,
    v_experience.category,
    v_experience.activity_type
  )
  returning id into v_snapshot_id;

  insert into public.experience_publication_reviews (
    snapshot_id,
    owner_id,
    scan_status,
    sensitivity_labels,
    scanner_version
  ) values (
    v_snapshot_id,
    v_experience.user_id,
    'review_required',
    array['USER_AUTHORED_CONTENT'],
    'owner-publication-v1'
  );

  return v_snapshot_id;
end;
$$;

create or replace function internal.stage_owner_publication_after_experience()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status <> 'confirmed' or new.lifecycle_state <> 'active' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    perform internal.stage_owner_publication_snapshot(new.id);
  elsif old.status is distinct from new.status
     or old.lifecycle_state is distinct from new.lifecycle_state
     or old.title is distinct from new.title
     or old.description is distinct from new.description
     or old.category is distinct from new.category
     or old.activity_type is distinct from new.activity_type
     or (
       old.visibility is distinct from new.visibility
       and new.visibility = 'private'
     ) then
    perform internal.stage_owner_publication_snapshot(new.id);
  end if;

  return new;
end;
$$;

drop trigger if exists experiences_stage_owner_publication
  on public.experiences;
create trigger experiences_stage_owner_publication
after insert or update on public.experiences
for each row execute function internal.stage_owner_publication_after_experience();

-- Existing confirmed rows receive the same derived-only staged snapshot.
do $$
declare
  v_experience record;
begin
  for v_experience in
    select e.id
    from public.experiences e
    where e.status = 'confirmed'
      and e.lifecycle_state = 'active'
    order by e.created_at, e.id
  loop
    perform internal.stage_owner_publication_snapshot(v_experience.id);
  end loop;
end;
$$;

-- Owners need an actionable snapshot id and review state, while the public
-- snapshot table continues to hide owner/source identifiers from browsers.
create or replace function public.list_my_experience_publication_statuses()
returns table (
  experience_id uuid,
  staged_snapshot_id uuid,
  staged_source_experience_version integer,
  staged_review_status text,
  staged_sensitivity_labels text[],
  published_snapshot_id uuid,
  published_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  return query
  select
    e.id,
    staged.id,
    staged.source_experience_version,
    staged.scan_status,
    staged.sensitivity_labels,
    published.id,
    published.published_at
  from public.experiences e
  left join lateral (
    select
      s.id,
      s.source_experience_version,
      r.scan_status,
      r.sensitivity_labels
    from public.experience_public_snapshots s
    join public.experience_publication_reviews r on r.snapshot_id = s.id
    where s.experience_id = e.id
      and s.owner_id = v_user_id
      and s.publication_state = 'staged'
      and s.source_experience_version = e.version
    order by s.snapshot_version desc
    limit 1
  ) staged on true
  left join lateral (
    select s.id, s.published_at
    from public.experience_public_snapshots s
    where s.experience_id = e.id
      and s.owner_id = v_user_id
      and s.publication_state = 'published'
    order by s.snapshot_version desc
    limit 1
  ) published on true
  where e.user_id = v_user_id
    and e.status = 'confirmed'
    and e.lifecycle_state = 'active';
end;
$$;

revoke all on function internal.stage_owner_publication_snapshot(uuid)
  from public, anon, authenticated, service_role;
revoke all on function internal.stage_owner_publication_after_experience()
  from public, anon, authenticated, service_role;
revoke all on function public.list_my_experience_publication_statuses()
  from public, anon, authenticated, service_role;
grant execute on function public.list_my_experience_publication_statuses()
  to authenticated;

comment on function public.list_my_experience_publication_statuses() is
  'Owner-only publication state used to call the existing publish and withdraw RPCs.';

commit;
