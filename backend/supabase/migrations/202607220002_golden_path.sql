begin;

-- Golden-path hardening: all experience mutations flow through narrow RPCs.

drop trigger if exists experiences_sync_achievements on public.experiences;

revoke all on function public.sync_user_achievements(uuid) from public, anon, authenticated;
revoke all on function public.on_experience_achievement_change() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.add_crew_owner() from public, anon, authenticated;

-- Preserve legacy updated_at values while normalizing existing rows below.
alter table public.experiences disable trigger experiences_set_updated_at;

create table public.tier_definitions (
  id text primary key,
  level smallint not null unique check (level > 0),
  name text not null check (char_length(name) between 1 and 60),
  min_points integer not null unique check (min_points >= 0),
  max_points integer check (max_points is null or max_points > min_points),
  sort_order smallint not null unique,
  created_at timestamptz not null default now()
);

insert into public.tier_definitions (id, level, name, min_points, max_points, sort_order)
values
  ('record_starter', 4, '기록 입문자', 0, 180, 10),
  ('growth_explorer', 5, '성장 탐험가', 180, 350, 20),
  ('study_master', 6, '스터디 마스터', 350, 600, 30),
  ('gold_curator', 7, '골드 큐레이터', 600, 900, 40),
  ('platinum_curator', 8, '플래티넘 큐레이터', 900, null, 50)
on conflict (id) do update set
  level = excluded.level,
  name = excluded.name,
  min_points = excluded.min_points,
  max_points = excluded.max_points,
  sort_order = excluded.sort_order;

alter table public.experiences
  drop constraint if exists experiences_category_check,
  drop constraint if exists experiences_source_text_check,
  drop constraint if exists experiences_description_check;

alter table public.experiences
  add column activity_type text,
  add column source_text_legacy text,
  add column processing_started_at timestamptz,
  add column processing_attempts integer not null default 0,
  add column processing_request_id uuid,
  add column error_code text,
  add column version integer not null default 1,
  add column confirmed_at timestamptz;

-- Preserve the old category verbatim before category becomes the five-axis value.
update public.experiences
set activity_type = category
where activity_type is null;

update public.experiences
set category = case
  when activity_type in ('project', 'competition') then 'project'
  when activity_type in ('club', 'volunteer') then 'community'
  when activity_type in ('course', 'research') then 'study'
  when activity_type in ('internship', 'part_time', 'certificate') then 'career'
  when activity_type = 'other' and study_play = 'play' then 'play'
  when activity_type = 'other' then 'study'
  else null
end;

-- Keep the complete legacy value while making the active source contract 2,000 chars.
update public.experiences
set source_text_legacy = source_text,
    source_text = left(source_text, 2000)
where char_length(source_text) > 2000;

update public.experiences
set error_code = case
      when status = 'failed' and last_error is not null then 'LEGACY_FAILURE'
      when status = 'processing' then 'LEGACY_INTERRUPTED'
      else error_code
    end,
    status = case when status = 'processing' then 'failed' else status end,
    processing_started_at = null,
    processing_request_id = null,
    confirmed_at = case
      when status = 'confirmed' then coalesce(confirmed_at, updated_at, created_at)
      else confirmed_at
    end,
    processing_mode = case when processing_mode = 'demo' then null else processing_mode end;

alter table public.experiences enable trigger experiences_set_updated_at;

alter table public.experiences
  drop constraint if exists experiences_processing_mode_check,
  add constraint experiences_source_text_check
    check (char_length(source_text) <= 2000),
  add constraint experiences_description_check
    check (description is null or char_length(description) between 1 and 500),
  add constraint experiences_category_check
    check (category is null or category in ('study', 'play', 'community', 'project', 'career')),
  add constraint experiences_activity_type_check
    check (activity_type is null or activity_type in (
      'project', 'competition', 'club', 'course', 'volunteer',
      'internship', 'part_time', 'research', 'certificate', 'other'
    )),
  add constraint experiences_processing_mode_check
    check (processing_mode is null or processing_mode = 'ai'),
  add constraint experiences_processing_attempts_check
    check (processing_attempts between 0 and 5),
  add constraint experiences_processing_state_check
    check (
      (status = 'processing' and processing_started_at is not null and processing_request_id is not null)
      or
      (status <> 'processing' and processing_started_at is null and processing_request_id is null)
    ),
  add constraint experiences_error_code_check
    check (error_code is null or (
      char_length(error_code) between 1 and 64
      and error_code ~ '^[A-Z0-9_]+$'
    )),
  add constraint experiences_version_check
    check (version >= 1),
  add constraint experiences_confirmed_state_check
    check (
      (status = 'confirmed' and confirmed_at is not null)
      or (status <> 'confirmed' and confirmed_at is null)
    ),
  add constraint experiences_id_user_id_key unique (id, user_id);

comment on column public.experiences.source_text_legacy is
  'Migration-only preservation of pre-golden-path source text over 2,000 characters; unused by new logic.';
comment on column public.experiences.file_path is
  'Legacy compatibility only; new uploads use experience_attachments.';
comment on column public.experiences.file_name is
  'Legacy compatibility only; new uploads use experience_attachments.';
comment on column public.experiences.file_mime is
  'Legacy compatibility only; new uploads use experience_attachments.';
comment on column public.experiences.file_size is
  'Legacy compatibility only; new uploads use experience_attachments.';

create index experiences_processing_claim_idx
  on public.experiences (status, processing_started_at)
  where status = 'processing';
create index experiences_processing_request_idx
  on public.experiences (processing_request_id)
  where processing_request_id is not null;
create index experiences_user_category_confirmed_idx
  on public.experiences (user_id, category)
  where status = 'confirmed';

