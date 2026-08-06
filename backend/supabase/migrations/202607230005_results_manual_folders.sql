begin;

-- Public results contain only owner-visible derived data. Provider/model details
-- live in a non-exposed schema and are never returned by public RPCs.
create schema if not exists internal;
revoke all on schema internal from public, anon, authenticated;
grant usage on schema internal to service_role;

create table if not exists public.analysis_results (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  supersedes_result_id uuid,
  analysis_product text not null check (analysis_product in ('basic', 'precision')),
  revision_source text not null check (revision_source in ('ai', 'user')),
  title text not null check (char_length(title) between 1 and 120),
  summary text not null check (char_length(summary) between 1 and 4000),
  classification jsonb not null default '{}'::jsonb
    check (jsonb_typeof(classification) = 'object'),
  keywords text[] not null default '{}'::text[]
    check (cardinality(keywords) <= 30),
  traits jsonb not null default '[]'::jsonb
    check (jsonb_typeof(traits) = 'array'),
  competencies jsonb not null default '[]'::jsonb
    check (jsonb_typeof(competencies) = 'array'),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object'),
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  unique (experience_id, revision),
  unique (id, experience_id, user_id),
  constraint analysis_results_experience_owner_fkey
    foreign key (experience_id, user_id)
    references public.experiences(id, user_id) on delete cascade,
  constraint analysis_results_supersedes_fkey
    foreign key (supersedes_result_id, experience_id, user_id)
    references public.analysis_results(id, experience_id, user_id)
);

create unique index if not exists analysis_results_one_current_idx
  on public.analysis_results (experience_id)
  where is_current;
create index if not exists analysis_results_user_created_idx
  on public.analysis_results (user_id, created_at desc);

comment on table public.analysis_results is
  'Immutable, owner-visible derived analysis revisions. Raw experience source remains in experiences/attachments.';
comment on column public.analysis_results.revision_source is
  'ai for a generated revision; user for an owner-authored revision.';

create table if not exists internal.analysis_result_metadata (
  result_id uuid primary key
    references public.analysis_results(id) on delete cascade,
  analysis_job_id uuid,
  model_identifier text not null check (char_length(model_identifier) between 1 and 255),
  model_policy_version text
    check (model_policy_version is null or char_length(model_policy_version) between 1 and 120),
  prompt_version text not null check (char_length(prompt_version) between 1 and 120),
  tool_version text not null check (char_length(tool_version) between 1 and 120),
  provider_request_id text
    check (provider_request_id is null or char_length(provider_request_id) between 1 and 255),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  estimated_cost_usd numeric(12, 6)
    check (estimated_cost_usd is null or estimated_cost_usd >= 0),
  created_at timestamptz not null default now()
);

create unique index if not exists analysis_result_metadata_job_key
  on internal.analysis_result_metadata (analysis_job_id)
  where analysis_job_id is not null;

do $$
begin
  if to_regclass('public.analysis_jobs') is not null
     and not exists (
       select 1
       from pg_constraint
       where conname = 'analysis_result_metadata_job_fkey'
         and conrelid = 'internal.analysis_result_metadata'::regclass
     ) then
    alter table internal.analysis_result_metadata
      add constraint analysis_result_metadata_job_fkey
      foreign key (analysis_job_id)
      references public.analysis_jobs(id) on delete set null;
  end if;
end;
$$;

revoke all on internal.analysis_result_metadata from public, anon, authenticated;
grant all on internal.analysis_result_metadata to service_role;
alter table internal.analysis_result_metadata enable row level security;

create table if not exists public.activity_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index if not exists activity_folders_user_name_idx
  on public.activity_folders (user_id, lower(name));

create table if not exists public.activity_folder_experiences (
  folder_id uuid not null,
  experience_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (folder_id, experience_id),
  constraint activity_folder_experiences_folder_owner_fkey
    foreign key (folder_id, user_id)
    references public.activity_folders(id, user_id) on delete cascade,
  constraint activity_folder_experiences_experience_owner_fkey
    foreign key (experience_id, user_id)
    references public.experiences(id, user_id) on delete cascade
);

create index if not exists activity_folder_experiences_experience_idx
  on public.activity_folder_experiences (experience_id, folder_id);
create index if not exists activity_folder_experiences_user_idx
  on public.activity_folder_experiences (user_id, created_at desc);

