begin;

alter table public.profiles
  add column if not exists career_interest text
  check (career_interest is null or char_length(career_interest) <= 120);

create table public.competencies (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  name_ko text not null unique,
  description text not null,
  sort_order smallint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.ai_analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_type text not null check (job_type in ('experience', 'career', 'recommendation')),
  resource_id text not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed')),
  provider text not null default 'mock',
  model text,
  prompt_version text not null default 'v1',
  attempts smallint not null default 0 check (attempts between 0 and 5),
  input_snapshot jsonb not null default '{}'::jsonb,
  output_snapshot jsonb,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.experience_analyses (
  experience_id uuid primary key references public.experiences(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  summary text not null check (char_length(summary) between 1 and 500),
  expanded_description text not null check (char_length(expanded_description) between 1 and 2000),
  keywords text[] not null default '{}',
  career_relevant boolean not null default false,
  career_relevance_reason text,
  confidence double precision not null default 0.5 check (confidence between 0 and 1),
  analysis_version text not null default 'v1',
  provider text not null default 'mock',
  user_confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.experience_competencies (
  experience_id uuid not null references public.experiences(id) on delete cascade,
  competency_code text not null references public.competencies(code),
  score smallint not null check (score between 0 and 10),
  reason text not null check (char_length(reason) between 1 and 500),
  confidence double precision not null default 0.5 check (confidence between 0 and 1),
  source text not null default 'ai' check (source in ('ai', 'rule', 'user', 'admin')),
  created_at timestamptz not null default now(),
  primary key (experience_id, competency_code)
);

create table public.career_profiles (
  id uuid primary key default gen_random_uuid(),
  normalized_name text not null unique,
  display_name text not null,
  summary text not null,
  keywords text[] not null default '{}',
  analysis_version text not null default 'v1',
  provider text not null default 'mock',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.career_competencies (
  career_profile_id uuid not null references public.career_profiles(id) on delete cascade,
  competency_code text not null references public.competencies(code),
  target_score smallint not null check (target_score between 0 and 100),
  importance text not null check (importance in ('low', 'medium', 'high')),
  reason text not null,
  created_at timestamptz not null default now(),
  primary key (career_profile_id, competency_code)
);

create table public.user_career_targets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  career_profile_id uuid not null references public.career_profiles(id),
  custom_label text,
  selected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.activity_recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  competency_code text not null references public.competencies(code),
  title text not null,
  description text not null,
  expected_gain smallint not null default 10 check (expected_gain between 1 and 20),
  status text not null default 'suggested' check (status in ('suggested', 'accepted', 'completed', 'dismissed')),
  source text not null default 'mock' check (source in ('mock', 'ai', 'rule', 'admin')),
  based_on_version text not null default 'v1',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_analysis_jobs_user_created_idx on public.ai_analysis_jobs (user_id, created_at desc);
create index experience_analyses_user_idx on public.experience_analyses (user_id, updated_at desc);
create index experience_competencies_code_idx on public.experience_competencies (competency_code);
create index activity_recommendations_user_status_idx on public.activity_recommendations (user_id, status, created_at desc);

create trigger experience_analyses_set_updated_at before update on public.experience_analyses
for each row execute function public.set_updated_at();
create trigger career_profiles_set_updated_at before update on public.career_profiles
for each row execute function public.set_updated_at();
create trigger user_career_targets_set_updated_at before update on public.user_career_targets
for each row execute function public.set_updated_at();
create trigger activity_recommendations_set_updated_at before update on public.activity_recommendations
for each row execute function public.set_updated_at();

insert into public.competencies (code, name_ko, description, sort_order) values
  ('job_knowledge', '직무 전문성', '전공 및 목표 직무에 필요한 지식과 이해', 10),
  ('problem_solving', '문제 해결', '문제를 정의하고 실행 가능한 해결책을 만드는 능력', 20),
  ('communication', '커뮤니케이션', '상대와 상황에 맞게 정보를 전달하고 조율하는 능력', 30),
  ('collaboration', '협업', '역할을 나누고 공동 목표를 달성하는 능력', 40),
  ('planning', '기획', '목표, 일정, 자원을 구조화하는 능력', 50),
  ('execution', '프로젝트 실행', '계획을 결과물로 완성하는 능력', 60),
  ('analysis', '분석력', '정보와 근거를 바탕으로 의미를 도출하는 능력', 70),
  ('leadership', '리더십', '팀의 방향과 참여를 이끄는 능력', 80),
  ('creativity', '창의성', '새로운 관점과 아이디어를 제안하는 능력', 90),
  ('self_direction', '자기주도', '스스로 목표를 설정하고 지속적으로 수행하는 능력', 100),
  ('portfolio', '포트폴리오', '경험과 결과물을 설득력 있게 구성하는 능력', 110)
on conflict (code) do update set
  name_ko = excluded.name_ko,
  description = excluded.description,
  sort_order = excluded.sort_order;

alter table public.competencies enable row level security;
alter table public.ai_analysis_jobs enable row level security;
alter table public.experience_analyses enable row level security;
alter table public.experience_competencies enable row level security;
alter table public.career_profiles enable row level security;
alter table public.career_competencies enable row level security;
alter table public.user_career_targets enable row level security;
alter table public.activity_recommendations enable row level security;

create policy competencies_read on public.competencies for select to authenticated using (active);
create policy analysis_jobs_read_own on public.ai_analysis_jobs for select to authenticated using ((select auth.uid()) = user_id);
create policy experience_analyses_read_own on public.experience_analyses for select to authenticated using ((select auth.uid()) = user_id);
create policy experience_analyses_update_own on public.experience_analyses for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy experience_competencies_read_own on public.experience_competencies for select to authenticated using (exists (select 1 from public.experiences e where e.id = experience_id and e.user_id = (select auth.uid())));
create policy career_profiles_read on public.career_profiles for select to authenticated using (active);
create policy career_competencies_read on public.career_competencies for select to authenticated using (exists (select 1 from public.career_profiles c where c.id = career_profile_id and c.active));
create policy user_career_targets_all_own on public.user_career_targets for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy activity_recommendations_read_own on public.activity_recommendations for select to authenticated using ((select auth.uid()) = user_id);
create policy activity_recommendations_update_own on public.activity_recommendations for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

commit;