create table public.experience_attachments (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_key text not null unique check (char_length(storage_key) between 1 and 500),
  status text not null default 'reserved' check (status in ('reserved', 'verified')),
  original_name text not null check (char_length(original_name) between 1 and 240),
  declared_mime text not null check (declared_mime in ('image/jpeg', 'image/png', 'image/webp')),
  declared_size bigint not null check (declared_size between 1 and 5242880),
  verified_mime text check (verified_mime is null or verified_mime in ('image/jpeg', 'image/png', 'image/webp')),
  verified_size bigint check (verified_size is null or verified_size between 1 and 5242880),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  sort_order smallint not null check (sort_order between 0 and 2),
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  unique (experience_id, sort_order),
  constraint experience_attachments_experience_owner_fkey
    foreign key (experience_id, user_id)
    references public.experiences(id, user_id) on delete cascade,
  constraint experience_attachment_verification_complete check (
    (status = 'reserved' and verified_mime is null and verified_size is null and sha256 is null and verified_at is null)
    or
    (status = 'verified' and verified_mime is not null and verified_size is not null and sha256 is not null and verified_at is not null)
  )
);

create index experience_attachments_experience_idx
  on public.experience_attachments (experience_id, sort_order);
create index experience_attachments_user_idx
  on public.experience_attachments (user_id, created_at desc);

create table public.processing_runs (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null unique,
  status text not null check (status in ('processing', 'succeeded', 'failed')),
  mode text check (mode is null or mode = 'ai'),
  model text not null check (char_length(model) between 1 and 255),
  error_code text check (error_code is null or (
    char_length(error_code) between 1 and 64 and error_code ~ '^[A-Z0-9_]+$'
  )),
  source_text_chars integer not null default 0 check (source_text_chars between 0 and 2000),
  attachment_count smallint not null default 0 check (attachment_count between 0 and 3),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  estimated_cost_usd numeric(12, 6) check (estimated_cost_usd is null or estimated_cost_usd >= 0),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint processing_runs_experience_owner_fkey
    foreign key (experience_id, user_id)
    references public.experiences(id, user_id) on delete cascade,
  constraint processing_run_completion_check check (
    (status = 'processing' and completed_at is null)
    or (status in ('succeeded', 'failed') and completed_at is not null)
  )
);

create index processing_runs_experience_idx
  on public.processing_runs (experience_id, started_at desc);
create index processing_runs_user_rate_idx
  on public.processing_runs (user_id, started_at desc);

create table public.score_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  experience_id uuid not null,
  event_type text not null check (event_type in ('experience_confirmed', 'evidence_verified')),
  points integer not null check (points > 0),
  created_at timestamptz not null default now(),
  unique (experience_id, event_type),
  constraint score_events_experience_owner_fkey
    foreign key (experience_id, user_id)
    references public.experiences(id, user_id) on delete cascade
);

create index score_events_user_created_idx
  on public.score_events (user_id, created_at desc);

create table public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_points integer not null default 0 check (total_points >= 0),
  tier_key text not null default 'record_starter' references public.tier_definitions(id),
  confirmed_count integer not null default 0 check (confirmed_count >= 0),
  evidence_count integer not null default 0 check (evidence_count >= 0),
  study_count integer not null default 0 check (study_count >= 0),
  play_count integer not null default 0 check (play_count >= 0),
  community_count integer not null default 0 check (community_count >= 0),
  project_count integer not null default 0 check (project_count >= 0),
  career_count integer not null default 0 check (career_count >= 0),
  updated_at timestamptz not null default now()
);

create index user_progress_tier_idx on public.user_progress (tier_key);

alter table public.achievements
  add column category text not null default 'balance',
  add column criteria_type text not null default 'confirmed_total',
  add column criteria_category text,
  add column target_count integer not null default 1,
  add column tier_id text not null default 'record_starter' references public.tier_definitions(id),
  add column points_reward integer not null default 0,
  add column is_active boolean not null default true;

alter table public.achievements
  add constraint achievements_category_check
    check (category in ('study', 'play', 'community', 'project', 'career', 'balance', 'evidence')),
  add constraint achievements_criteria_type_check
    check (criteria_type in ('confirmed_total', 'verified_evidence', 'category_count', 'balanced')),
  add constraint achievements_criteria_category_check
    check (
      (criteria_type = 'category_count' and criteria_category in ('study', 'play', 'community', 'project', 'career'))
      or (criteria_type <> 'category_count' and criteria_category is null)
    ),
  add constraint achievements_target_count_check check (target_count > 0),
  add constraint achievements_points_reward_check check (points_reward >= 0);

create index achievements_tier_idx on public.achievements (tier_id);
create index user_achievements_achievement_idx on public.user_achievements (achievement_id);

insert into public.achievements (
  id, name, description, icon, sort_order, category, criteria_type,
  criteria_category, target_count, tier_id, points_reward, is_active
)
values
  ('first_record', '첫 기록자', '나의 경험을 처음으로 카드에 남겼어요.', '✦', 10,
    'balance', 'confirmed_total', null, 1, 'record_starter', 0, true),
  ('evidence_collector', '근거 수집가', '증빙이 있는 경험을 3개 남겼어요.', '✓', 20,
    'evidence', 'verified_evidence', null, 3, 'growth_explorer', 0, true),
  ('balanced_campus', '균형 탐험가', 'PLAY와 STUDY 경험을 모두 기록했어요.', '∞', 30,
    'balance', 'balanced', null, 2, 'growth_explorer', 0, true),
  ('study_master', '스터디 마스터', '배움의 과정을 꾸준히 기록하고 연결했어요.', 'B', 40,
    'study', 'category_count', 'study', 6, 'growth_explorer', 0, true),
  ('play_explorer', '일상 탐험가', '새로운 장소와 경험을 적극적으로 발견했어요.', '◉', 50,
    'play', 'category_count', 'play', 5, 'gold_curator', 0, true),
  ('crew_connector', '함께하는 연결자', '사람들과 협업하고 공동체 경험을 쌓았어요.', 'C', 60,
    'community', 'category_count', 'community', 3, 'growth_explorer', 0, true),
  ('project_maker', '프로젝트 메이커', '아이디어를 실제 결과물로 만드는 경험을 반복했어요.', 'M', 70,
    'project', 'category_count', 'project', 4, 'gold_curator', 0, true),
  ('career_pathfinder', '커리어 길잡이', '진로 탐색과 취업 준비를 구체적인 행동으로 옮겼어요.', 'P', 80,
    'career', 'category_count', 'career', 3, 'gold_curator', 0, true),
  ('balance_architect', '밸런스 설계자', '공부와 놀이를 모두 기록하며 나만의 균형을 만들었어요.', '∞', 90,
    'balance', 'balanced', null, 8, 'platinum_curator', 0, true)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  category = excluded.category,
  criteria_type = excluded.criteria_type,
  criteria_category = excluded.criteria_category,
  target_count = excluded.target_count,
  tier_id = excluded.tier_id,
  points_reward = excluded.points_reward,
  is_active = excluded.is_active;

