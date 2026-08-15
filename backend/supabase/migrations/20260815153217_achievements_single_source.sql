begin;

alter table public.achievements
  drop constraint if exists achievements_criteria_type_check;

alter table public.achievements
  add constraint achievements_criteria_type_check
    check (criteria_type in (
      'confirmed_total', 'verified_evidence', 'category_count', 'balanced',
      'public_experience'
    ));

insert into public.achievements (
  id, name, description, icon, sort_order, category, criteria_type,
  criteria_category, target_count, tier_id, points_reward, is_active
)
values (
  'open_sharer',
  'OPEN SHARER',
  '내 경험을 처음으로 공개해 다른 사용자와 나눴어요.',
  '↗',
  85,
  'community',
  'public_experience',
  null,
  1,
  'growth_explorer',
  0,
  true
)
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
  v_public_count integer;
  v_tier_id text;
  v_progress public.user_progress%rowtype;
begin
  if p_user_id is null or p_as_of is null then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST';
  end if;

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
    count(*) filter (where e.category = 'career')::integer,
    count(*) filter (where e.visibility = 'public' and exists (
      select 1
      from public.experience_public_snapshots eps
      where eps.experience_id = e.id
        and eps.owner_id = e.user_id
        and eps.publication_state = 'published'
        and eps.withdrawn_at is null
    ))::integer
  into
    v_confirmed_count, v_evidence_count, v_study_count, v_play_count,
    v_community_count, v_project_count, v_career_count, v_public_count
  from public.experiences e
  where e.user_id = p_user_id
    and e.status = 'confirmed'
    and e.lifecycle_state = 'active';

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

  with achievement_values as (
    select
      a.*,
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
        when 'public_experience' then v_public_count
        else 0
      end::integer as calculated_progress
    from public.achievements a
    where a.is_active
  )
  insert into public.achievement_progress (
    user_id, achievement_id, progress_value, target_count,
    current_tier, next_target, first_unlocked_at, updated_at
  )
  select
    p_user_id,
    a.id,
    a.calculated_progress,
    a.target_count,
    case when a.calculated_progress >= a.target_count then case a.tier_id
      when 'record_starter' then 'bronze'
      when 'growth_explorer' then 'silver'
      when 'gold_curator' then 'gold'
      when 'platinum_curator' then 'platinum'
      else 'bronze'
    end else null end,
    case when a.calculated_progress >= a.target_count then null else a.target_count end,
    case when a.calculated_progress >= a.target_count then p_as_of else null end,
    p_as_of
  from achievement_values a
  on conflict (user_id, achievement_id) do update set
    progress_value = excluded.progress_value,
    target_count = excluded.target_count,
    current_tier = coalesce(public.achievement_progress.current_tier, excluded.current_tier),
    next_target = case
      when coalesce(
        public.achievement_progress.first_unlocked_at,
        excluded.first_unlocked_at
      ) is not null then null
      else excluded.next_target
    end,
    first_unlocked_at = coalesce(
      public.achievement_progress.first_unlocked_at,
      excluded.first_unlocked_at
    ),
    updated_at = excluded.updated_at;

  insert into public.user_achievements (user_id, achievement_id, unlocked_at)
  select ap.user_id, ap.achievement_id, ap.first_unlocked_at
  from public.achievement_progress ap
  where ap.user_id = p_user_id and ap.first_unlocked_at is not null
  on conflict (user_id, achievement_id) do update set
    unlocked_at = excluded.unlocked_at;

  return to_jsonb(v_progress);
end;
$$;

create or replace function public.refresh_progress_after_experience_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'confirmed' and (
    old.status is distinct from new.status
    or old.category is distinct from new.category
    or old.lifecycle_state is distinct from new.lifecycle_state
    or old.visibility is distinct from new.visibility
  ) then
    perform public.refresh_user_progress(new.user_id, statement_timestamp());
  end if;
  return new;
end;
$$;

drop trigger if exists experiences_refresh_progress_after_change
  on public.experiences;
create trigger experiences_refresh_progress_after_change
after update of status, category, lifecycle_state, visibility
on public.experiences
for each row execute function public.refresh_progress_after_experience_change();

revoke all on function public.refresh_progress_after_experience_change()
  from public, anon, authenticated, service_role;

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

commit;
