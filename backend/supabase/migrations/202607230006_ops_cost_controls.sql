begin;

-- Backend-only operations controls. No source text, prompt, secret, free-form
-- provider error, IP address, or original file metadata belongs in these tables.

create table if not exists public.ai_ops_settings (
  singleton boolean primary key default true check (singleton),
  monthly_budget_limit_usd numeric(14, 6) check (
    monthly_budget_limit_usd is null or monthly_budget_limit_usd > 0
  ),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.ai_ops_settings (singleton)
values (true)
on conflict (singleton) do nothing;

create table if not exists public.ai_budget_warning_thresholds (
  threshold numeric(5, 4) primary key check (threshold > 0 and threshold < 1),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_model_policies (
  id uuid primary key default gen_random_uuid(),
  product_key text not null check (product_key in ('basic', 'precision')),
  policy_version text not null check (
    char_length(policy_version) between 1 and 80
    and policy_version ~ '^[A-Za-z0-9._-]+$'
  ),
  provider_key text not null check (
    char_length(provider_key) between 1 and 80
    and provider_key ~ '^[a-z0-9._-]+$'
  ),
  model_identifier text check (
    model_identifier is null or char_length(model_identifier) between 1 and 255
  ),
  enabled boolean not null default false,
  base_ticket_cost integer not null check (base_ticket_cost > 0),
  image_ticket_surcharge integer check (
    image_ticket_surcharge is null or image_ticket_surcharge >= 0
  ),
  pdf_base_ticket_surcharge integer check (
    pdf_base_ticket_surcharge is null or pdf_base_ticket_surcharge >= 0
  ),
  pdf_page_ticket_surcharge integer check (
    pdf_page_ticket_surcharge is null or pdf_page_ticket_surcharge >= 0
  ),
  max_input_tokens integer check (max_input_tokens is null or max_input_tokens > 0),
  max_output_tokens integer check (max_output_tokens is null or max_output_tokens > 0),
  max_reasoning_tokens integer check (
    max_reasoning_tokens is null or max_reasoning_tokens >= 0
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  retired_at timestamptz,
  unique (product_key, policy_version),
  constraint ai_model_policy_active_configuration_check check (
    not enabled
    or (
      retired_at is null
      and model_identifier is not null
      and max_input_tokens is not null
      and max_output_tokens is not null
    )
  )
);

create unique index if not exists ai_model_policies_one_active_product_idx
  on public.ai_model_policies (product_key)
  where enabled and retired_at is null;

-- Product ticket costs are explicit decisions. The Luna/high runtime contract
-- is prefilled, but remains disabled until an operator enables it.
insert into public.ai_model_policies (
  product_key,
  policy_version,
  provider_key,
  model_identifier,
  enabled,
  base_ticket_cost,
  max_input_tokens,
  max_output_tokens
)
values
  ('basic', 'luna-high-v1', 'openai', 'gpt-5.6-luna', false, 1, 8000, 2048),
  ('precision', 'luna-high-v1', 'openai', 'gpt-5.6-luna', false, 3, 8000, 2048)
on conflict (product_key, policy_version) do nothing;

create table if not exists public.ai_tier_limits (
  tier_key text primary key check (tier_key in ('free', 'pro')),
  concurrent_job_limit integer not null check (concurrent_job_limit > 0),
  queued_job_limit integer check (queued_job_limit is null or queued_job_limit > 0),
  rate_window_seconds integer check (
    rate_window_seconds is null or rate_window_seconds > 0
  ),
  rate_job_limit integer check (rate_job_limit is null or rate_job_limit > 0),
  monthly_cost_limit_usd numeric(14, 6) check (
    monthly_cost_limit_usd is null or monthly_cost_limit_usd > 0
  ),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint ai_tier_rate_window_complete_check check (
    (rate_window_seconds is null and rate_job_limit is null)
    or (rate_window_seconds is not null and rate_job_limit is not null)
  )
);

insert into public.ai_tier_limits (tier_key, concurrent_job_limit)
values ('free', 1), ('pro', 3)
on conflict (tier_key) do nothing;

create table if not exists public.ai_user_limit_overrides (
  user_id uuid primary key references auth.users(id) on delete cascade,
  concurrent_job_limit integer check (
    concurrent_job_limit is null or concurrent_job_limit > 0
  ),
  queued_job_limit integer check (queued_job_limit is null or queued_job_limit > 0),
  rate_window_seconds integer check (
    rate_window_seconds is null or rate_window_seconds > 0
  ),
  rate_job_limit integer check (rate_job_limit is null or rate_job_limit > 0),
  monthly_cost_limit_usd numeric(14, 6) check (
    monthly_cost_limit_usd is null or monthly_cost_limit_usd > 0
  ),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint ai_user_rate_window_complete_check check (
    (rate_window_seconds is null and rate_job_limit is null)
    or (rate_window_seconds is not null and rate_job_limit is not null)
  )
);

create table if not exists public.ai_ops_events (
  id bigint generated by default as identity primary key,
  event_key uuid not null unique,
  event_type text not null check (event_type in (
    'job_enqueued',
    'job_started',
    'provider_call',
    'job_succeeded',
    'job_failed',
    'job_retried',
    'stale_recovered',
    'injection_rejected',
    'ticket_refunded'
  )),
  occurred_at timestamptz not null default now(),
  request_id uuid,
  client_request_id uuid,
  job_id uuid,
  experience_id uuid,
  user_id uuid,
  worker_id text check (worker_id is null or char_length(worker_id) between 1 and 120),
  provider_generation_id text check (
    provider_generation_id is null
    or char_length(provider_generation_id) between 1 and 255
  ),
  tier_key text check (tier_key is null or tier_key in ('free', 'pro')),
  product_key text check (
    product_key is null or product_key in ('basic', 'precision')
  ),
  provider_key text check (
    provider_key is null
    or (
      char_length(provider_key) between 1 and 80
      and provider_key ~ '^[a-z0-9._-]+$'
    )
  ),
  model_policy_version text check (
    model_policy_version is null
    or (
      char_length(model_policy_version) between 1 and 80
      and model_policy_version ~ '^[A-Za-z0-9._-]+$'
    )
  ),
  prompt_version text check (
    prompt_version is null or char_length(prompt_version) between 1 and 80
  ),
  tool_version text check (
    tool_version is null or char_length(tool_version) between 1 and 80
  ),
  attempt_number integer check (attempt_number is null or attempt_number > 0),
  error_code text check (
    error_code is null
    or (
      char_length(error_code) between 1 and 64
      and error_code ~ '^[A-Z0-9_]+$'
    )
  ),
  provider_http_status smallint check (
    provider_http_status is null or provider_http_status between 100 and 599
  ),
  queue_latency_ms bigint check (queue_latency_ms is null or queue_latency_ms >= 0),
  provider_latency_ms bigint check (
    provider_latency_ms is null or provider_latency_ms >= 0
  ),
  total_latency_ms bigint check (total_latency_ms is null or total_latency_ms >= 0),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  reasoning_tokens integer check (reasoning_tokens is null or reasoning_tokens >= 0),
  estimated_cost_usd numeric(14, 6) check (
    estimated_cost_usd is null or estimated_cost_usd >= 0
  ),
  tickets_reserved integer check (tickets_reserved is null or tickets_reserved >= 0),
  tickets_settled integer check (tickets_settled is null or tickets_settled >= 0),
  tickets_refunded integer check (tickets_refunded is null or tickets_refunded >= 0),
  constraint ai_ops_event_identity_check check (
    job_id is not null or request_id is not null
  ),
  constraint ai_ops_provider_call_check check (
    event_type <> 'provider_call'
    or (provider_key is not null and provider_latency_ms is not null)
  )
);

create index if not exists ai_ops_events_occurred_idx
  on public.ai_ops_events (occurred_at desc);
create index if not exists ai_ops_events_job_idx
  on public.ai_ops_events (job_id, occurred_at desc)
  where job_id is not null;
create index if not exists ai_ops_events_user_idx
  on public.ai_ops_events (user_id, occurred_at desc)
  where user_id is not null;
create index if not exists ai_ops_events_type_idx
  on public.ai_ops_events (event_type, occurred_at desc);
create index if not exists ai_ops_events_provider_idx
  on public.ai_ops_events (provider_key, occurred_at desc)
  where provider_key is not null;

create table if not exists public.ai_budget_alerts (
  id bigint generated by default as identity primary key,
  period_start date not null,
  warning_threshold numeric(5, 4) not null
    references public.ai_budget_warning_thresholds(threshold),
  budget_limit_usd numeric(14, 6) not null check (budget_limit_usd > 0),
  observed_cost_usd numeric(14, 6) not null check (observed_cost_usd >= 0),
  status text not null default 'open' check (status in ('open', 'acknowledged')),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid,
  unique (period_start, warning_threshold),
  constraint ai_budget_alert_ack_check check (
    (status = 'open' and acknowledged_at is null and acknowledged_by is null)
    or (
      status = 'acknowledged'
      and acknowledged_at is not null
      and acknowledged_by is not null
    )
  )
);

create index if not exists ai_budget_alerts_status_idx
  on public.ai_budget_alerts (status, created_at desc);

comment on table public.ai_ops_events is
  'Service-only structured metrics. Never store source text, prompts, secrets, free-form errors, IPs, or file metadata.';
comment on column public.ai_ops_events.provider_generation_id is
  'Provider-generated request identifier only; never an API key or credential.';

create or replace function public.require_ai_ops_service_role()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
end;
$$;

create or replace function public.relation_has_columns(
  p_relation regclass,
  p_columns text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_relation is not null
    and not exists (
      select 1
      from unnest(p_columns) as required(column_name)
      where not exists (
        select 1
        from pg_catalog.pg_attribute attribute
        where attribute.attrelid = p_relation
          and attribute.attname = required.column_name
          and attribute.attnum > 0
          and not attribute.attisdropped
      )
    );
$$;

create or replace function public.require_ai_ops_admin(
  p_actor_user_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed boolean := false;
begin
  perform public.require_ai_ops_service_role();

  if p_actor_user_id is null
     or to_regprocedure('internal.has_active_admin_role(uuid,text[])') is null then
    raise exception using errcode = '42501', message = 'OPS_ADMIN_REQUIRED';
  end if;

  execute 'select internal.has_active_admin_role($1, $2)'
  into v_allowed
  using p_actor_user_id, array['ops_auditor']::text[];

  if not coalesce(v_allowed, false) then
    raise exception using errcode = '42501', message = 'OPS_ADMIN_REQUIRED';
  end if;

  return 'ops_auditor';
end;
$$;

create or replace function public.append_ai_ops_admin_audit(
  p_actor_user_id uuid,
  p_action text,
  p_target_type text,
  p_target_id uuid,
  p_request_id uuid,
  p_reason_code text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_role text;
begin
  v_actor_role := public.require_ai_ops_admin(p_actor_user_id);

  if p_request_id is null
     or not public.relation_has_columns(
       to_regclass('public.admin_audit_logs'),
       array[
         'actor_user_id', 'actor_role', 'action', 'target_type',
         'target_id', 'request_id', 'reason', 'outcome'
       ]
     ) then
    raise exception using errcode = '55000', message = 'ADMIN_AUDIT_UNAVAILABLE';
  end if;

  execute $audit$
    insert into public.admin_audit_logs (
      actor_user_id,
      actor_role,
      action,
      target_type,
      target_id,
      request_id,
      reason,
      outcome
    )
    values ($1, $2, $3, $4, $5, $6, $7, 'allowed')
  $audit$
  using
    p_actor_user_id,
    v_actor_role,
    p_action,
    p_target_type,
    p_target_id,
    p_request_id,
    p_reason_code;
end;
$$;

create or replace function public.record_ai_ops_event(
  p_event_key uuid,
  p_event_type text,
  p_request_id uuid,
  p_client_request_id uuid,
  p_job_id uuid,
  p_experience_id uuid,
  p_user_id uuid,
  p_worker_id text,
  p_provider_generation_id text,
  p_tier_key text,
  p_product_key text,
  p_provider_key text,
  p_model_policy_version text,
  p_prompt_version text,
  p_tool_version text,
  p_attempt_number integer,
  p_error_code text,
  p_provider_http_status smallint,
  p_queue_latency_ms bigint,
  p_provider_latency_ms bigint,
  p_total_latency_ms bigint,
  p_input_tokens integer,
  p_output_tokens integer,
  p_reasoning_tokens integer,
  p_estimated_cost_usd numeric,
  p_tickets_reserved integer,
  p_tickets_settled integer,
  p_tickets_refunded integer,
  p_occurred_at timestamptz default now()
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.require_ai_ops_service_role();

  insert into public.ai_ops_events (
    event_key,
    event_type,
    occurred_at,
    request_id,
    client_request_id,
    job_id,
    experience_id,
    user_id,
    worker_id,
    provider_generation_id,
    tier_key,
    product_key,
    provider_key,
    model_policy_version,
    prompt_version,
    tool_version,
    attempt_number,
    error_code,
    provider_http_status,
    queue_latency_ms,
    provider_latency_ms,
    total_latency_ms,
    input_tokens,
    output_tokens,
    reasoning_tokens,
    estimated_cost_usd,
    tickets_reserved,
    tickets_settled,
    tickets_refunded
  )
  values (
    p_event_key,
    p_event_type,
    coalesce(p_occurred_at, now()),
    p_request_id,
    p_client_request_id,
    p_job_id,
    p_experience_id,
    p_user_id,
    nullif(btrim(p_worker_id), ''),
    nullif(btrim(p_provider_generation_id), ''),
    lower(nullif(btrim(p_tier_key), '')),
    lower(nullif(btrim(p_product_key), '')),
    lower(nullif(btrim(p_provider_key), '')),
    nullif(btrim(p_model_policy_version), ''),
    nullif(btrim(p_prompt_version), ''),
    nullif(btrim(p_tool_version), ''),
    p_attempt_number,
    upper(nullif(btrim(p_error_code), '')),
    p_provider_http_status,
    p_queue_latency_ms,
    p_provider_latency_ms,
    p_total_latency_ms,
    p_input_tokens,
    p_output_tokens,
    p_reasoning_tokens,
    p_estimated_cost_usd,
    p_tickets_reserved,
    p_tickets_settled,
    p_tickets_refunded
  )
  on conflict (event_key) do nothing
  returning id into v_id;

  if v_id is null then
    select event.id into v_id
    from public.ai_ops_events event
    where event.event_key = p_event_key;
  end if;

  return v_id;
end;
$$;

create or replace function public.set_ai_ops_settings(
  p_accepting_new_jobs boolean,
  p_monthly_budget_limit_usd numeric,
  p_reason_code text,
  p_actor_user_id uuid,
  p_request_id uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason_code text := upper(btrim(coalesce(p_reason_code, '')));
  v_after public.ai_ops_settings%rowtype;
  v_runtime_after jsonb;
begin
  perform public.require_ai_ops_service_role();
  perform public.require_ai_ops_admin(p_actor_user_id);

  if p_accepting_new_jobs is null
     or p_request_id is null
     or char_length(v_reason_code) not between 8 and 64
     or v_reason_code !~ '^[A-Z0-9_]+$'
     or (p_monthly_budget_limit_usd is not null and p_monthly_budget_limit_usd <= 0) then
    raise exception using errcode = '22023', message = 'INVALID_OPS_SETTINGS';
  end if;

  perform 1
  from public.ai_ops_settings
  where singleton
  for update;

  update public.ai_ops_settings
  set monthly_budget_limit_usd = p_monthly_budget_limit_usd,
      updated_at = now(),
      updated_by = p_actor_user_id
  where singleton
  returning * into v_after;

  if public.relation_has_columns(
    to_regclass('public.ai_runtime_config'),
    array['singleton', 'accepting_new_jobs', 'reason', 'updated_at']
  ) then
    execute $query$
      update public.ai_runtime_config
      set accepting_new_jobs = $1,
          reason = case when $1 then null else $2 end,
          updated_at = now()
      where singleton
      returning to_jsonb(ai_runtime_config)
    $query$
    into v_runtime_after
    using p_accepting_new_jobs, v_reason_code;
  else
    raise exception using
      errcode = '55000',
      message = 'AI_RUNTIME_CONFIG_UNAVAILABLE';
  end if;

  perform public.append_ai_ops_admin_audit(
    p_actor_user_id,
    'set_ai_ops_settings',
    'ai_ops_settings',
    null,
    p_request_id,
    v_reason_code
  );

  return jsonb_build_object(
    'ops_settings', to_jsonb(v_after),
    'runtime', v_runtime_after
  );
end;
$$;

create or replace function public.configure_ai_model_policy(
  p_product_key text,
  p_policy_version text,
  p_provider_key text,
  p_model_identifier text,
  p_enabled boolean,
  p_base_ticket_cost integer,
  p_image_ticket_surcharge integer,
  p_pdf_base_ticket_surcharge integer,
  p_pdf_page_ticket_surcharge integer,
  p_max_input_tokens integer,
  p_max_output_tokens integer,
  p_max_reasoning_tokens integer,
  p_reason_code text,
  p_actor_user_id uuid,
  p_request_id uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_key text := lower(btrim(coalesce(p_product_key, '')));
  v_policy_version text := btrim(coalesce(p_policy_version, ''));
  v_provider_key text := lower(btrim(coalesce(p_provider_key, '')));
  v_model_identifier text := nullif(btrim(coalesce(p_model_identifier, '')), '');
  v_reason_code text := upper(btrim(coalesce(p_reason_code, '')));
  v_after public.ai_model_policies%rowtype;
begin
  perform public.require_ai_ops_service_role();
  perform public.require_ai_ops_admin(p_actor_user_id);

  if v_product_key not in ('basic', 'precision')
     or char_length(v_policy_version) not between 1 and 80
     or v_policy_version !~ '^[A-Za-z0-9._-]+$'
     or char_length(v_provider_key) not between 1 and 80
     or v_provider_key !~ '^[a-z0-9._-]+$'
     or p_enabled is null
     or p_base_ticket_cost is null
     or p_base_ticket_cost <= 0
     or p_request_id is null
     or char_length(v_reason_code) not between 8 and 64
     or v_reason_code !~ '^[A-Z0-9_]+$' then
    raise exception using errcode = '22023', message = 'INVALID_MODEL_POLICY';
  end if;

  perform 1
  from public.ai_model_policies policy
  where policy.product_key = v_product_key
    and policy.policy_version = v_policy_version
  for update;

  if p_enabled then
    update public.ai_model_policies
    set enabled = false,
        retired_at = coalesce(retired_at, now()),
        updated_at = now()
    where product_key = v_product_key
      and enabled
      and retired_at is null
      and policy_version <> v_policy_version;
  end if;

  insert into public.ai_model_policies (
    product_key,
    policy_version,
    provider_key,
    model_identifier,
    enabled,
    base_ticket_cost,
    image_ticket_surcharge,
    pdf_base_ticket_surcharge,
    pdf_page_ticket_surcharge,
    max_input_tokens,
    max_output_tokens,
    max_reasoning_tokens,
    retired_at,
    updated_at
  )
  values (
    v_product_key,
    v_policy_version,
    v_provider_key,
    v_model_identifier,
    p_enabled,
    p_base_ticket_cost,
    p_image_ticket_surcharge,
    p_pdf_base_ticket_surcharge,
    p_pdf_page_ticket_surcharge,
    p_max_input_tokens,
    p_max_output_tokens,
    p_max_reasoning_tokens,
    case when p_enabled then null else now() end,
    now()
  )
  on conflict (product_key, policy_version) do update set
    provider_key = excluded.provider_key,
    model_identifier = excluded.model_identifier,
    enabled = excluded.enabled,
    base_ticket_cost = excluded.base_ticket_cost,
    image_ticket_surcharge = excluded.image_ticket_surcharge,
    pdf_base_ticket_surcharge = excluded.pdf_base_ticket_surcharge,
    pdf_page_ticket_surcharge = excluded.pdf_page_ticket_surcharge,
    max_input_tokens = excluded.max_input_tokens,
    max_output_tokens = excluded.max_output_tokens,
    max_reasoning_tokens = excluded.max_reasoning_tokens,
    retired_at = excluded.retired_at,
    updated_at = excluded.updated_at
  returning * into v_after;

  perform public.append_ai_ops_admin_audit(
    p_actor_user_id,
    'configure_ai_model_policy',
    'ai_model_policy',
    v_after.id,
    p_request_id,
    v_reason_code
  );

  return to_jsonb(v_after);
end;
$$;

create or replace function public.set_ai_tier_limit(
  p_tier_key text,
  p_concurrent_job_limit integer,
  p_queued_job_limit integer,
  p_rate_window_seconds integer,
  p_rate_job_limit integer,
  p_monthly_cost_limit_usd numeric,
  p_reason_code text,
  p_actor_user_id uuid,
  p_request_id uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier_key text := lower(btrim(coalesce(p_tier_key, '')));
  v_reason_code text := upper(btrim(coalesce(p_reason_code, '')));
  v_after public.ai_tier_limits%rowtype;
begin
  perform public.require_ai_ops_service_role();
  perform public.require_ai_ops_admin(p_actor_user_id);

  if v_tier_key not in ('free', 'pro')
     or p_concurrent_job_limit is null
     or p_concurrent_job_limit <= 0
     or p_request_id is null
     or char_length(v_reason_code) not between 8 and 64
     or v_reason_code !~ '^[A-Z0-9_]+$' then
    raise exception using errcode = '22023', message = 'INVALID_TIER_LIMIT';
  end if;

  perform 1
  from public.ai_tier_limits limits
  where limits.tier_key = v_tier_key
  for update;

  insert into public.ai_tier_limits (
    tier_key,
    concurrent_job_limit,
    queued_job_limit,
    rate_window_seconds,
    rate_job_limit,
    monthly_cost_limit_usd,
    updated_at,
    updated_by
  )
  values (
    v_tier_key,
    p_concurrent_job_limit,
    p_queued_job_limit,
    p_rate_window_seconds,
    p_rate_job_limit,
    p_monthly_cost_limit_usd,
    now(),
    p_actor_user_id
  )
  on conflict (tier_key) do update set
    concurrent_job_limit = excluded.concurrent_job_limit,
    queued_job_limit = excluded.queued_job_limit,
    rate_window_seconds = excluded.rate_window_seconds,
    rate_job_limit = excluded.rate_job_limit,
    monthly_cost_limit_usd = excluded.monthly_cost_limit_usd,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by
  returning * into v_after;

  perform public.append_ai_ops_admin_audit(
    p_actor_user_id,
    'set_ai_tier_limit',
    'ai_tier_limit',
    null,
    p_request_id,
    v_reason_code
  );

  return to_jsonb(v_after);
end;
$$;

create or replace function public.set_ai_user_limit_override(
  p_user_id uuid,
  p_concurrent_job_limit integer,
  p_queued_job_limit integer,
  p_rate_window_seconds integer,
  p_rate_job_limit integer,
  p_monthly_cost_limit_usd numeric,
  p_reason_code text,
  p_actor_user_id uuid,
  p_request_id uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason_code text := upper(btrim(coalesce(p_reason_code, '')));
  v_after public.ai_user_limit_overrides%rowtype;
begin
  perform public.require_ai_ops_service_role();
  perform public.require_ai_ops_admin(p_actor_user_id);

  if p_user_id is null
     or p_request_id is null
     or char_length(v_reason_code) not between 8 and 64
     or v_reason_code !~ '^[A-Z0-9_]+$' then
    raise exception using errcode = '22023', message = 'INVALID_USER_LIMIT';
  end if;

  perform 1
  from public.ai_user_limit_overrides limits
  where limits.user_id = p_user_id
  for update;

  insert into public.ai_user_limit_overrides (
    user_id,
    concurrent_job_limit,
    queued_job_limit,
    rate_window_seconds,
    rate_job_limit,
    monthly_cost_limit_usd,
    updated_at,
    updated_by
  )
  values (
    p_user_id,
    p_concurrent_job_limit,
    p_queued_job_limit,
    p_rate_window_seconds,
    p_rate_job_limit,
    p_monthly_cost_limit_usd,
    now(),
    p_actor_user_id
  )
  on conflict (user_id) do update set
    concurrent_job_limit = excluded.concurrent_job_limit,
    queued_job_limit = excluded.queued_job_limit,
    rate_window_seconds = excluded.rate_window_seconds,
    rate_job_limit = excluded.rate_job_limit,
    monthly_cost_limit_usd = excluded.monthly_cost_limit_usd,
    updated_at = excluded.updated_at,
    updated_by = excluded.updated_by
  returning * into v_after;

  perform public.append_ai_ops_admin_audit(
    p_actor_user_id,
    'set_ai_user_limit',
    'ai_user_limit',
    p_user_id,
    p_request_id,
    v_reason_code
  );

  return to_jsonb(v_after);
end;
$$;

create or replace function public.check_ai_admission(
  p_user_id uuid,
  p_product_key text,
  p_as_of timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier_key text := 'free';
  v_product_key text := lower(btrim(coalesce(p_product_key, '')));
  v_settings public.ai_ops_settings%rowtype;
  v_tier public.ai_tier_limits%rowtype;
  v_user public.ai_user_limit_overrides%rowtype;
  v_policy public.ai_model_policies%rowtype;
  v_concurrent_limit integer;
  v_queue_limit integer;
  v_rate_window_seconds integer;
  v_rate_limit integer;
  v_user_cost_limit numeric;
  v_active_jobs integer := 0;
  v_queued_jobs integer := 0;
  v_rate_jobs integer := 0;
  v_project_cost numeric := 0;
  v_user_cost numeric := 0;
  v_accepted boolean := true;
  v_start_immediately boolean := true;
  v_reason_code text := 'ACCEPTED';
  v_runtime_accepting boolean := false;
begin
  perform public.require_ai_ops_service_role();

  if p_user_id is null or v_product_key not in ('basic', 'precision') then
    raise exception using errcode = '22023', message = 'INVALID_ADMISSION_REQUEST';
  end if;

  if public.relation_has_columns(
    to_regclass('public.user_ai_entitlements'),
    array['user_id', 'plan_tier', 'plan_expires_at']
  ) then
    execute $query$
      select case
        when plan_tier = 'pro'
          and (plan_expires_at is null or plan_expires_at > $2)
          then 'pro'
        else 'free'
      end
      from public.user_ai_entitlements
      where user_id = $1
    $query$
    into v_tier_key
    using p_user_id, p_as_of;

    v_tier_key := coalesce(v_tier_key, 'free');
  end if;

  if public.relation_has_columns(
    to_regclass('public.ai_runtime_config'),
    array['singleton', 'accepting_new_jobs']
  ) then
    execute $query$
      select accepting_new_jobs
      from public.ai_runtime_config
      where singleton
    $query$
    into v_runtime_accepting;
  end if;

  select * into v_settings
  from public.ai_ops_settings
  where singleton;

  select * into v_tier
  from public.ai_tier_limits
  where tier_key = v_tier_key;

  select * into v_user
  from public.ai_user_limit_overrides
  where user_id = p_user_id;

  select * into v_policy
  from public.ai_model_policies
  where product_key = v_product_key
    and enabled
    and retired_at is null;

  v_concurrent_limit := coalesce(v_user.concurrent_job_limit, v_tier.concurrent_job_limit);
  v_queue_limit := coalesce(v_user.queued_job_limit, v_tier.queued_job_limit);
  v_rate_window_seconds := coalesce(v_user.rate_window_seconds, v_tier.rate_window_seconds);
  v_rate_limit := coalesce(v_user.rate_job_limit, v_tier.rate_job_limit);
  v_user_cost_limit := coalesce(
    v_user.monthly_cost_limit_usd,
    v_tier.monthly_cost_limit_usd
  );

  select
    coalesce(sum(event.estimated_cost_usd), 0),
    coalesce(sum(event.estimated_cost_usd) filter (
      where event.user_id = p_user_id
    ), 0)
  into v_project_cost, v_user_cost
  from public.ai_ops_events event
  where event.event_type = 'provider_call'
    and event.occurred_at >= date_trunc('month', p_as_of)
    and event.occurred_at < date_trunc('month', p_as_of) + interval '1 month';

  if public.relation_has_columns(
    to_regclass('public.analysis_jobs'),
    array['user_id', 'status', 'created_at']
  ) then
    execute $query$
      select
        count(*) filter (where status in ('processing', 'leased'))::integer,
        count(*) filter (where status = 'queued')::integer
      from public.analysis_jobs
      where user_id = $1
    $query$
    into v_active_jobs, v_queued_jobs
    using p_user_id;

    if v_rate_window_seconds is not null then
      execute $query$
        select count(*)::integer
        from public.analysis_jobs
        where user_id = $1
          and created_at >= $2 - make_interval(secs => $3)
          and created_at <= $2
      $query$
      into v_rate_jobs
      using p_user_id, p_as_of, v_rate_window_seconds;
    end if;
  else
    with latest_job_event as (
      select distinct on (event.job_id)
        event.job_id,
        event.event_type
      from public.ai_ops_events event
      where event.user_id = p_user_id
        and event.job_id is not null
      order by event.job_id, event.occurred_at desc, event.id desc
    )
    select
      count(*) filter (where event_type in ('job_started', 'job_retried'))::integer,
      count(*) filter (where event_type = 'job_enqueued')::integer
    into v_active_jobs, v_queued_jobs
    from latest_job_event;

    if v_rate_window_seconds is not null then
      select count(*)::integer into v_rate_jobs
      from public.ai_ops_events event
      where event.user_id = p_user_id
        and event.event_type = 'job_enqueued'
        and event.occurred_at >= p_as_of - make_interval(secs => v_rate_window_seconds)
        and event.occurred_at <= p_as_of;
    end if;
  end if;

  if not coalesce(v_runtime_accepting, false) then
    v_accepted := false;
    v_start_immediately := false;
    v_reason_code := 'AI_KILL_SWITCH_ACTIVE';
  elsif v_settings.monthly_budget_limit_usd is not null
        and v_project_cost >= v_settings.monthly_budget_limit_usd then
    v_accepted := false;
    v_start_immediately := false;
    v_reason_code := 'PROJECT_BUDGET_EXCEEDED';
  elsif v_policy.id is null then
    v_accepted := false;
    v_start_immediately := false;
    v_reason_code := 'MODEL_POLICY_UNAVAILABLE';
  elsif v_user_cost_limit is not null and v_user_cost >= v_user_cost_limit then
    v_accepted := false;
    v_start_immediately := false;
    v_reason_code := 'USER_COST_LIMIT_EXCEEDED';
  elsif v_rate_limit is not null and v_rate_jobs >= v_rate_limit then
    v_accepted := false;
    v_start_immediately := false;
    v_reason_code := 'RATE_LIMIT_EXCEEDED';
  elsif v_active_jobs >= v_concurrent_limit then
    if v_queue_limit is not null and v_queued_jobs >= v_queue_limit then
      v_accepted := false;
      v_start_immediately := false;
      v_reason_code := 'QUEUE_LIMIT_EXCEEDED';
    else
      v_start_immediately := false;
      v_reason_code := 'QUEUED';
    end if;
  end if;

  return jsonb_build_object(
    'accepted', v_accepted,
    'start_immediately', v_start_immediately,
    'reason_code', v_reason_code,
    'tier_key', v_tier_key,
    'product_key', v_product_key,
    'concurrent_jobs', v_active_jobs,
    'concurrent_job_limit', v_concurrent_limit,
    'queued_jobs', v_queued_jobs,
    'queued_job_limit', v_queue_limit,
    'rate_jobs', v_rate_jobs,
    'rate_window_seconds', v_rate_window_seconds,
    'rate_job_limit', v_rate_limit,
    'project_month_cost_usd', v_project_cost,
    'project_month_budget_usd', v_settings.monthly_budget_limit_usd,
    'user_month_cost_usd', v_user_cost,
    'user_month_cost_limit_usd', v_user_cost_limit,
    'model_policy', case
      when v_policy.id is null then null
      else jsonb_build_object(
        'policy_id', v_policy.id,
        'policy_version', v_policy.policy_version,
        'base_ticket_cost', v_policy.base_ticket_cost,
        'image_ticket_surcharge', v_policy.image_ticket_surcharge,
        'pdf_base_ticket_surcharge', v_policy.pdf_base_ticket_surcharge,
        'pdf_page_ticket_surcharge', v_policy.pdf_page_ticket_surcharge,
        'max_input_tokens', v_policy.max_input_tokens,
        'max_output_tokens', v_policy.max_output_tokens,
        'max_reasoning_tokens', v_policy.max_reasoning_tokens
      )
    end
  );
end;
$$;

create or replace function public.refresh_ai_budget_alerts(
  p_as_of timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period_start date := date_trunc('month', p_as_of)::date;
  v_budget_limit numeric;
  v_observed_cost numeric := 0;
  v_inserted integer := 0;
begin
  perform public.require_ai_ops_service_role();

  select monthly_budget_limit_usd into v_budget_limit
  from public.ai_ops_settings
  where singleton;

  if v_budget_limit is null then
    return 0;
  end if;

  select coalesce(sum(event.estimated_cost_usd), 0)
  into v_observed_cost
  from public.ai_ops_events event
  where event.event_type = 'provider_call'
    and event.occurred_at >= v_period_start
    and event.occurred_at < v_period_start + interval '1 month';

  insert into public.ai_budget_alerts (
    period_start,
    warning_threshold,
    budget_limit_usd,
    observed_cost_usd
  )
  select
    v_period_start,
    threshold.threshold,
    v_budget_limit,
    v_observed_cost
  from public.ai_budget_warning_thresholds threshold
  where threshold.enabled
    and v_observed_cost >= v_budget_limit * threshold.threshold
  on conflict (period_start, warning_threshold) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

create or replace function public.acknowledge_ai_budget_alert(
  p_alert_id bigint,
  p_reason_code text,
  p_actor_user_id uuid,
  p_request_id uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason_code text := upper(btrim(coalesce(p_reason_code, '')));
  v_after public.ai_budget_alerts%rowtype;
begin
  perform public.require_ai_ops_service_role();
  perform public.require_ai_ops_admin(p_actor_user_id);

  if p_actor_user_id is null
     or p_request_id is null
     or char_length(v_reason_code) not between 8 and 64
     or v_reason_code !~ '^[A-Z0-9_]+$' then
    raise exception using errcode = '22023', message = 'INVALID_ALERT_ACKNOWLEDGEMENT';
  end if;

  perform 1
  from public.ai_budget_alerts
  where id = p_alert_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'BUDGET_ALERT_NOT_FOUND';
  end if;

  update public.ai_budget_alerts
  set status = 'acknowledged',
      acknowledged_at = coalesce(acknowledged_at, now()),
      acknowledged_by = coalesce(acknowledged_by, p_actor_user_id)
  where id = p_alert_id
  returning * into v_after;

  perform public.append_ai_ops_admin_audit(
    p_actor_user_id,
    'acknowledge_ai_budget_alert',
    'ai_budget_alert',
    null,
    p_request_id,
    v_reason_code
  );

  return to_jsonb(v_after);
end;
$$;

drop view if exists public.ai_ops_daily_summary;
create view public.ai_ops_daily_summary
with (security_invoker = true)
as
select
  date_trunc('day', event.occurred_at)::date as metric_date,
  event.tier_key,
  event.product_key,
  event.provider_key,
  event.model_policy_version,
  count(distinct event.job_id) filter (where event.job_id is not null) as job_count,
  count(*) filter (where event.event_type = 'provider_call') as provider_call_count,
  count(*) filter (where event.event_type = 'job_succeeded') as succeeded_count,
  count(*) filter (where event.event_type = 'job_failed') as failed_count,
  count(*) filter (where event.event_type = 'job_retried') as retry_count,
  count(*) filter (where event.event_type = 'stale_recovered') as stale_recovered_count,
  count(*) filter (where event.event_type = 'injection_rejected') as injection_rejected_count,
  count(*) filter (where event.event_type = 'ticket_refunded') as ticket_refund_count,
  percentile_cont(0.5) within group (order by event.queue_latency_ms)
    filter (where event.queue_latency_ms is not null) as queue_latency_p50_ms,
  percentile_cont(0.95) within group (order by event.queue_latency_ms)
    filter (where event.queue_latency_ms is not null) as queue_latency_p95_ms,
  percentile_cont(0.5) within group (order by event.provider_latency_ms)
    filter (where event.provider_latency_ms is not null) as provider_latency_p50_ms,
  percentile_cont(0.95) within group (order by event.provider_latency_ms)
    filter (where event.provider_latency_ms is not null) as provider_latency_p95_ms,
  percentile_cont(0.5) within group (order by event.total_latency_ms)
    filter (where event.total_latency_ms is not null) as total_latency_p50_ms,
  percentile_cont(0.95) within group (order by event.total_latency_ms)
    filter (where event.total_latency_ms is not null) as total_latency_p95_ms,
  coalesce(sum(event.input_tokens), 0) as input_tokens,
  coalesce(sum(event.output_tokens), 0) as output_tokens,
  coalesce(sum(event.reasoning_tokens), 0) as reasoning_tokens,
  coalesce(sum(event.tickets_reserved), 0) as tickets_reserved,
  coalesce(sum(event.tickets_settled), 0) as tickets_settled,
  coalesce(sum(event.tickets_refunded), 0) as tickets_refunded,
  coalesce(sum(event.estimated_cost_usd), 0) as estimated_cost_usd
from public.ai_ops_events event
group by
  date_trunc('day', event.occurred_at)::date,
  event.tier_key,
  event.product_key,
  event.provider_key,
  event.model_policy_version;

drop view if exists public.ai_ops_daily_error_summary;
create view public.ai_ops_daily_error_summary
with (security_invoker = true)
as
select
  date_trunc('day', event.occurred_at)::date as metric_date,
  event.provider_key,
  event.product_key,
  event.error_code,
  count(*) as error_count
from public.ai_ops_events event
where event.error_code is not null
group by
  date_trunc('day', event.occurred_at)::date,
  event.provider_key,
  event.product_key,
  event.error_code;

drop view if exists public.ai_ops_current_budget_status;
do $$
begin
  if public.relation_has_columns(
    to_regclass('public.ai_runtime_config'),
    array['singleton', 'accepting_new_jobs', 'reason']
  ) then
    execute $view$
      create view public.ai_ops_current_budget_status
      with (security_invoker = true)
      as
      select
        date_trunc('month', now())::date as period_start,
        runtime.accepting_new_jobs,
        runtime.reason as kill_switch_reason,
        settings.monthly_budget_limit_usd,
        cost.estimated_cost_usd,
        case
          when settings.monthly_budget_limit_usd is null then null
          else cost.estimated_cost_usd / settings.monthly_budget_limit_usd
        end as budget_ratio,
        settings.monthly_budget_limit_usd is not null
          and cost.estimated_cost_usd >= settings.monthly_budget_limit_usd
          as budget_exceeded
      from public.ai_ops_settings settings
      cross join public.ai_runtime_config runtime
      cross join lateral (
        select coalesce(sum(event.estimated_cost_usd), 0) as estimated_cost_usd
        from public.ai_ops_events event
        where event.event_type = 'provider_call'
          and event.occurred_at >= date_trunc('month', now())
          and event.occurred_at < date_trunc('month', now()) + interval '1 month'
      ) cost
      where settings.singleton and runtime.singleton
    $view$;
  else
    execute $view$
      create view public.ai_ops_current_budget_status
      with (security_invoker = true)
      as
      select
        date_trunc('month', now())::date as period_start,
        false as accepting_new_jobs,
        'AI_RUNTIME_CONFIG_UNAVAILABLE'::text as kill_switch_reason,
        settings.monthly_budget_limit_usd,
        cost.estimated_cost_usd,
        case
          when settings.monthly_budget_limit_usd is null then null
          else cost.estimated_cost_usd / settings.monthly_budget_limit_usd
        end as budget_ratio,
        settings.monthly_budget_limit_usd is not null
          and cost.estimated_cost_usd >= settings.monthly_budget_limit_usd
          as budget_exceeded
      from public.ai_ops_settings settings
      cross join lateral (
        select coalesce(sum(event.estimated_cost_usd), 0) as estimated_cost_usd
        from public.ai_ops_events event
        where event.event_type = 'provider_call'
          and event.occurred_at >= date_trunc('month', now())
          and event.occurred_at < date_trunc('month', now()) + interval '1 month'
      ) cost
      where settings.singleton
    $view$;
  end if;
end;
$$;

-- 003 may be created concurrently while this file is authored. The overlay
-- only adds an index when the expected durable-job columns are really present.
do $$
begin
  if public.relation_has_columns(
    to_regclass('public.analysis_jobs'),
    array['user_id', 'status', 'created_at']
  ) then
    execute $ddl$
      create index if not exists analysis_jobs_ops_user_status_created_idx
      on public.analysis_jobs (user_id, status, created_at desc)
    $ddl$;
  end if;
end;
$$;

alter table public.ai_ops_settings enable row level security;
alter table public.ai_budget_warning_thresholds enable row level security;
alter table public.ai_model_policies enable row level security;
alter table public.ai_tier_limits enable row level security;
alter table public.ai_user_limit_overrides enable row level security;
alter table public.ai_ops_events enable row level security;
alter table public.ai_budget_alerts enable row level security;

revoke all on public.ai_ops_settings from public, anon, authenticated, service_role;
revoke all on public.ai_budget_warning_thresholds from public, anon, authenticated, service_role;
revoke all on public.ai_model_policies from public, anon, authenticated, service_role;
revoke all on public.ai_tier_limits from public, anon, authenticated, service_role;
revoke all on public.ai_user_limit_overrides from public, anon, authenticated, service_role;
revoke all on public.ai_ops_events from public, anon, authenticated, service_role;
revoke all on public.ai_budget_alerts from public, anon, authenticated, service_role;
revoke all on public.ai_ops_daily_summary from public, anon, authenticated, service_role;
revoke all on public.ai_ops_daily_error_summary from public, anon, authenticated, service_role;
revoke all on public.ai_ops_current_budget_status from public, anon, authenticated, service_role;

grant select on public.ai_ops_settings to service_role;
grant select on public.ai_budget_warning_thresholds to service_role;
grant select on public.ai_model_policies to service_role;
grant select on public.ai_tier_limits to service_role;
grant select on public.ai_user_limit_overrides to service_role;
grant select on public.ai_ops_events to service_role;
grant select on public.ai_budget_alerts to service_role;
grant select on public.ai_ops_daily_summary to service_role;
grant select on public.ai_ops_daily_error_summary to service_role;
grant select on public.ai_ops_current_budget_status to service_role;

-- 003's enqueue/lease functions are SECURITY DEFINER and keep working through
-- the table owner. Service callers change the shared kill switch through the
-- audited setter above instead of bypassing it with direct DML.
do $$
begin
  if to_regclass('public.ai_runtime_config') is not null then
    execute 'revoke insert, update, delete on public.ai_runtime_config from service_role';
    execute 'grant select on public.ai_runtime_config to service_role';
  end if;
end;
$$;

revoke all on function public.require_ai_ops_service_role()
  from public, anon, authenticated, service_role;
revoke all on function public.relation_has_columns(regclass, text[])
  from public, anon, authenticated, service_role;
revoke all on function public.require_ai_ops_admin(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.append_ai_ops_admin_audit(
  uuid, text, text, uuid, uuid, text
) from public, anon, authenticated, service_role;
revoke all on function public.record_ai_ops_event(
  uuid, text, uuid, uuid, uuid, uuid, uuid, text, text, text, text,
  text, text, text, text, integer, text, smallint, bigint, bigint,
  bigint, integer, integer, integer, numeric, integer, integer,
  integer, timestamptz
) from public, anon, authenticated, service_role;
revoke all on function public.set_ai_ops_settings(boolean, numeric, text, uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.configure_ai_model_policy(
  text, text, text, text, boolean, integer, integer, integer, integer,
  integer, integer, integer, text, uuid, uuid
) from public, anon, authenticated, service_role;
revoke all on function public.set_ai_tier_limit(
  text, integer, integer, integer, integer, numeric, text, uuid, uuid
) from public, anon, authenticated, service_role;
revoke all on function public.set_ai_user_limit_override(
  uuid, integer, integer, integer, integer, numeric, text, uuid, uuid
) from public, anon, authenticated, service_role;
revoke all on function public.check_ai_admission(uuid, text, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.refresh_ai_budget_alerts(timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.acknowledge_ai_budget_alert(bigint, text, uuid, uuid)
  from public, anon, authenticated, service_role;

grant execute on function public.record_ai_ops_event(
  uuid, text, uuid, uuid, uuid, uuid, uuid, text, text, text, text,
  text, text, text, text, integer, text, smallint, bigint, bigint,
  bigint, integer, integer, integer, numeric, integer, integer,
  integer, timestamptz
) to service_role;
grant execute on function public.set_ai_ops_settings(boolean, numeric, text, uuid, uuid)
  to service_role;
grant execute on function public.configure_ai_model_policy(
  text, text, text, text, boolean, integer, integer, integer, integer,
  integer, integer, integer, text, uuid, uuid
) to service_role;
grant execute on function public.set_ai_tier_limit(
  text, integer, integer, integer, integer, numeric, text, uuid, uuid
) to service_role;
grant execute on function public.set_ai_user_limit_override(
  uuid, integer, integer, integer, integer, numeric, text, uuid, uuid
) to service_role;
grant execute on function public.check_ai_admission(uuid, text, timestamptz)
  to service_role;
grant execute on function public.refresh_ai_budget_alerts(timestamptz)
  to service_role;
grant execute on function public.acknowledge_ai_budget_alert(bigint, text, uuid, uuid)
  to service_role;

commit;