create table public.achievement_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null references public.achievements(id) on delete cascade,
  progress_value integer not null default 0 check (progress_value >= 0),
  target_count integer not null check (target_count > 0),
  current_tier text check (current_tier is null or current_tier in ('bronze', 'silver', 'gold', 'platinum')),
  next_target integer check (next_target is null or next_target > 0),
  first_unlocked_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create index achievement_progress_achievement_idx
  on public.achievement_progress (achievement_id);

create or replace function public.can_upload_experience_attachment(
  p_storage_key text,
  p_metadata jsonb
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_experience_id uuid;
  v_declared_size bigint;
  v_declared_mime text;
  v_actual_size bigint;
  v_actual_mime text;
  v_existing_size bigint;
begin
  if v_user_id is null
     or p_metadata is null
     or coalesce(p_metadata ->> 'contentLength', p_metadata ->> 'size', '') !~ '^[0-9]+$' then
    return false;
  end if;

  -- Supabase Storage uses contentLength during the preliminary INSERT policy
  -- check and persists size on the completed object.
  v_actual_size := coalesce(p_metadata ->> 'contentLength', p_metadata ->> 'size')::bigint;
  v_actual_mime := lower(coalesce(p_metadata ->> 'mimetype', ''));

  select a.experience_id, a.declared_size, a.declared_mime
  into v_experience_id, v_declared_size, v_declared_mime
  from public.experience_attachments a
  join public.experiences e on e.id = a.experience_id
  where a.storage_key = p_storage_key
    and a.user_id = v_user_id
    and e.user_id = v_user_id
    and e.status in ('draft', 'failed')
    and a.status = 'reserved';

  if not found
     or v_actual_size <> v_declared_size
     or v_actual_size not between 1 and 5242880
     or v_actual_mime <> v_declared_mime
     or v_actual_mime not in ('image/jpeg', 'image/png', 'image/webp') then
    return false;
  end if;

  select coalesce(sum(coalesce((o.metadata ->> 'size')::bigint, 0)), 0)
  into v_existing_size
  from public.experience_attachments a
  join storage.objects o
    on o.bucket_id = 'experience-files' and o.name = a.storage_key
  where a.experience_id = v_experience_id
    and a.storage_key <> p_storage_key;

  return v_existing_size + v_actual_size <= 10485760;
exception
  when others then
    return false;
end;
$$;

create or replace function public.refresh_user_progress(
  p_user_id uuid,
  p_as_of timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total_points integer;
  v_confirmed_count integer;
  v_evidence_count integer;
  v_study_count integer;
  v_play_count integer;
  v_community_count integer;
  v_project_count integer;
  v_career_count integer;
  v_tier_id text;
  v_progress public.user_progress%rowtype;
begin
  select coalesce(sum(se.points), 0)::integer
  into v_total_points
  from public.score_events se
  where se.user_id = p_user_id;

  select
    count(*)::integer,
    count(*) filter (where exists (
      select 1
      from public.experience_attachments ea
      where ea.experience_id = e.id and ea.status = 'verified'
    ))::integer,
    count(*) filter (where e.category = 'study')::integer,
    count(*) filter (where e.category = 'play')::integer,
    count(*) filter (where e.category = 'community')::integer,
    count(*) filter (where e.category = 'project')::integer,
    count(*) filter (where e.category = 'career')::integer
  into
    v_confirmed_count, v_evidence_count, v_study_count, v_play_count,
    v_community_count, v_project_count, v_career_count
  from public.experiences e
  where e.user_id = p_user_id and e.status = 'confirmed';

  select td.id
  into v_tier_id
  from public.tier_definitions td
  where td.min_points <= v_total_points
    and (td.max_points is null or v_total_points < td.max_points)
  order by td.min_points desc
  limit 1;

  insert into public.user_progress (
    user_id, total_points, tier_key, confirmed_count, evidence_count,
    study_count, play_count, community_count, project_count, career_count, updated_at
  ) values (
    p_user_id, v_total_points, coalesce(v_tier_id, 'record_starter'),
    v_confirmed_count, v_evidence_count,
    v_study_count, v_play_count, v_community_count, v_project_count, v_career_count,
    p_as_of
  )
  on conflict (user_id) do update set
    total_points = excluded.total_points,
    tier_key = excluded.tier_key,
    confirmed_count = excluded.confirmed_count,
    evidence_count = excluded.evidence_count,
    study_count = excluded.study_count,
    play_count = excluded.play_count,
    community_count = excluded.community_count,
    project_count = excluded.project_count,
    career_count = excluded.career_count,
    updated_at = excluded.updated_at
  returning * into v_progress;

  insert into public.achievement_progress (
    user_id, achievement_id, progress_value, target_count,
    current_tier, next_target, first_unlocked_at, updated_at
  )
  select
    p_user_id,
    a.id,
    case a.criteria_type
      when 'confirmed_total' then v_confirmed_count
      when 'verified_evidence' then v_evidence_count
      when 'category_count' then case a.criteria_category
        when 'study' then v_study_count
        when 'play' then v_play_count
        when 'community' then v_community_count
        when 'project' then v_project_count
        when 'career' then v_career_count
        else 0
      end
      when 'balanced' then
        least(v_study_count, a.target_count / 2)
        + least(v_play_count, a.target_count / 2)
      else 0
    end,
    a.target_count,
    case
      when case a.criteria_type
        when 'confirmed_total' then v_confirmed_count
        when 'verified_evidence' then v_evidence_count
        when 'category_count' then case a.criteria_category
          when 'study' then v_study_count
          when 'play' then v_play_count
          when 'community' then v_community_count
          when 'project' then v_project_count
          when 'career' then v_career_count
          else 0
        end
        when 'balanced' then
          least(v_study_count, a.target_count / 2)
          + least(v_play_count, a.target_count / 2)
        else 0
      end >= a.target_count then case a.tier_id
        when 'record_starter' then 'bronze'
        when 'growth_explorer' then 'silver'
        when 'gold_curator' then 'gold'
        when 'platinum_curator' then 'platinum'
        else 'bronze'
      end
      else null
    end,
    case
      when case a.criteria_type
        when 'confirmed_total' then v_confirmed_count
        when 'verified_evidence' then v_evidence_count
        when 'category_count' then case a.criteria_category
          when 'study' then v_study_count
          when 'play' then v_play_count
          when 'community' then v_community_count
          when 'project' then v_project_count
          when 'career' then v_career_count
          else 0
        end
        when 'balanced' then
          least(v_study_count, a.target_count / 2)
          + least(v_play_count, a.target_count / 2)
        else 0
      end >= a.target_count then null
      else a.target_count
    end,
    case
      when case a.criteria_type
        when 'confirmed_total' then v_confirmed_count
        when 'verified_evidence' then v_evidence_count
        when 'category_count' then case a.criteria_category
          when 'study' then v_study_count
          when 'play' then v_play_count
          when 'community' then v_community_count
          when 'project' then v_project_count
          when 'career' then v_career_count
          else 0
        end
        when 'balanced' then
          least(v_study_count, a.target_count / 2)
          + least(v_play_count, a.target_count / 2)
        else 0
      end >= a.target_count then p_as_of
      else null
    end,
    p_as_of
  from public.achievements a
  where a.is_active
  on conflict (user_id, achievement_id) do update set
    progress_value = excluded.progress_value,
    target_count = excluded.target_count,
    current_tier = coalesce(public.achievement_progress.current_tier, excluded.current_tier),
    next_target = excluded.next_target,
    first_unlocked_at = case
      when excluded.progress_value >= excluded.target_count
        then coalesce(public.achievement_progress.first_unlocked_at, excluded.first_unlocked_at)
      else public.achievement_progress.first_unlocked_at
    end,
    updated_at = excluded.updated_at;

  delete from public.user_achievements ua
  where ua.user_id = p_user_id
    and exists (
      select 1
      from public.achievement_progress ap
      where ap.user_id = ua.user_id
        and ap.achievement_id = ua.achievement_id
        and ap.first_unlocked_at is null
    );

  insert into public.user_achievements (user_id, achievement_id, unlocked_at)
  select ap.user_id, ap.achievement_id, ap.first_unlocked_at
  from public.achievement_progress ap
  where ap.user_id = p_user_id and ap.first_unlocked_at is not null
  on conflict (user_id, achievement_id) do update set
    unlocked_at = excluded.unlocked_at;

  return to_jsonb(v_progress);
end;
$$;

-- Seed the locked progress rows for both new and pre-migration users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  perform public.refresh_user_progress(new.id, now());
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;

-- Existing confirmed cards receive only the base event. Legacy file columns are
-- intentionally not used to mint evidence points in the new attachment model.
insert into public.score_events (user_id, experience_id, event_type, points, created_at)
select e.user_id, e.id, 'experience_confirmed', 20, coalesce(e.confirmed_at, e.updated_at, e.created_at)
from public.experiences e
where e.status = 'confirmed'
on conflict (experience_id, event_type) do nothing;

do $$
declare
  v_user record;
begin
  for v_user in select u.id from auth.users u
  loop
    perform public.refresh_user_progress(v_user.id, now());
  end loop;
end;
$$;

create or replace function public.create_experience_draft(
  p_source_text text,
  p_attachments jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_source_text text := btrim(coalesce(p_source_text, ''));
  v_experience public.experiences%rowtype;
  v_attachment jsonb;
  v_attachment_id uuid;
  v_name text;
  v_mime text;
  v_size_text text;
  v_size bigint;
  v_extension text;
  v_sort_order smallint;
  v_total_size bigint := 0;
  v_attachments jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if char_length(v_source_text) > 2000 then
    raise exception using errcode = 'P0001', message = 'SOURCE_TEXT_TOO_LONG';
  end if;
  if p_attachments is null or jsonb_typeof(p_attachments) <> 'array' then
    raise exception using errcode = 'P0001', message = 'INVALID_ATTACHMENTS';
  end if;
  if jsonb_array_length(p_attachments) > 3 then
    raise exception using errcode = 'P0001', message = 'TOO_MANY_ATTACHMENTS';
  end if;
  if v_source_text = '' and jsonb_array_length(p_attachments) = 0 then
    raise exception using errcode = 'P0001', message = 'EMPTY_EVIDENCE';
  end if;

  insert into public.experiences (user_id, source_text, status)
  values (v_user_id, v_source_text, 'draft')
  returning * into v_experience;

  for v_attachment in
    select elem.value || jsonb_build_object('__sort_order', elem.ordinality - 1)
    from jsonb_array_elements(p_attachments) with ordinality as elem(value, ordinality)
  loop
    if jsonb_typeof(v_attachment - '__sort_order') <> 'object' then
      raise exception using errcode = 'P0001', message = 'INVALID_ATTACHMENT';
    end if;

    v_name := btrim(coalesce(v_attachment ->> 'file_name', v_attachment ->> 'name', ''));
    v_mime := lower(btrim(coalesce(v_attachment ->> 'mime_type', v_attachment ->> 'mime', '')));
    v_size_text := coalesce(v_attachment ->> 'size_bytes', v_attachment ->> 'size', '');
    v_sort_order := (v_attachment ->> '__sort_order')::smallint;

    if char_length(v_name) not between 1 and 240
       or v_mime not in ('image/jpeg', 'image/png', 'image/webp')
       or v_size_text !~ '^[0-9]+$' then
      raise exception using errcode = 'P0001', message = 'INVALID_ATTACHMENT';
    end if;

    v_size := v_size_text::bigint;
    if v_size not between 1 and 5242880 then
      raise exception using errcode = 'P0001', message = 'FILE_TOO_LARGE';
    end if;

    v_total_size := v_total_size + v_size;
    if v_total_size > 10485760 then
      raise exception using errcode = 'P0001', message = 'ATTACHMENTS_TOO_LARGE';
    end if;

    v_attachment_id := gen_random_uuid();
    v_extension := case v_mime
      when 'image/jpeg' then 'jpg'
      when 'image/png' then 'png'
      when 'image/webp' then 'webp'
    end;

    insert into public.experience_attachments (
      id, experience_id, user_id, storage_key, original_name,
      declared_mime, declared_size, sort_order
    ) values (
      v_attachment_id,
      v_experience.id,
      v_user_id,
      v_user_id::text || '/' || v_experience.id::text || '/' || v_attachment_id::text || '.' || v_extension,
      v_name,
      v_mime,
      v_size,
      v_sort_order
    );
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object(
    'attachment_id', a.id,
    'storage_key', a.storage_key,
    'original_name', a.original_name
  ) order by a.sort_order), '[]'::jsonb)
  into v_attachments
  from public.experience_attachments a
  where a.experience_id = v_experience.id;

  return jsonb_build_object(
    'ok', true,
    'experience', jsonb_build_object(
      'id', v_experience.id,
      'status', v_experience.status,
      'version', v_experience.version
    ),
    'uploads', v_attachments
  );
end;
$$;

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
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select e.status into v_status
  from public.experiences e
  where e.id = p_experience_id and e.user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_status not in ('draft', 'failed') then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;

  delete from public.experiences
  where id = p_experience_id and user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'experience_id', p_experience_id
  );
