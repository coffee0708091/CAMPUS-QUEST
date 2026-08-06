begin;

-- UI profile fields. Authentication metadata is untrusted, so the trigger and
-- the update RPC both normalize every value before it reaches this table.
alter table public.profiles
  add column if not exists hobbies text[] not null default '{}'::text[],
  add column if not exists student_id text,
  add column if not exists university text,
  add column if not exists bio text,
  add column if not exists career_interest text,
  add column if not exists ranking_visible boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_hobbies_check'
  ) then
    alter table public.profiles
      add constraint profiles_hobbies_check check (cardinality(hobbies) <= 12);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_student_id_check'
  ) then
    alter table public.profiles
      add constraint profiles_student_id_check
      check (student_id is null or char_length(student_id) between 1 and 30);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_university_check'
  ) then
    alter table public.profiles
      add constraint profiles_university_check
      check (university is null or char_length(university) between 1 and 120);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_bio_check'
  ) then
    alter table public.profiles
      add constraint profiles_bio_check
      check (bio is null or char_length(bio) between 1 and 300);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_career_interest_check'
  ) then
    alter table public.profiles
      add constraint profiles_career_interest_check
      check (
        career_interest is null
        or char_length(career_interest) between 1 and 120
      );
  end if;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_hobbies text[];
  v_grade smallint := case
    when coalesce(v_meta ->> 'grade', '') ~ '^[1-6]$'
      then (v_meta ->> 'grade')::smallint
    else 1
  end;
  v_study_ratio smallint := case
    when coalesce(v_meta ->> 'study_ratio', '') ~ '^[0-9]{1,3}$'
      then least(100, greatest(0, (v_meta ->> 'study_ratio')::integer))::smallint
    else 60
  end;
