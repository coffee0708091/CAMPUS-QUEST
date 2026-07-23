begin;

create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text check (nickname is null or char_length(nickname) between 1 and 24),
  department text check (department is null or char_length(department) between 1 and 60),
  grade smallint not null default 1 check (grade between 1 and 6),
  play_ratio smallint not null default 40 check (play_ratio between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text check (title is null or char_length(title) between 1 and 120),
  category text check (category is null or category in (
    'project', 'competition', 'club', 'course', 'volunteer',
    'internship', 'part_time', 'research', 'certificate', 'other'
  )),
  study_play text check (study_play is null or study_play in ('study', 'play')),
  activity_date date,
  organization text check (organization is null or char_length(organization) <= 120),
  description text check (description is null or char_length(description) between 1 and 320),
  evidence_type text check (evidence_type is null or evidence_type in (
    'participation_document', 'result_document', 'certificate', 'photo',
    'presentation', 'link', 'text_only', 'other'
  )),
  confidence double precision check (confidence is null or confidence between 0 and 1),
  needs_confirmation boolean not null default true,
  source_text text not null default '' check (char_length(source_text) <= 3000),
  file_path text,
  file_name text check (file_name is null or char_length(file_name) <= 240),
  file_mime text check (file_mime is null or file_mime in (
    'image/jpeg', 'image/png', 'image/webp', 'application/pdf'
  )),
  file_size bigint check (file_size is null or file_size between 1 and 5242880),
  status text not null default 'draft' check (status in (
    'draft', 'processing', 'candidate', 'confirmed', 'failed'
  )),
  processing_mode text check (processing_mode is null or processing_mode in ('ai', 'demo')),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint experience_file_metadata_complete check (
    (file_path is null and file_name is null and file_mime is null and file_size is null)
    or
    (file_path is not null and file_name is not null and file_mime is not null and file_size is not null)
  )
);