drop trigger if exists activity_folders_set_updated_at on public.activity_folders;
create trigger activity_folders_set_updated_at
before update on public.activity_folders
for each row execute function public.set_updated_at();

create or replace function internal.assert_analysis_payload(p_payload jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_payload is null
     or jsonb_typeof(p_payload) <> 'object'
     or array(
       select key from jsonb_object_keys(p_payload) as keys(key) order by key
     ) <> array[
       'classification', 'competencies', 'details', 'keywords',
       'summary', 'title', 'traits'
     ]::text[]
     or jsonb_typeof(p_payload -> 'title') <> 'string'
     or jsonb_typeof(p_payload -> 'summary') <> 'string'
     or jsonb_typeof(p_payload -> 'classification') <> 'object'
     or jsonb_typeof(p_payload -> 'keywords') <> 'array'
     or jsonb_typeof(p_payload -> 'traits') <> 'array'
     or jsonb_typeof(p_payload -> 'competencies') <> 'array'
     or jsonb_typeof(p_payload -> 'details') <> 'object' then
    raise exception using errcode = 'P0001', message = 'INVALID_ANALYSIS_PAYLOAD';
  end if;

  if char_length(btrim(p_payload ->> 'title')) not between 1 and 120
     or char_length(btrim(p_payload ->> 'summary')) not between 1 and 4000
     or jsonb_array_length(p_payload -> 'keywords') > 30
     or jsonb_array_length(p_payload -> 'traits') > 50
     or jsonb_array_length(p_payload -> 'competencies') > 50
     or octet_length((p_payload -> 'classification')::text) > 16384
     or octet_length((p_payload -> 'traits')::text) > 32768
     or octet_length((p_payload -> 'competencies')::text) > 32768
     or octet_length((p_payload -> 'details')::text) > 65536 then
    raise exception using errcode = 'P0001', message = 'INVALID_ANALYSIS_PAYLOAD';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_payload -> 'keywords') item
    where jsonb_typeof(item) <> 'string'
       or char_length(btrim(item #>> '{}')) not between 1 and 80
  ) then
    raise exception using errcode = 'P0001', message = 'INVALID_ANALYSIS_PAYLOAD';
  end if;
end;
$$;

create or replace function public.store_analysis_result(
  p_experience_id uuid,
  p_analysis_job_id uuid,
  p_analysis_product text,
  p_payload jsonb,
  p_internal_metadata jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_experience public.experiences%rowtype;
  v_result public.analysis_results%rowtype;
  v_product text := lower(btrim(coalesce(p_analysis_product, '')));
  v_parent_id uuid;
  v_revision integer;
  v_keywords text[];
  v_model text;
  v_model_policy_version text;
  v_prompt_version text;
  v_tool_version text;
  v_provider_request_id text;
  v_input_tokens integer;
  v_output_tokens integer;
  v_estimated_cost numeric(12, 6);
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if v_product not in ('basic', 'precision') then
    raise exception using errcode = 'P0001', message = 'INVALID_ANALYSIS_PRODUCT';
  end if;

  perform internal.assert_analysis_payload(p_payload);

  if p_internal_metadata is null
     or jsonb_typeof(p_internal_metadata) <> 'object'
     or exists (
       select 1
       from jsonb_object_keys(p_internal_metadata) as keys(key)
       where key not in (
         'model_identifier', 'model_policy_version', 'prompt_version',
         'tool_version', 'provider_request_id', 'input_tokens',
         'output_tokens', 'estimated_cost_usd'
       )
     )
     or jsonb_typeof(p_internal_metadata -> 'model_identifier') <> 'string'
     or jsonb_typeof(p_internal_metadata -> 'prompt_version') <> 'string'
     or jsonb_typeof(p_internal_metadata -> 'tool_version') <> 'string'
     or (
       p_internal_metadata ? 'model_policy_version'
       and jsonb_typeof(p_internal_metadata -> 'model_policy_version') not in ('string', 'null')
     )
     or (
       p_internal_metadata ? 'provider_request_id'
       and jsonb_typeof(p_internal_metadata -> 'provider_request_id') not in ('string', 'null')
     )
     or (
       p_internal_metadata ? 'input_tokens'
       and jsonb_typeof(p_internal_metadata -> 'input_tokens') not in ('number', 'null')
     )
     or (
       p_internal_metadata ? 'output_tokens'
       and jsonb_typeof(p_internal_metadata -> 'output_tokens') not in ('number', 'null')
     )
     or (
       p_internal_metadata ? 'estimated_cost_usd'
       and jsonb_typeof(p_internal_metadata -> 'estimated_cost_usd') not in ('number', 'null')
     ) then
    raise exception using errcode = 'P0001', message = 'INVALID_INTERNAL_METADATA';
  end if;

  v_model := btrim(p_internal_metadata ->> 'model_identifier');
  v_model_policy_version := nullif(btrim(coalesce(
    p_internal_metadata ->> 'model_policy_version', ''
  )), '');
  v_prompt_version := btrim(p_internal_metadata ->> 'prompt_version');
  v_tool_version := btrim(p_internal_metadata ->> 'tool_version');
  v_provider_request_id := nullif(btrim(coalesce(
    p_internal_metadata ->> 'provider_request_id', ''
  )), '');
  v_input_tokens := (p_internal_metadata ->> 'input_tokens')::integer;
  v_output_tokens := (p_internal_metadata ->> 'output_tokens')::integer;
  v_estimated_cost := (p_internal_metadata ->> 'estimated_cost_usd')::numeric;

  if char_length(v_model) not between 1 and 255
     or char_length(v_prompt_version) not between 1 and 120
     or char_length(v_tool_version) not between 1 and 120
     or (
       v_model_policy_version is not null
       and char_length(v_model_policy_version) not between 1 and 120
     )
     or (
       v_provider_request_id is not null
       and char_length(v_provider_request_id) not between 1 and 255
     )
     or coalesce(v_input_tokens, 0) < 0
     or coalesce(v_output_tokens, 0) < 0
     or coalesce(v_estimated_cost, 0) < 0 then
    raise exception using errcode = 'P0001', message = 'INVALID_INTERNAL_METADATA';
  end if;

  select * into v_experience
  from public.experiences
  where id = p_experience_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if to_jsonb(v_experience) ? 'lifecycle_state'
     and coalesce(to_jsonb(v_experience) ->> 'lifecycle_state', '') <> 'active' then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_ACTIVE';
  end if;
  if to_regclass('public.analysis_jobs') is not null then
    if p_analysis_job_id is null or not exists (
      select 1
      from public.analysis_jobs aj
      where aj.id = p_analysis_job_id
        and aj.experience_id = p_experience_id
        and aj.user_id = v_experience.user_id
        and aj.product_key = v_product
        and aj.status in ('processing', 'succeeded')
    ) then
      raise exception using errcode = 'P0001', message = 'INVALID_ANALYSIS_JOB';
    end if;
  end if;

  if p_analysis_job_id is not null then
    select ar.* into v_result
    from internal.analysis_result_metadata arm
    join public.analysis_results ar on ar.id = arm.result_id
    where arm.analysis_job_id = p_analysis_job_id;

    if found then
      if v_result.experience_id <> p_experience_id
         or v_result.user_id <> v_experience.user_id
         or v_result.analysis_product <> v_product then
        raise exception using errcode = 'P0001', message = 'ANALYSIS_JOB_RESULT_CONFLICT';
      end if;
      return jsonb_build_object('ok', true, 'result', to_jsonb(v_result));
    end if;
  end if;

  select ar.id into v_parent_id
  from public.analysis_results ar
  where ar.experience_id = p_experience_id and ar.is_current
  for update;

  select coalesce(max(ar.revision), 0) + 1
  into v_revision
  from public.analysis_results ar
  where ar.experience_id = p_experience_id;

  update public.analysis_results
  set is_current = false
  where experience_id = p_experience_id and is_current;

  select coalesce(array_agg(value order by ordinality), '{}'::text[])
  into v_keywords
  from jsonb_array_elements_text(p_payload -> 'keywords')
    with ordinality as items(value, ordinality);

  insert into public.analysis_results (
    experience_id, user_id, revision, supersedes_result_id,
    analysis_product, revision_source, title, summary, classification,
    keywords, traits, competencies, details
  ) values (
    p_experience_id,
    v_experience.user_id,
    v_revision,
    v_parent_id,
    v_product,
    'ai',
    btrim(p_payload ->> 'title'),
    btrim(p_payload ->> 'summary'),
    p_payload -> 'classification',
    v_keywords,
    p_payload -> 'traits',
    p_payload -> 'competencies',
    p_payload -> 'details'
  )
  returning * into v_result;

  insert into internal.analysis_result_metadata (
    result_id, analysis_job_id, model_identifier, model_policy_version,
    prompt_version, tool_version, provider_request_id, input_tokens,
    output_tokens, estimated_cost_usd
  ) values (
    v_result.id,
    p_analysis_job_id,
    v_model,
    v_model_policy_version,
    v_prompt_version,
    v_tool_version,
    v_provider_request_id,
    v_input_tokens,
    v_output_tokens,
    v_estimated_cost
  );

  return jsonb_build_object('ok', true, 'result', to_jsonb(v_result));
exception
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception using errcode = 'P0001', message = 'INVALID_INTERNAL_METADATA';
end;
$$;

create or replace function public.revise_analysis_result(
  p_result_id uuid,
  p_expected_revision integer,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_source public.analysis_results%rowtype;
  v_result public.analysis_results%rowtype;
  v_payload jsonb;
  v_keywords text[];
  v_revision integer;
  v_experience_id uuid;
  v_experience public.experiences%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if p_expected_revision is null
     or p_patch is null
     or jsonb_typeof(p_patch) <> 'object'
     or p_patch = '{}'::jsonb
     or exists (
       select 1
       from jsonb_object_keys(p_patch) as keys(key)
       where key not in (
         'title', 'summary', 'classification', 'keywords',
         'traits', 'competencies', 'details'
       )
     ) then
    raise exception using errcode = 'P0001', message = 'INVALID_ANALYSIS_PATCH';
  end if;

  select ar.experience_id into v_experience_id
  from public.analysis_results ar
  where ar.id = p_result_id and ar.user_id = v_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'ANALYSIS_RESULT_NOT_FOUND';
  end if;

  select * into v_experience
  from public.experiences e
  where e.id = v_experience_id and e.user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if to_jsonb(v_experience) ? 'lifecycle_state'
     and coalesce(to_jsonb(v_experience) ->> 'lifecycle_state', '') <> 'active' then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_ACTIVE';
  end if;

  select * into v_source
  from public.analysis_results ar
  where ar.id = p_result_id
    and ar.experience_id = v_experience_id
    and ar.user_id = v_user_id
    and ar.is_current
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'ANALYSIS_RESULT_NOT_CURRENT';
  end if;
  if v_source.revision <> p_expected_revision then
    raise exception using errcode = 'P0001', message = 'VERSION_CONFLICT';
  end if;

  v_payload := jsonb_build_object(
    'title', v_source.title,
    'summary', v_source.summary,
    'classification', v_source.classification,
    'keywords', to_jsonb(v_source.keywords),
    'traits', v_source.traits,
    'competencies', v_source.competencies,
    'details', v_source.details
  ) || p_patch;
  perform internal.assert_analysis_payload(v_payload);

  select coalesce(max(ar.revision), 0) + 1
  into v_revision
  from public.analysis_results ar
  where ar.experience_id = v_experience_id;

  update public.analysis_results
  set is_current = false
  where id = v_source.id;

  select coalesce(array_agg(value order by ordinality), '{}'::text[])
  into v_keywords
  from jsonb_array_elements_text(v_payload -> 'keywords')
    with ordinality as items(value, ordinality);

  insert into public.analysis_results (
    experience_id, user_id, revision, supersedes_result_id,
    analysis_product, revision_source, title, summary, classification,
    keywords, traits, competencies, details
  ) values (
    v_experience_id,
    v_user_id,
    v_revision,
    v_source.id,
    v_source.analysis_product,
    'user',
    btrim(v_payload ->> 'title'),
    btrim(v_payload ->> 'summary'),
    v_payload -> 'classification',
    v_keywords,
    v_payload -> 'traits',
    v_payload -> 'competencies',
    v_payload -> 'details'
  )
  returning * into v_result;

  return jsonb_build_object('ok', true, 'result', to_jsonb(v_result));
end;
$$;

create or replace function public.create_manual_experience(
  p_source_text text,
  p_title text,
  p_category text,
  p_activity_type text,
  p_activity_date date,
  p_organization text,
  p_description text,
  p_evidence_type text default 'text_only'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_experience public.experiences%rowtype;
  v_source_text text := btrim(coalesce(p_source_text, ''));
  v_title text := btrim(coalesce(p_title, ''));
  v_category text := lower(btrim(coalesce(p_category, '')));
  v_activity_type text := lower(btrim(coalesce(p_activity_type, '')));
  v_organization text := nullif(btrim(coalesce(p_organization, '')), '');
  v_description text := btrim(coalesce(p_description, ''));
  v_evidence_type text := lower(btrim(coalesce(p_evidence_type, '')));
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if char_length(v_source_text) > 2000
     or (v_source_text = '' and v_description = '')
     or char_length(v_title) not between 1 and 120
     or v_category not in ('study', 'play', 'community', 'project', 'career')
     or v_activity_type not in (
       'project', 'competition', 'club', 'course', 'volunteer',
       'internship', 'part_time', 'research', 'certificate', 'other'
     )
     or (p_activity_date is not null and not isfinite(p_activity_date))
     or (v_organization is not null and char_length(v_organization) > 120)
     or char_length(v_description) not between 1 and 500
     or v_evidence_type not in (
       'participation_document', 'result_document', 'certificate', 'photo',
       'presentation', 'link', 'text_only', 'other'
     ) then
    raise exception using errcode = 'P0001', message = 'INVALID_MANUAL_EXPERIENCE';
  end if;

  insert into public.experiences (
    user_id, title, category, activity_type, study_play, activity_date,
    organization, description, evidence_type, confidence,
    needs_confirmation, source_text, status, processing_mode
  ) values (
    v_user_id,
    v_title,
    v_category,
    v_activity_type,
    case when v_category = 'play' then 'play' else 'study' end,
    p_activity_date,
    v_organization,
    v_description,
    v_evidence_type,
    null,
    true,
    v_source_text,
    'candidate',
    null
  )
  returning * into v_experience;

  return jsonb_build_object(
    'ok', true,
    'experience', to_jsonb(v_experience),
    'ticket_cost', 0,
    'points_awarded', 0
  );
end;
$$;

create or replace function public.save_activity_folder(
  p_folder_id uuid,
  p_name text,
  p_description text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
  v_folder public.activity_folders%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if char_length(v_name) not between 1 and 80
     or (v_description is not null and char_length(v_description) > 500) then
    raise exception using errcode = 'P0001', message = 'INVALID_ACTIVITY_FOLDER';
  end if;

  if p_folder_id is null then
    insert into public.activity_folders (user_id, name, description)
    values (v_user_id, v_name, v_description)
    returning * into v_folder;
  else
    update public.activity_folders
    set name = v_name, description = v_description
    where id = p_folder_id and user_id = v_user_id
    returning * into v_folder;

    if not found then
      raise exception using errcode = 'P0001', message = 'ACTIVITY_FOLDER_NOT_FOUND';
    end if;
  end if;

  return jsonb_build_object('ok', true, 'folder', to_jsonb(v_folder));
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'ACTIVITY_FOLDER_NAME_CONFLICT';
end;
$$;

create or replace function public.delete_activity_folder(p_folder_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;

  delete from public.activity_folders
  where id = p_folder_id and user_id = v_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'ACTIVITY_FOLDER_NOT_FOUND';
  end if;

  return jsonb_build_object('ok', true, 'deleted', true, 'folder_id', p_folder_id);
end;
$$;

create or replace function public.set_activity_folder_link(
  p_folder_id uuid,
  p_experience_id uuid,
  p_linked boolean default true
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
  if p_linked is null then
    raise exception using errcode = 'P0001', message = 'INVALID_FOLDER_LINK';
  end if;

  perform 1
  from public.activity_folders f
  where f.id = p_folder_id and f.user_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'ACTIVITY_FOLDER_NOT_FOUND';
  end if;

  select * into v_experience
  from public.experiences e
  where e.id = p_experience_id and e.user_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_FOUND';
  end if;
  if to_jsonb(v_experience) ? 'lifecycle_state'
     and coalesce(to_jsonb(v_experience) ->> 'lifecycle_state', '') <> 'active' then
    raise exception using errcode = 'P0001', message = 'EXPERIENCE_NOT_ACTIVE';
  end if;

  if p_linked then
    insert into public.activity_folder_experiences (
      folder_id, experience_id, user_id
    ) values (
      p_folder_id, p_experience_id, v_user_id
    )
    on conflict (folder_id, experience_id) do nothing;
  else
    delete from public.activity_folder_experiences
    where folder_id = p_folder_id
      and experience_id = p_experience_id
      and user_id = v_user_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'folder_id', p_folder_id,
    'experience_id', p_experience_id,
    'linked', p_linked
  );
end;
$$;

create or replace function public.purge_experience_derived_data(
  p_experience_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result_count integer;
  v_link_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_experience_id is null or p_user_id is null then
    raise exception using errcode = 'P0001', message = 'INVALID_PURGE_TARGET';
  end if;

  -- Idempotent for both tombstone-preserving purge and post-cascade retries.
  with deleted as (
    delete from public.activity_folder_experiences
    where experience_id = p_experience_id and user_id = p_user_id
    returning 1
  )
  select count(*)::integer into v_link_count from deleted;

  with deleted as (
    delete from public.analysis_results
    where experience_id = p_experience_id and user_id = p_user_id
    returning 1
  )
  select count(*)::integer into v_result_count from deleted;

  return jsonb_build_object(
    'ok', true,
    'experience_id', p_experience_id,
    'analysis_results_deleted', v_result_count,
    'folder_links_deleted', v_link_count
  );
end;
$$;

alter table public.analysis_results enable row level security;
alter table public.activity_folders enable row level security;
alter table public.activity_folder_experiences enable row level security;

drop policy if exists analysis_results_select_own on public.analysis_results;
create policy analysis_results_select_own
on public.analysis_results for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists activity_folders_select_own on public.activity_folders;
create policy activity_folders_select_own
on public.activity_folders for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists activity_folder_experiences_select_own
  on public.activity_folder_experiences;
create policy activity_folder_experiences_select_own
on public.activity_folder_experiences for select to authenticated
using ((select auth.uid()) = user_id);

revoke all on public.analysis_results from public, anon, authenticated;
revoke all on public.activity_folders from public, anon, authenticated;
revoke all on public.activity_folder_experiences from public, anon, authenticated;
revoke select on public.processing_runs from authenticated;
grant select on public.analysis_results to authenticated;
grant select on public.activity_folders to authenticated;
grant select on public.activity_folder_experiences to authenticated;
grant all on public.analysis_results to service_role;
grant all on public.activity_folders to service_role;
grant all on public.activity_folder_experiences to service_role;

revoke all on function internal.assert_analysis_payload(jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.store_analysis_result(uuid, uuid, text, jsonb, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.revise_analysis_result(uuid, integer, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.create_manual_experience(
  text, text, text, text, date, text, text, text
) from public, anon, authenticated, service_role;
revoke all on function public.save_activity_folder(uuid, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.delete_activity_folder(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.set_activity_folder_link(uuid, uuid, boolean)
  from public, anon, authenticated, service_role;
revoke all on function public.purge_experience_derived_data(uuid, uuid)
  from public, anon, authenticated, service_role;

grant execute on function public.store_analysis_result(uuid, uuid, text, jsonb, jsonb)
  to service_role;
grant execute on function public.revise_analysis_result(uuid, integer, jsonb)
  to authenticated;
grant execute on function public.create_manual_experience(
  text, text, text, text, date, text, text, text
) to authenticated;
grant execute on function public.save_activity_folder(uuid, text, text)
  to authenticated;
grant execute on function public.delete_activity_folder(uuid)
  to authenticated;
grant execute on function public.set_activity_folder_link(uuid, uuid, boolean)
  to authenticated;
grant execute on function public.purge_experience_derived_data(uuid, uuid)
  to service_role;

do $$
begin
  if has_schema_privilege('authenticated', 'internal', 'USAGE')
     or has_table_privilege(
       'authenticated', 'internal.analysis_result_metadata', 'SELECT'
     )
     or has_table_privilege('authenticated', 'public.analysis_results', 'INSERT')
     or has_table_privilege('authenticated', 'public.processing_runs', 'SELECT')
     or not has_table_privilege('authenticated', 'public.analysis_results', 'SELECT') then
    raise exception 'RESULT_PERMISSION_INVARIANT_FAILED';
  end if;
end;
$$;

commit;