end;
$$;

create or replace function public.claim_experience_processing(
  p_experience_id uuid,
  p_request_id uuid,
  p_model text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_experience public.experiences%rowtype;
  v_recent_count integer;
  v_daily_count integer;
  v_attachments jsonb;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_request_id is null
     or p_model is null
     or char_length(btrim(p_model)) not between 1 and 255 then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'EXPERIENCE_NOT_FOUND')
    );
  end if;

  if v_experience.status = 'processing'
     and v_experience.processing_started_at > v_now - interval '2 minutes' then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'ALREADY_PROCESSING')
    );
  end if;

  if v_experience.status not in ('draft', 'failed', 'processing') then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_STATE')
    );
  end if;

  if v_experience.processing_attempts >= 5 then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'MAX_ATTEMPTS_EXCEEDED')
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_experience.user_id::text, 0));

  select count(*)::integer into v_recent_count
  from public.processing_runs pr
  where pr.user_id = v_experience.user_id
    and pr.started_at > v_now - interval '1 minute';

  select count(*)::integer into v_daily_count
  from public.processing_runs pr
  where pr.user_id = v_experience.user_id
    and pr.started_at > v_now - interval '24 hours';

  if v_recent_count >= 3 or v_daily_count >= 20 then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'RATE_LIMITED')
    );
  end if;

  if exists (select 1 from public.processing_runs where request_id = p_request_id) then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_STATE')
    );
  end if;

  if v_experience.status = 'processing' then
    update public.processing_runs
    set status = 'failed', error_code = 'STALE_CLAIM', completed_at = v_now
    where request_id = v_experience.processing_request_id
      and status = 'processing';
  end if;

  update public.experiences
  set status = 'processing',
      processing_started_at = v_now,
      processing_attempts = processing_attempts + 1,
      processing_request_id = p_request_id,
      error_code = null,
      last_error = null,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  insert into public.processing_runs (
    experience_id, user_id, request_id, status, model,
    source_text_chars, attachment_count, started_at
  )
  select
    v_experience.id,
    v_experience.user_id,
    p_request_id,
    'processing',
    btrim(p_model),
    char_length(v_experience.source_text),
    count(a.id)::smallint,
    v_now
  from public.experience_attachments a
  where a.experience_id = v_experience.id;

  select coalesce(jsonb_agg(to_jsonb(a) order by a.sort_order), '[]'::jsonb)
  into v_attachments
  from public.experience_attachments a
  where a.experience_id = v_experience.id;

  return jsonb_build_object(
    'ok', true,
    'experience', to_jsonb(v_experience),
    'attachments', v_attachments,
    'request_id', p_request_id
  );