create table public.achievements (
  id text primary key,
  name text not null,
  description text not null,
  icon text not null,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.user_achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null references public.achievements(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table public.crews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  description text check (description is null or char_length(description) <= 180),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{8}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.crew_members (
  crew_id uuid not null references public.crews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (crew_id, user_id)
);

create index experiences_user_created_idx on public.experiences (user_id, created_at desc);
create index experiences_user_status_idx on public.experiences (user_id, status);
create index crews_owner_created_idx on public.crews (owner_id, created_at desc);
create index crew_members_user_idx on public.crew_members (user_id, joined_at desc);
create index user_achievements_user_idx on public.user_achievements (user_id, unlocked_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger experiences_set_updated_at
before update on public.experiences
for each row execute function public.set_updated_at();

create trigger crews_set_updated_at
before update on public.crews
for each row execute function public.set_updated_at();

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
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.add_crew_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.crew_members (crew_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (crew_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

create trigger on_crew_created
after insert on public.crews
for each row execute function public.add_crew_owner();

insert into public.achievements (id, name, description, icon, sort_order)
values
  ('first_record', '첫 발자국', '첫 경험 카드를 만들었어요.', '01', 10),
  ('evidence_collector', '증거 수집가', '증빙이 있는 경험을 3개 남겼어요.', '02', 20),
  ('balanced_campus', '균형 탐험가', 'PLAY와 STUDY 경험을 모두 기록했어요.', '03', 30)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  sort_order = excluded.sort_order;

create or replace function public.sync_user_achievements(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  completed_count integer;
  evidence_count integer;
  study_count integer;
  play_count integer;
begin
  select
    count(*) filter (where status in ('candidate', 'confirmed')),
    count(*) filter (where status in ('candidate', 'confirmed') and file_path is not null),
    count(*) filter (where status in ('candidate', 'confirmed') and study_play = 'study'),
    count(*) filter (where status in ('candidate', 'confirmed') and study_play = 'play')
  into completed_count, evidence_count, study_count, play_count
  from public.experiences
  where user_id = target_user_id;

  if completed_count >= 1 then
    insert into public.user_achievements (user_id, achievement_id)
    values (target_user_id, 'first_record')
    on conflict do nothing;
  end if;

  if evidence_count >= 3 then
    insert into public.user_achievements (user_id, achievement_id)
    values (target_user_id, 'evidence_collector')
    on conflict do nothing;
  end if;

  if study_count >= 1 and play_count >= 1 then
    insert into public.user_achievements (user_id, achievement_id)
    values (target_user_id, 'balanced_campus')
    on conflict do nothing;
  end if;
end;
$$;

create or replace function public.on_experience_achievement_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_user_achievements(coalesce(new.user_id, old.user_id));
  return new;
end;
$$;

create trigger experiences_sync_achievements
after insert or update of status, file_path, study_play on public.experiences
for each row execute function public.on_experience_achievement_change();

create or replace function public.is_crew_member(target_crew_id uuid, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.crew_members
    where crew_id = target_crew_id and user_id = target_user_id
  );
$$;

create or replace function public.is_crew_owner(target_crew_id uuid, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.crews
    where id = target_crew_id and owner_id = target_user_id
  );
$$;

revoke all on function public.is_crew_member(uuid, uuid) from public;
revoke all on function public.is_crew_owner(uuid, uuid) from public;
grant execute on function public.is_crew_member(uuid, uuid) to authenticated;
grant execute on function public.is_crew_owner(uuid, uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.experiences enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.crews enable row level security;
alter table public.crew_members enable row level security;

create policy profiles_select_own
on public.profiles for select to authenticated
using ((select auth.uid()) = user_id);

create policy profiles_insert_own
on public.profiles for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy profiles_update_own
on public.profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy experiences_select_own
on public.experiences for select to authenticated
using ((select auth.uid()) = user_id);

create policy experiences_insert_own
on public.experiences for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy experiences_update_own
on public.experiences for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy experiences_delete_own
on public.experiences for delete to authenticated
using ((select auth.uid()) = user_id);

create policy achievements_read_authenticated
on public.achievements for select to authenticated
using (true);

create policy user_achievements_select_own
on public.user_achievements for select to authenticated
using ((select auth.uid()) = user_id);

create policy crews_select_member
on public.crews for select to authenticated
using (
  owner_id = (select auth.uid())
  or public.is_crew_member(id, (select auth.uid()))
);

create policy crews_insert_owner
on public.crews for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy crews_update_owner
on public.crews for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

create policy crews_delete_owner
on public.crews for delete to authenticated
using (owner_id = (select auth.uid()));

create policy crew_members_select_member
on public.crew_members for select to authenticated
using (
  user_id = (select auth.uid())
  or public.is_crew_member(crew_id, (select auth.uid()))
);

create policy crew_members_insert_owner
on public.crew_members for insert to authenticated
with check (public.is_crew_owner(crew_id, (select auth.uid())));

create policy crew_members_update_owner
on public.crew_members for update to authenticated
using (public.is_crew_owner(crew_id, (select auth.uid())))
with check (public.is_crew_owner(crew_id, (select auth.uid())));

create policy crew_members_delete_owner
on public.crew_members for delete to authenticated
using (public.is_crew_owner(crew_id, (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'experience-files',
  'experience-files',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy experience_files_select_own
on storage.objects for select to authenticated
using (
  bucket_id = 'experience-files'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy experience_files_insert_own
on storage.objects for insert to authenticated
with check (
  bucket_id = 'experience-files'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and storage.extension(name) in ('jpg', 'jpeg', 'png', 'webp', 'pdf')
  and exists (
    select 1 from public.experiences
    where id::text = (storage.foldername(name))[2]
      and user_id = (select auth.uid())
  )
);

create policy experience_files_update_own
on storage.objects for update to authenticated
using (
  bucket_id = 'experience-files'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
)
with check (
  bucket_id = 'experience-files'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy experience_files_delete_own
on storage.objects for delete to authenticated
using (
  bucket_id = 'experience-files'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

commit;