begin
  select coalesce(array_agg(value order by ordinal), '{}'::text[])
  into v_hobbies
  from (
    select left(btrim(item.value #>> '{}'), 30) as value, item.ordinality as ordinal
    from jsonb_array_elements(
      case
        when jsonb_typeof(v_meta -> 'hobbies') = 'array'
          then v_meta -> 'hobbies'
        else '[]'::jsonb
      end
    ) with ordinality as item(value, ordinality)
    where jsonb_typeof(item.value) = 'string'
      and btrim(item.value #>> '{}') <> ''
    order by item.ordinality
    limit 12
  ) normalized;

  insert into public.profiles (
    user_id, nickname, department, grade, play_ratio, hobbies, student_id,
    university, bio, career_interest, ranking_visible
  ) values (
    new.id,
    nullif(left(btrim(coalesce(v_meta ->> 'nickname', '')), 24), ''),
    nullif(left(btrim(coalesce(v_meta ->> 'major', '')), 60), ''),
    v_grade,
    100 - v_study_ratio,
    v_hobbies,
    nullif(left(btrim(coalesce(v_meta ->> 'student_id', '')), 30), ''),
    nullif(left(btrim(coalesce(v_meta ->> 'university', '')), 120), ''),
    nullif(left(btrim(coalesce(v_meta ->> 'bio', '')), 300), ''),
    nullif(left(btrim(coalesce(v_meta ->> 'career_interest', '')), 120), ''),
    false
  )
  on conflict (user_id) do nothing;

  perform public.refresh_user_progress(new.id, now());
  return new;
end;
$$;

create or replace function public.update_my_profile(
  p_nickname text,
  p_hobbies text[],
  p_grade smallint,
  p_student_id text,
  p_study_ratio smallint,
  p_major text,
  p_career_interest text,
  p_university text,
  p_bio text,
  p_ranking_visible boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_hobbies text[];
  v_profile public.profiles%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select coalesce(array_agg(value order by ordinal), '{}'::text[])
  into v_hobbies
  from (
    select left(btrim(item.value), 30) as value, item.ordinality as ordinal
    from unnest(coalesce(p_hobbies, '{}'::text[]))
      with ordinality as item(value, ordinality)
    where btrim(item.value) <> ''
    order by item.ordinality
    limit 12
  ) normalized;

  if char_length(btrim(coalesce(p_nickname, ''))) not between 1 and 24
    or p_grade not between 1 and 6
    or p_study_ratio not between 0 and 100
    or char_length(btrim(coalesce(p_major, ''))) > 60
    or char_length(btrim(coalesce(p_student_id, ''))) > 30
    or char_length(btrim(coalesce(p_career_interest, ''))) > 120
    or char_length(btrim(coalesce(p_university, ''))) > 120
    or char_length(btrim(coalesce(p_bio, ''))) > 300 then
    raise exception using errcode = 'P0001', message = 'INVALID_PROFILE';
  end if;

  insert into public.profiles (
    user_id, nickname, department, grade, play_ratio, hobbies, student_id,
    university, bio, career_interest, ranking_visible
  ) values (
    v_user_id,
    btrim(p_nickname),
    nullif(btrim(coalesce(p_major, '')), ''),
    p_grade,
    100 - p_study_ratio,
    v_hobbies,
    nullif(btrim(coalesce(p_student_id, '')), ''),
    nullif(btrim(coalesce(p_university, '')), ''),
    nullif(btrim(coalesce(p_bio, '')), ''),
    nullif(btrim(coalesce(p_career_interest, '')), ''),
    coalesce(p_ranking_visible, false)
  )
  on conflict (user_id) do update set
    nickname = excluded.nickname,
    department = excluded.department,
    grade = excluded.grade,
    play_ratio = excluded.play_ratio,
    hobbies = excluded.hobbies,
    student_id = excluded.student_id,
    university = excluded.university,
    bio = excluded.bio,
    career_interest = excluded.career_interest,
    ranking_visible = excluded.ranking_visible
  returning * into v_profile;

  return jsonb_build_object('ok', true, 'profile', to_jsonb(v_profile));
end;
$$;

-- Crew discovery and membership are server-authoritative. The browser never
-- writes crew_members directly.
alter table public.crews
  add column if not exists visibility text not null default 'public',
  add column if not exists capacity smallint not null default 8,
  add column if not exists tags text[] not null default '{}'::text[],
  add column if not exists next_activity text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.crews'::regclass
      and conname = 'crews_visibility_check'
  ) then
    alter table public.crews
      add constraint crews_visibility_check
      check (visibility in ('public', 'private'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.crews'::regclass
      and conname = 'crews_capacity_check'
  ) then
    alter table public.crews
      add constraint crews_capacity_check check (capacity between 2 and 30);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.crews'::regclass
      and conname = 'crews_tags_check'
  ) then
    alter table public.crews
      add constraint crews_tags_check check (cardinality(tags) <= 10);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.crews'::regclass
      and conname = 'crews_next_activity_check'
  ) then
    alter table public.crews
      add constraint crews_next_activity_check
      check (next_activity is null or char_length(next_activity) <= 160);
  end if;
end;
$$;

create index if not exists crews_public_created_idx
  on public.crews (created_at desc)
  where visibility = 'public';

drop policy if exists crews_select_member on public.crews;
create policy crews_select_visible
on public.crews for select to authenticated
using (
  visibility = 'public'
  or owner_id = (select auth.uid())
  or public.is_current_user_crew_member(id)
);

create or replace function public.create_crew(
  p_name text,
  p_description text,
  p_visibility text,
  p_capacity smallint,
  p_tags text[],
  p_next_activity text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_tags text[];
  v_crew public.crews%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select coalesce(array_agg(value order by ordinal), '{}'::text[])
  into v_tags
  from (
    select left(btrim(item.value), 30) as value, item.ordinality as ordinal
    from unnest(coalesce(p_tags, '{}'::text[]))
      with ordinality as item(value, ordinality)
    where btrim(item.value) <> ''
    order by item.ordinality
    limit 10
  ) normalized;

  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40
    or char_length(btrim(coalesce(p_description, ''))) > 180
    or p_visibility not in ('public', 'private')
    or p_capacity not between 2 and 30
    or char_length(btrim(coalesce(p_next_activity, ''))) > 160 then
    raise exception using errcode = 'P0001', message = 'INVALID_CREW';
  end if;

  insert into public.crews (
    owner_id, name, description, invite_code, visibility, capacity, tags,
    next_activity
  ) values (
    v_user_id,
    btrim(p_name),
    nullif(btrim(coalesce(p_description, '')), ''),
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    p_visibility,
    p_capacity,
    v_tags,
    nullif(btrim(coalesce(p_next_activity, '')), '')
  )
  returning * into v_crew;

  return jsonb_build_object('ok', true, 'crew', to_jsonb(v_crew));
end;
$$;

create or replace function public.toggle_crew_membership(p_crew_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_crew public.crews%rowtype;
  v_member_count integer;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  select * into v_crew
  from public.crews
  where id = p_crew_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'CREW_NOT_FOUND';
  end if;

  if exists (
    select 1 from public.crew_members
    where crew_id = p_crew_id and user_id = v_user_id
  ) then
    if v_crew.owner_id = v_user_id then
      raise exception using errcode = 'P0001', message = 'OWNER_CANNOT_LEAVE';
    end if;
    delete from public.crew_members
    where crew_id = p_crew_id and user_id = v_user_id;
    select count(*)::integer into v_member_count
    from public.crew_members where crew_id = p_crew_id;
    return jsonb_build_object(
      'ok', true, 'crew_id', p_crew_id, 'joined', false,
      'member_count', v_member_count
    );
  end if;

  if v_crew.visibility <> 'public' then
    raise exception using errcode = 'P0001', message = 'PRIVATE_CREW';
  end if;

  select count(*)::integer into v_member_count
  from public.crew_members where crew_id = p_crew_id;
  if v_member_count >= v_crew.capacity then
    raise exception using errcode = 'P0001', message = 'CREW_FULL';
  end if;

  insert into public.crew_members (crew_id, user_id, role)
  values (p_crew_id, v_user_id, 'member')
  on conflict (crew_id, user_id) do nothing;

  return jsonb_build_object(
    'ok', true, 'crew_id', p_crew_id, 'joined', true,
    'member_count', v_member_count + 1
  );
end;
$$;

create or replace function public.list_crews()
returns table (
  id uuid,
  name text,
  description text,
  visibility text,
  member_count bigint,
  capacity smallint,
  rank bigint,
  activity_score bigint,
  tags text[],
  next_activity text,
  joined boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with visible as (
    select
      c.id,
      c.name,
      c.description,
      c.visibility,
      count(cm.user_id)::bigint as member_count,
      c.capacity,
      coalesce(sum(up.total_points), 0)::bigint as activity_score,
      c.tags,
      c.next_activity,
      bool_or(cm.user_id = (select auth.uid())) as joined,
      c.created_at
    from public.crews c
    left join public.crew_members cm on cm.crew_id = c.id
    left join public.user_progress up on up.user_id = cm.user_id
    where (select auth.uid()) is not null
      and (
        c.visibility = 'public'
        or exists (
          select 1 from public.crew_members own
          where own.crew_id = c.id and own.user_id = (select auth.uid())
        )
      )
    group by c.id
  )
  select
    visible.id,
    visible.name,
    visible.description,
    visible.visibility,
    visible.member_count,
    visible.capacity,
    dense_rank() over (
      order by visible.activity_score desc, visible.created_at, visible.id
    )::bigint as rank,
    visible.activity_score,
    visible.tags,
    visible.next_activity,
    visible.joined
  from visible
  order by rank, visible.created_at;
$$;

-- Persisted goal plans replace the former global localStorage state.
create table public.user_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  category text not null check (
    category in ('study', 'play', 'community', 'project', 'career')
  ),
  target_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.user_goal_items (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 180),
  done boolean not null default false,
  source text not null check (source in ('ai', 'community', 'personal')),
  required boolean not null,
  sort_order smallint not null check (sort_order between 0 and 19),
  created_at timestamptz not null default now(),
  constraint user_goal_items_goal_owner_fkey
    foreign key (goal_id, user_id)
    references public.user_goals(id, user_id) on delete cascade,
  unique (goal_id, sort_order)
);

create index user_goals_user_target_idx
  on public.user_goals (user_id, target_date);
create index user_goal_items_goal_idx
  on public.user_goal_items (goal_id, sort_order);

create trigger user_goals_set_updated_at
before update on public.user_goals
for each row execute function public.set_updated_at();

alter table public.user_goals enable row level security;
alter table public.user_goal_items enable row level security;

create policy user_goals_select_own
on public.user_goals for select to authenticated
using (user_id = (select auth.uid()));

create policy user_goal_items_select_own
on public.user_goal_items for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.create_goal(
  p_title text,
  p_category text,
  p_target_date date,
  p_required jsonb,
  p_optional jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_goal public.user_goals%rowtype;
  v_item jsonb;
  v_index smallint := 0;
  v_label text;
  v_source text;
  v_required boolean;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 160
    or p_category not in ('study', 'play', 'community', 'project', 'career')
    or p_target_date is null
    or jsonb_typeof(coalesce(p_required, 'null'::jsonb)) <> 'array'
    or jsonb_typeof(coalesce(p_optional, 'null'::jsonb)) <> 'array'
    or jsonb_array_length(p_required) + jsonb_array_length(p_optional) > 20 then
    raise exception using errcode = 'P0001', message = 'INVALID_GOAL';
  end if;

  insert into public.user_goals (user_id, title, category, target_date)
  values (v_user_id, btrim(p_title), p_category, p_target_date)
  returning * into v_goal;

  for v_required, v_item in
    select true, value from jsonb_array_elements(p_required)
    union all
    select false, value from jsonb_array_elements(p_optional)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = 'P0001', message = 'INVALID_GOAL_ITEM';
    end if;
    v_label := btrim(coalesce(v_item ->> 'label', ''));
    v_source := coalesce(v_item ->> 'source', 'personal');
    if char_length(v_label) not between 1 and 180
      or v_source not in ('ai', 'community', 'personal') then
      raise exception using errcode = 'P0001', message = 'INVALID_GOAL_ITEM';
    end if;
    insert into public.user_goal_items (
      goal_id, user_id, label, source, required, sort_order
    ) values (
      v_goal.id, v_user_id, v_label, v_source, v_required, v_index
    );
    v_index := v_index + 1;
  end loop;

  return jsonb_build_object('ok', true, 'goal_id', v_goal.id);
end;
$$;

create or replace function public.toggle_goal_item(
  p_goal_id uuid,
  p_item_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_done boolean;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  update public.user_goal_items
  set done = not done
  where id = p_item_id and goal_id = p_goal_id and user_id = v_user_id
  returning done into v_done;

  if not found then
    raise exception using errcode = 'P0001', message = 'GOAL_ITEM_NOT_FOUND';
  end if;

  return jsonb_build_object(
    'ok', true, 'goal_id', p_goal_id, 'item_id', p_item_id, 'done', v_done
  );
end;
$$;

-- Confirmed records can be corrected without exposing direct table UPDATE.
create or replace function public.update_confirmed_experience(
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
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120
    or p_category not in ('study', 'play', 'community', 'project', 'career')
    or p_activity_type not in (
      'project', 'competition', 'club', 'course', 'volunteer',
      'internship', 'part_time', 'research', 'certificate', 'other'
    )
    or char_length(btrim(coalesce(p_organization, ''))) > 120
    or char_length(btrim(coalesce(p_description, ''))) not between 1 and 500
    or p_evidence_type not in (
      'participation_document', 'result_document', 'certificate', 'photo',
      'presentation', 'link', 'text_only', 'other'
    ) then
    raise exception using errcode = 'P0001', message = 'INVALID_EXPERIENCE';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id and user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if v_experience.status <> 'confirmed'
    or v_experience.lifecycle_state <> 'active' then
    raise exception using errcode = 'P0001', message = 'INVALID_STATE';
  end if;
  if v_experience.version <> p_expected_version then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
  end if;

  update public.experiences
  set title = btrim(p_title),
      category = p_category,
      activity_type = p_activity_type,
      activity_date = p_activity_date,
      organization = nullif(btrim(coalesce(p_organization, '')), ''),
      description = btrim(p_description),
      evidence_type = p_evidence_type,
      needs_confirmation = false,
      version = version + 1
  where id = p_experience_id and user_id = v_user_id
  returning * into v_experience;

  return jsonb_build_object('ok', true, 'experience', to_jsonb(v_experience));
end;
$$;

create or replace function public.list_personal_rankings(p_limit integer default 15)
returns table (
  id uuid,
  rank bigint,
  name text,
  detail text,
  score integer,
  achievements bigint,
  records integer,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with visible as (
    select
      p.user_id as id,
      coalesce(p.nickname, 'CampusQuester') as name,
      concat_ws(
        ' · ',
        nullif(p.department, ''),
        case when p.grade is not null then p.grade::text || '학년' end
      ) as detail,
      up.total_points as score,
      (
        select count(*) from public.achievement_progress ap
        where ap.user_id = p.user_id and ap.first_unlocked_at is not null
      )::bigint as achievements,
      up.confirmed_count as records,
      p.user_id = (select auth.uid()) as is_current
    from public.profiles p
    join public.user_progress up on up.user_id = p.user_id
    where (select auth.uid()) is not null
      and (p.ranking_visible or p.user_id = (select auth.uid()))
  )
  select
    visible.id,
    dense_rank() over (order by visible.score desc, visible.id)::bigint as rank,
    visible.name,
    visible.detail,
    visible.score,
    visible.achievements,
    visible.records,
    visible.is_current
  from visible
  order by rank, visible.id
  limit least(50, greatest(1, coalesce(p_limit, 15)));
$$;

revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;

revoke insert, update, delete on public.crews from anon, authenticated;
grant select on public.crews to authenticated;
grant all on public.crews to service_role;

revoke all on public.user_goals, public.user_goal_items
  from public, anon, authenticated;
grant select on public.user_goals, public.user_goal_items to authenticated;
grant all on public.user_goals, public.user_goal_items to service_role;

revoke all on function public.handle_new_user()
  from public, anon, authenticated, service_role;
revoke all on function public.update_my_profile(
  text, text[], smallint, text, smallint, text, text, text, text, boolean
) from public, anon, authenticated, service_role;
revoke all on function public.create_crew(
  text, text, text, smallint, text[], text
) from public, anon, authenticated, service_role;
revoke all on function public.toggle_crew_membership(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.list_crews()
  from public, anon, authenticated, service_role;
revoke all on function public.create_goal(text, text, date, jsonb, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.toggle_goal_item(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.update_confirmed_experience(
  uuid, integer, text, text, text, date, text, text, text
) from public, anon, authenticated, service_role;
revoke all on function public.list_personal_rankings(integer)
  from public, anon, authenticated, service_role;

grant execute on function public.update_my_profile(
  text, text[], smallint, text, smallint, text, text, text, text, boolean
) to authenticated;
grant execute on function public.create_crew(
  text, text, text, smallint, text[], text
) to authenticated;
grant execute on function public.toggle_crew_membership(uuid) to authenticated;
grant execute on function public.list_crews() to authenticated;
grant execute on function public.create_goal(text, text, date, jsonb, jsonb)
  to authenticated;
grant execute on function public.toggle_goal_item(uuid, uuid) to authenticated;
grant execute on function public.update_confirmed_experience(
  uuid, integer, text, text, text, date, text, text, text
) to authenticated;
grant execute on function public.list_personal_rankings(integer) to authenticated;

commit;