end;
$$;

create or replace function public.complete_experience_processing(
  p_experience_id uuid,
  p_request_id uuid,
  p_candidate jsonb,
  p_attachments jsonb,
  p_mode text,
  p_model text,
  p_input_tokens integer,
  p_output_tokens integer,
  p_estimated_cost_usd numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_experience public.experiences%rowtype;
  v_attachment public.experience_attachments%rowtype;
  v_item jsonb;
  v_attachment_id_text text;
  v_storage_key text;
  v_mime text;
  v_size_text text;
  v_size bigint;
  v_sha256 text;
  v_expected_attachment_count integer;
  v_verified_attachment_count integer;
  v_verified_total bigint;
  v_title text;
  v_category text;
  v_activity_type text;
  v_activity_date_text text;
  v_activity_date date;
  v_organization text;
  v_description text;
  v_evidence_type text;
  v_confidence double precision;
  v_response_attachments jsonb;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_candidate is null or jsonb_typeof(p_candidate) <> 'object'
     or p_attachments is null or jsonb_typeof(p_attachments) <> 'array'
     or p_mode <> 'ai'
     or p_model is null or char_length(btrim(p_model)) not between 1 and 255
     or (p_input_tokens is not null and p_input_tokens < 0)
     or (p_output_tokens is not null and p_output_tokens < 0)
     or (p_estimated_cost_usd is not null and p_estimated_cost_usd < 0) then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST';
  end if;

  if array(
       select key
       from jsonb_object_keys(p_candidate) as keys(key)
       order by key
     ) <> array[
       'activity_date', 'activity_type', 'category', 'confidence', 'description',
       'evidence_type', 'needs_confirmation', 'organization', 'title'
     ]::text[]
     or jsonb_typeof(p_candidate -> 'needs_confirmation') is distinct from 'boolean'
     or jsonb_typeof(p_candidate -> 'confidence') is distinct from 'number' then
    raise exception using errcode = 'P0001', message = 'AI_INVALID_OUTPUT';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.status <> 'processing'
     or v_experience.processing_request_id is distinct from p_request_id then
    raise exception using errcode = 'P0001', message = 'INVALID_PROCESSING_CLAIM';
  end if;

  v_title := btrim(coalesce(p_candidate ->> 'title', ''));
  v_category := lower(btrim(coalesce(p_candidate ->> 'category', '')));
  v_activity_type := lower(btrim(coalesce(p_candidate ->> 'activity_type', '')));
  v_activity_date_text := p_candidate ->> 'activity_date';
  v_organization := nullif(btrim(coalesce(p_candidate ->> 'organization', '')), '');
  v_description := btrim(coalesce(p_candidate ->> 'description', ''));
  v_evidence_type := lower(btrim(coalesce(p_candidate ->> 'evidence_type', '')));

  if char_length(v_title) not between 1 and 120
     or v_category not in ('study', 'play', 'community', 'project', 'career')
     or v_activity_type not in (
       'project', 'competition', 'club', 'course', 'volunteer',
       'internship', 'part_time', 'research', 'certificate', 'other'
     )
     or (v_organization is not null and char_length(v_organization) > 120)
     or char_length(v_description) not between 1 and 500
     or v_evidence_type not in (
       'participation_document', 'result_document', 'certificate', 'photo',
       'presentation', 'link', 'text_only', 'other'
     ) then
    raise exception using errcode = 'P0001', message = 'AI_INVALID_OUTPUT';
  end if;

  if v_activity_date_text is not null then
    if v_activity_date_text !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception using errcode = 'P0001', message = 'AI_INVALID_OUTPUT';
    end if;
    begin
      v_activity_date := v_activity_date_text::date;
    exception when others then
      raise exception using errcode = 'P0001', message = 'AI_INVALID_OUTPUT';
    end;
    if to_char(v_activity_date, 'YYYY-MM-DD') <> v_activity_date_text then
      raise exception using errcode = 'P0001', message = 'AI_INVALID_OUTPUT';
    end if;
  end if;

  v_confidence := (p_candidate ->> 'confidence')::double precision;
  if v_confidence < 0 or v_confidence > 1 then
    raise exception using errcode = 'P0001', message = 'AI_INVALID_OUTPUT';
  end if;

  select count(*)::integer into v_expected_attachment_count
  from public.experience_attachments a
  where a.experience_id = p_experience_id;

  if jsonb_array_length(p_attachments) <> v_expected_attachment_count then
    raise exception using errcode = 'P0001', message = 'ATTACHMENT_SET_MISMATCH';
  end if;

  for v_item in select value from jsonb_array_elements(p_attachments)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = 'P0001', message = 'INVALID_ATTACHMENT';
    end if;

    v_attachment_id_text := coalesce(v_item ->> 'id', v_item ->> 'attachment_id', '');
    v_storage_key := coalesce(v_item ->> 'storage_key', '');
    v_mime := lower(coalesce(v_item ->> 'verified_mime', v_item ->> 'mime_type', v_item ->> 'mime', ''));
    v_size_text := coalesce(v_item ->> 'verified_size', v_item ->> 'size_bytes', v_item ->> 'size', '');
    v_sha256 := lower(coalesce(v_item ->> 'sha256', ''));

    if v_storage_key <> '' then
      select * into v_attachment
      from public.experience_attachments a
      where a.experience_id = p_experience_id and a.storage_key = v_storage_key
      for update;
    elsif v_attachment_id_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
      select * into v_attachment
      from public.experience_attachments a
      where a.experience_id = p_experience_id and a.id = v_attachment_id_text::uuid
      for update;
    else
      raise exception using errcode = 'P0001', message = 'INVALID_ATTACHMENT';
    end if;

    if not found
       or v_mime not in ('image/jpeg', 'image/png', 'image/webp')
       or v_size_text !~ '^[0-9]+$'
       or v_sha256 !~ '^[0-9a-f]{64}$' then
      raise exception using errcode = 'P0001', message = 'INVALID_ATTACHMENT';
    end if;

    v_size := v_size_text::bigint;
    if v_mime <> v_attachment.declared_mime
       or v_size <> v_attachment.declared_size
       or v_size not between 1 and 5242880 then
      raise exception using errcode = 'P0001', message = 'ATTACHMENT_METADATA_MISMATCH';
    end if;

    update public.experience_attachments
    set status = 'verified',
        verified_mime = v_mime,
        verified_size = v_size,
        sha256 = v_sha256,
        verified_at = v_now
    where id = v_attachment.id;
  end loop;

  select count(*)::integer, coalesce(sum(a.verified_size), 0)
  into v_verified_attachment_count, v_verified_total
  from public.experience_attachments a
  where a.experience_id = p_experience_id and a.status = 'verified';

  if v_verified_attachment_count <> v_expected_attachment_count
     or v_verified_total > 10485760 then
    raise exception using errcode = 'P0001', message = 'ATTACHMENT_SET_MISMATCH';
  end if;

  update public.experiences
  set title = v_title,
      category = v_category,
      activity_type = v_activity_type,
      study_play = case when v_category = 'play' then 'play' else 'study' end,
      activity_date = v_activity_date,
      organization = v_organization,
      description = v_description,
      evidence_type = v_evidence_type,
      confidence = v_confidence,
      needs_confirmation = (p_candidate ->> 'needs_confirmation')::boolean,
      status = 'candidate',
      processing_mode = p_mode,
      processing_started_at = null,
      processing_request_id = null,
      error_code = null,
      last_error = null,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  update public.processing_runs
  set status = 'succeeded',
      mode = p_mode,
      model = btrim(p_model),
      input_tokens = p_input_tokens,
      output_tokens = p_output_tokens,
      estimated_cost_usd = p_estimated_cost_usd,
      completed_at = v_now,
      error_code = null
  where request_id = p_request_id and status = 'processing';

  if not found then
    raise exception using errcode = 'P0001', message = 'INVALID_PROCESSING_CLAIM';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'original_name', a.original_name,
    'storage_key', a.storage_key,
    'status', a.status,
    'sort_order', a.sort_order
  ) order by a.sort_order), '[]'::jsonb)
  into v_response_attachments
  from public.experience_attachments a
  where a.experience_id = p_experience_id;

  return jsonb_build_object(
    'ok', true,
    'experience', to_jsonb(v_experience) || jsonb_build_object('attachments', v_response_attachments),
    'request_id', p_request_id,
    'version', v_experience.version
  );
end;
$$;

create or replace function public.fail_experience_processing(
  p_experience_id uuid,
  p_request_id uuid,
  p_error_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_experience public.experiences%rowtype;
  v_error_code text := upper(btrim(coalesce(p_error_code, '')));
  v_now timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if char_length(v_error_code) not between 1 and 64
     or v_error_code !~ '^[A-Z0-9_]+$' then
    raise exception using errcode = 'P0001', message = 'INVALID_ERROR_CODE';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.status <> 'processing'
     or v_experience.processing_request_id is distinct from p_request_id then
    raise exception using errcode = 'P0001', message = 'INVALID_PROCESSING_CLAIM';
  end if;

  update public.experiences
  set status = 'failed',
      processing_started_at = null,
      processing_request_id = null,
      error_code = v_error_code,
      last_error = null,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  update public.processing_runs
  set status = 'failed', error_code = v_error_code, completed_at = v_now
  where request_id = p_request_id and status = 'processing';

  if not found then
    raise exception using errcode = 'P0001', message = 'INVALID_PROCESSING_CLAIM';
  end if;

  return jsonb_build_object(
    'ok', true,
    'experience', to_jsonb(v_experience),
    'request_id', p_request_id,
    'error_code', v_error_code
  );
end;
$$;

create or replace function public.confirm_experience(
  p_experience_id uuid,
  p_expected_version integer,
  p_title text,
  p_category text,
  p_activity_type text,
  p_activity_date date,
  p_organization text,
  p_description text,
  p_evidence_type text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_experience public.experiences%rowtype;
  v_title text := btrim(coalesce(p_title, ''));
  v_category text := lower(btrim(coalesce(p_category, '')));
  v_activity_type text := lower(btrim(coalesce(p_activity_type, '')));
  v_organization text := nullif(btrim(coalesce(p_organization, '')), '');
  v_description text := btrim(coalesce(p_description, ''));
  v_evidence_type text := lower(btrim(coalesce(p_evidence_type, '')));
  v_has_evidence boolean;
  v_points integer;
  v_points_awarded integer := 0;
  v_base_points_awarded integer := 0;
  v_evidence_points_awarded integer := 0;
  v_user_progress jsonb;
  v_achievement_deltas jsonb;
  v_now timestamptz := now();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_expected_version is null or p_expected_version < 1
     or char_length(v_title) not between 1 and 120
     or (p_activity_date is not null and not isfinite(p_activity_date))
     or v_category not in ('study', 'play', 'community', 'project', 'career')
     or v_activity_type not in (
       'project', 'competition', 'club', 'course', 'volunteer',
       'internship', 'part_time', 'research', 'certificate', 'other'
     )
     or (v_organization is not null and char_length(v_organization) > 120)
     or char_length(v_description) not between 1 and 500
     or v_evidence_type not in (
       'participation_document', 'result_document', 'certificate', 'photo',
       'presentation', 'link', 'text_only', 'other'
     ) then
    raise exception using errcode = 'P0001', message = 'INVALID_CONFIRMATION';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select * into v_experience
  from public.experiences
  where id = p_experience_id and user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.status <> 'candidate' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if v_experience.version <> p_expected_version then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
  end if;

  select exists (
    select 1
    from public.experience_attachments a
    where a.experience_id = p_experience_id and a.status = 'verified'
  ) into v_has_evidence;

  update public.experiences
  set title = v_title,
      category = v_category,
      activity_type = v_activity_type,
      study_play = case when v_category = 'play' then 'play' else 'study' end,
      activity_date = p_activity_date,
      organization = v_organization,
      description = v_description,
      evidence_type = v_evidence_type,
      needs_confirmation = false,
      status = 'confirmed',
      confirmed_at = v_now,
      error_code = null,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  with inserted as (
    insert into public.score_events (user_id, experience_id, event_type, points, created_at)
    values (v_user_id, p_experience_id, 'experience_confirmed', 20, v_now)
    on conflict (experience_id, event_type) do nothing
    returning points
  )
  select coalesce(sum(points), 0)::integer
  into v_base_points_awarded
  from inserted;

  if v_has_evidence then
    with inserted as (
      insert into public.score_events (user_id, experience_id, event_type, points, created_at)
      values (v_user_id, p_experience_id, 'evidence_verified', 10, v_now)
      on conflict (experience_id, event_type) do nothing
      returning points
    )
    select coalesce(sum(points), 0)::integer
    into v_evidence_points_awarded
    from inserted;
  end if;

  v_points_awarded := v_base_points_awarded + v_evidence_points_awarded;

  select coalesce(sum(se.points), 0)::integer into v_points
  from public.score_events se
  where se.experience_id = p_experience_id;

  v_user_progress := public.refresh_user_progress(v_user_id, v_now);

  select coalesce(jsonb_agg(jsonb_build_object(
    'achievement_id', ap.achievement_id,
    'name', a.name,
    'unlocked_at', ap.first_unlocked_at
  ) order by a.sort_order), '[]'::jsonb)
  into v_achievement_deltas
  from public.achievement_progress ap
  join public.achievements a on a.id = ap.achievement_id
  where ap.user_id = v_user_id and ap.first_unlocked_at = v_now;

  return jsonb_build_object(
    'ok', true,
    'experience', to_jsonb(v_experience),
    'points', v_points,
    'points_awarded', v_points_awarded,
    'points_breakdown', jsonb_build_object(
      'experience', v_base_points_awarded,
      'evidence', v_evidence_points_awarded
    ),
    'user_progress', v_user_progress,
    'achievement_deltas', v_achievement_deltas
  );
end;
$$;

create or replace function public.is_current_user_crew_member(
  p_crew_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.crew_members cm
      where cm.crew_id = p_crew_id
        and cm.user_id = (select auth.uid())
    );
$$;

create or replace function public.is_current_user_crew_owner(
  p_crew_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.crews c
      where c.id = p_crew_id
        and c.owner_id = (select auth.uid())
    );
$$;

insert into public.crew_members (crew_id, user_id, role)
select c.id, c.owner_id, 'owner'
from public.crews c
on conflict (crew_id, user_id) do update set role = 'owner';

update public.crew_members cm
set role = 'member'
from public.crews c
where c.id = cm.crew_id
  and cm.role = 'owner'
  and cm.user_id <> c.owner_id;

drop policy if exists crews_select_member on public.crews;
drop policy if exists crew_members_select_member on public.crew_members;
drop policy if exists crew_members_insert_owner on public.crew_members;
drop policy if exists crew_members_update_owner on public.crew_members;
drop policy if exists crew_members_delete_owner on public.crew_members;

create policy crews_select_member
on public.crews for select to authenticated
using (
  owner_id = (select auth.uid())
  or public.is_current_user_crew_member(id)
);

create policy crew_members_select_member
on public.crew_members for select to authenticated
using (
  user_id = (select auth.uid())
  or public.is_current_user_crew_member(crew_id)
  or public.is_current_user_crew_owner(crew_id)
);

revoke insert, update, delete on public.crew_members from public, anon, authenticated;

revoke all on function public.is_current_user_crew_member(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.is_current_user_crew_owner(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.is_current_user_crew_member(uuid) to authenticated;
grant execute on function public.is_current_user_crew_owner(uuid) to authenticated;

drop function if exists public.is_crew_member(uuid, uuid);
drop function if exists public.is_crew_owner(uuid, uuid);

drop policy if exists experiences_insert_own on public.experiences;
drop policy if exists experiences_update_own on public.experiences;
drop policy if exists experiences_delete_own on public.experiences;

revoke insert, update, delete on public.experiences from anon, authenticated;
grant select on public.experiences to authenticated;
grant all on public.experiences to service_role;

alter table public.experience_attachments enable row level security;
alter table public.processing_runs enable row level security;
alter table public.score_events enable row level security;
alter table public.user_progress enable row level security;
alter table public.achievement_progress enable row level security;
alter table public.tier_definitions enable row level security;

create policy experience_attachments_select_own
on public.experience_attachments for select to authenticated
using ((select auth.uid()) = user_id);

create policy processing_runs_select_own
on public.processing_runs for select to authenticated
using ((select auth.uid()) = user_id);

create policy score_events_select_own
on public.score_events for select to authenticated
using ((select auth.uid()) = user_id);

create policy user_progress_select_own
on public.user_progress for select to authenticated
using ((select auth.uid()) = user_id);

create policy achievement_progress_select_own
on public.achievement_progress for select to authenticated
using ((select auth.uid()) = user_id);

create policy tier_definitions_read_authenticated
on public.tier_definitions for select to authenticated
using (true);

revoke all on public.experience_attachments from public, anon, authenticated;
revoke all on public.processing_runs from public, anon, authenticated;
revoke all on public.score_events from public, anon, authenticated;
revoke all on public.user_progress from public, anon, authenticated;
revoke all on public.achievement_progress from public, anon, authenticated;
revoke all on public.tier_definitions from public, anon, authenticated;
revoke insert, update, delete on public.achievements from anon, authenticated;
revoke insert, update, delete on public.user_achievements from anon, authenticated;

grant select on public.experience_attachments to authenticated;
grant select on public.processing_runs to authenticated;
grant select on public.score_events to authenticated;
grant select on public.user_progress to authenticated;
grant select on public.achievement_progress to authenticated;
grant select on public.tier_definitions to authenticated;
grant select on public.achievements to authenticated;
grant select on public.user_achievements to authenticated;

grant all on public.experience_attachments to service_role;
grant all on public.processing_runs to service_role;
grant all on public.score_events to service_role;
grant all on public.user_progress to service_role;
grant all on public.achievement_progress to service_role;
grant all on public.tier_definitions to service_role;
grant all on public.achievements to service_role;
grant all on public.user_achievements to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'experience-files',
  'experience-files',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists experience_files_select_own on storage.objects;
drop policy if exists experience_files_insert_own on storage.objects;
drop policy if exists experience_files_update_own on storage.objects;
drop policy if exists experience_files_delete_own on storage.objects;

create policy experience_files_select_own
on storage.objects for select to authenticated
using (
  bucket_id = 'experience-files'
  and (
    exists (
      select 1
      from public.experience_attachments a
      where a.storage_key = name and a.user_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.experiences e
      where e.file_path = name and e.user_id = (select auth.uid())
    )
  )
);

create policy experience_files_insert_reserved
on storage.objects for insert to authenticated
with check (
  bucket_id = 'experience-files'
  and public.can_upload_experience_attachment(name, metadata)
);

create policy experience_files_delete_unconfirmed_own
on storage.objects for delete to authenticated
using (
  bucket_id = 'experience-files'
  and (
    exists (
      select 1
      from public.experience_attachments a
      join public.experiences e on e.id = a.experience_id
      where a.storage_key = name
        and a.user_id = (select auth.uid())
        and e.user_id = (select auth.uid())
        and e.status in ('draft', 'failed')
    )
    or exists (
      select 1
      from public.experiences e
      where e.file_path = name
        and e.user_id = (select auth.uid())
        and e.status in ('draft', 'failed')
    )
  )
);

revoke all on function public.set_updated_at()
  from public, anon, authenticated, service_role;
revoke all on function public.can_upload_experience_attachment(text, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.refresh_user_progress(uuid, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.create_experience_draft(text, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.discard_experience_draft(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.claim_experience_processing(uuid, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.complete_experience_processing(
  uuid, uuid, jsonb, jsonb, text, text, integer, integer, numeric
) from public, anon, authenticated, service_role;
revoke all on function public.fail_experience_processing(uuid, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.confirm_experience(
  uuid, integer, text, text, text, date, text, text, text
) from public, anon, authenticated, service_role;

grant execute on function public.can_upload_experience_attachment(text, jsonb)
  to authenticated;
grant execute on function public.create_experience_draft(text, jsonb)
  to authenticated;
grant execute on function public.discard_experience_draft(uuid)
  to authenticated;
grant execute on function public.confirm_experience(
  uuid, integer, text, text, text, date, text, text, text
) to authenticated;
grant execute on function public.claim_experience_processing(uuid, uuid, text)
  to service_role;
grant execute on function public.complete_experience_processing(
  uuid, uuid, jsonb, jsonb, text, text, integer, integer, numeric
) to service_role;
grant execute on function public.fail_experience_processing(uuid, uuid, text)
  to service_role;

drop function if exists public.on_experience_achievement_change();
drop function if exists public.sync_user_achievements(uuid);

commit;
