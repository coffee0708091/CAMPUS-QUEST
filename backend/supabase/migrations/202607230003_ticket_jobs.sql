begin;

-- Durable AI jobs and ticket accounting. The legacy processing counter remains
-- operational telemetry only; it is no longer a user quota.
alter table public.experiences
  drop constraint if exists experiences_processing_attempts_check;
alter table public.experiences
  add constraint experiences_processing_attempts_check
  check (processing_attempts >= 0);

create table if not exists public.ai_runtime_config (
  singleton boolean primary key default true check (singleton),
  accepting_new_jobs boolean not null default true,
  leasing_enabled boolean not null default true,
  lease_seconds integer not null default 120 check (lease_seconds between 30 and 900),
  reason text check (reason is null or char_length(reason) <= 300),
  updated_at timestamptz not null default now()
);

insert into public.ai_runtime_config (singleton)
values (true)
on conflict (singleton) do nothing;

create table if not exists public.user_ai_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'pro')),
  plan_expires_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.user_ai_entitlements (user_id)
select id from auth.users
on conflict (user_id) do nothing;

create table if not exists public.school_email_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  school_email text not null check (
    char_length(school_email) between 3 and 320
    and school_email = lower(school_email)
  ),
  verification_key text not null unique check (char_length(verification_key) between 1 and 200),
  verified_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.ticket_lots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in (
    'school_signup', 'weekly', 'attendance', 'purchase',
    'subscription', 'refund_adjustment', 'admin_adjustment'
  )),
  source_key text not null check (char_length(source_key) between 1 and 200),
  granted_tickets integer not null check (granted_tickets > 0),
  available_tickets integer not null check (available_tickets >= 0),
  reserved_tickets integer not null default 0 check (reserved_tickets >= 0),
  consumed_tickets integer not null default 0 check (consumed_tickets >= 0),
  expired_tickets integer not null default 0 check (expired_tickets >= 0),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ticket_lots_quantity_check check (
    available_tickets + reserved_tickets + consumed_tickets + expired_tickets
    = granted_tickets
  ),
  unique (user_id, source, source_key)
);

create index if not exists ticket_lots_spend_idx
  on public.ticket_lots (user_id, expires_at, created_at)
  where available_tickets > 0;

create table if not exists public.analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_request_id uuid not null,
  product_key text not null check (product_key in ('basic', 'precision')),
  plan_tier text not null check (plan_tier in ('free', 'pro')),
  ticket_cost integer not null check (ticket_cost > 0),
  status text not null default 'queued' check (status in (
    'queued', 'processing', 'succeeded', 'failed', 'cancelled', 'expired'
  )),
  processing_request_id uuid not null unique default gen_random_uuid(),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  stale_recovery_count integer not null default 0 check (stale_recovery_count >= 0),
  lease_token uuid,
  worker_id uuid,
  lease_expires_at timestamptz,
  last_heartbeat_at timestamptz,
  failure_code text check (
    failure_code is null or (
      char_length(failure_code) between 1 and 64
      and failure_code ~ '^[A-Z0-9_]+$'
    )
  ),
  failure_class text check (failure_class is null or failure_class in (
    'request', 'security', 'technical',
    'provider_configuration', 'provider_temporary'
  )),
  provider_request_id text check (
    provider_request_id is null or char_length(provider_request_id) <= 255
  ),
  model text check (model is null or char_length(model) <= 255),
  prompt_version text check (
    prompt_version is null or char_length(prompt_version) <= 100
  ),
  tool_version text check (
    tool_version is null or char_length(tool_version) <= 100
  ),
  actual_cost_usd numeric(12, 6) check (
    actual_cost_usd is null or actual_cost_usd >= 0
  ),
  queued_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint analysis_jobs_experience_owner_fkey
    foreign key (experience_id, user_id)
    references public.experiences(id, user_id) on delete cascade,
  constraint analysis_jobs_state_check check (
    (status = 'queued'
      and lease_token is null and worker_id is null
      and lease_expires_at is null and completed_at is null)
    or
    (status = 'processing'
      and lease_token is not null and worker_id is not null
      and lease_expires_at is not null and started_at is not null
      and completed_at is null)
    or
    (status in ('succeeded', 'failed', 'cancelled', 'expired')
      and completed_at is not null)
  ),
  unique (user_id, client_request_id)
);

create unique index if not exists analysis_jobs_one_open_experience_idx
  on public.analysis_jobs (experience_id)
  where status in ('queued', 'processing');
create index if not exists analysis_jobs_queue_idx
  on public.analysis_jobs (status, plan_tier desc, queued_at, id)
  where status = 'queued';
create index if not exists analysis_jobs_stale_idx
  on public.analysis_jobs (lease_expires_at)
  where status = 'processing';
create index if not exists analysis_jobs_user_created_idx
  on public.analysis_jobs (user_id, created_at desc);

create table if not exists public.ticket_reservations (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.analysis_jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount > 0),
  status text not null default 'reserved' check (status in (
    'reserved', 'settled', 'refunded'
  )),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  refunded_at timestamptz,
  constraint ticket_reservations_state_check check (
    (status = 'reserved' and settled_at is null and refunded_at is null)
    or (status = 'settled' and settled_at is not null and refunded_at is null)
    or (status = 'refunded' and settled_at is null and refunded_at is not null)
  )
);

create index if not exists ticket_reservations_user_idx
  on public.ticket_reservations (user_id, created_at desc);

create table if not exists public.ticket_reservation_items (
  reservation_id uuid not null references public.ticket_reservations(id) on delete cascade,
  lot_id uuid not null references public.ticket_lots(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  primary key (reservation_id, lot_id)
);

create table if not exists public.ticket_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lot_id uuid references public.ticket_lots(id) on delete restrict,
  reservation_id uuid references public.ticket_reservations(id) on delete set null,
  job_id uuid references public.analysis_jobs(id) on delete set null,
  event_type text not null check (event_type in (
    'grant', 'reserve', 'settle', 'refund', 'expire', 'adjust'
  )),
  quantity integer not null check (quantity > 0),
  idempotency_key text not null unique check (
    char_length(idempotency_key) between 1 and 500
  ),
  created_at timestamptz not null default now()
);

create index if not exists ticket_ledger_user_created_idx
  on public.ticket_ledger (user_id, created_at desc);
create index if not exists ticket_ledger_job_idx
  on public.ticket_ledger (job_id, created_at);

create or replace function public._experience_lifecycle_is_active(
  p_experience_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_active boolean;
begin
  if not exists (
    select 1
    from pg_catalog.pg_attribute a
    where a.attrelid = 'public.experiences'::regclass
      and a.attname = 'lifecycle_state'
      and a.attnum > 0
      and not a.attisdropped
  ) then
    return true;
  end if;

  execute
    'select lifecycle_state = ''active'' from public.experiences where id = $1'
  into v_active
  using p_experience_id;

  return coalesce(v_active, false);
end;
$$;

create or replace function public._reserve_tickets(
  p_job_id uuid,
  p_user_id uuid,
  p_amount integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation_id uuid;
  v_remaining integer := p_amount;
  v_take integer;
  v_available integer;
  v_lot public.ticket_lots%rowtype;
begin
  if p_job_id is null or p_user_id is null or p_amount <= 0 then
    raise exception using errcode = 'P0001', message = 'INVALID_TICKET_RESERVATION';
  end if;

  perform tl.id
  from public.ticket_lots tl
  where tl.user_id = p_user_id
    and tl.available_tickets > 0
    and (tl.expires_at is null or tl.expires_at > now())
  order by tl.expires_at asc nulls last, tl.created_at, tl.id
  for update;

  select coalesce(sum(tl.available_tickets), 0)::integer
  into v_available
  from public.ticket_lots tl
  where tl.user_id = p_user_id
    and tl.available_tickets > 0
    and (tl.expires_at is null or tl.expires_at > now());

  if v_available < p_amount then
    return null;
  end if;

  insert into public.ticket_reservations (job_id, user_id, amount)
  values (p_job_id, p_user_id, p_amount)
  returning id into v_reservation_id;

  for v_lot in
    select tl.*
    from public.ticket_lots tl
    where tl.user_id = p_user_id
      and tl.available_tickets > 0
      and (tl.expires_at is null or tl.expires_at > now())
    order by tl.expires_at asc nulls last, tl.created_at, tl.id
    for update
  loop
    exit when v_remaining = 0;
    v_take := least(v_remaining, v_lot.available_tickets);

    update public.ticket_lots
    set available_tickets = available_tickets - v_take,
        reserved_tickets = reserved_tickets + v_take
    where id = v_lot.id;

    insert into public.ticket_reservation_items (
      reservation_id, lot_id, quantity
    ) values (
      v_reservation_id, v_lot.id, v_take
    );

    insert into public.ticket_ledger (
      user_id, lot_id, reservation_id, job_id,
      event_type, quantity, idempotency_key
    ) values (
      p_user_id, v_lot.id, v_reservation_id, p_job_id,
      'reserve', v_take,
      'reserve:' || v_reservation_id::text || ':' || v_lot.id::text
    );

    v_remaining := v_remaining - v_take;
  end loop;

  return v_reservation_id;
end;
$$;

create or replace function public._settle_ticket_reservation(
  p_job_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.ticket_reservations%rowtype;
  v_item record;
begin
  select tr.* into v_reservation
  from public.ticket_reservations tr
  where tr.job_id = p_job_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'RESERVATION_NOT_FOUND';
  end if;
  if v_reservation.status = 'settled' then
    return 'settled';
  end if;
  if v_reservation.status <> 'reserved' then
    raise exception using errcode = 'P0001', message = 'RESERVATION_ALREADY_REFUNDED';
  end if;

  for v_item in
    select tri.lot_id, tri.quantity
    from public.ticket_reservation_items tri
    where tri.reservation_id = v_reservation.id
    order by tri.lot_id
  loop
    update public.ticket_lots
    set reserved_tickets = reserved_tickets - v_item.quantity,
        consumed_tickets = consumed_tickets + v_item.quantity
    where id = v_item.lot_id
      and reserved_tickets >= v_item.quantity;

    if not found then
      raise exception using errcode = 'P0001', message = 'TICKET_LEDGER_MISMATCH';
    end if;

    insert into public.ticket_ledger (
      user_id, lot_id, reservation_id, job_id,
      event_type, quantity, idempotency_key
    ) values (
      v_reservation.user_id, v_item.lot_id, v_reservation.id, p_job_id,
      'settle', v_item.quantity,
      'settle:' || v_reservation.id::text || ':' || v_item.lot_id::text
    )
    on conflict (idempotency_key) do nothing;
  end loop;

  update public.ticket_reservations
  set status = 'settled', settled_at = now()
  where id = v_reservation.id;

  return 'settled';
end;
$$;

create or replace function public._refund_ticket_reservation(
  p_job_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.ticket_reservations%rowtype;
  v_item record;
begin
  select tr.* into v_reservation
  from public.ticket_reservations tr
  where tr.job_id = p_job_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'RESERVATION_NOT_FOUND';
  end if;
  if v_reservation.status = 'refunded' then
    return 'refunded';
  end if;
  if v_reservation.status <> 'reserved' then
    raise exception using errcode = 'P0001', message = 'RESERVATION_ALREADY_SETTLED';
  end if;

  for v_item in
    select tri.lot_id, tri.quantity
    from public.ticket_reservation_items tri
    where tri.reservation_id = v_reservation.id
    order by tri.lot_id
  loop
    update public.ticket_lots
    set reserved_tickets = reserved_tickets - v_item.quantity,
        available_tickets = available_tickets + v_item.quantity
    where id = v_item.lot_id
      and reserved_tickets >= v_item.quantity;

    if not found then
      raise exception using errcode = 'P0001', message = 'TICKET_LEDGER_MISMATCH';
    end if;

    insert into public.ticket_ledger (
      user_id, lot_id, reservation_id, job_id,
      event_type, quantity, idempotency_key
    ) values (
      v_reservation.user_id, v_item.lot_id, v_reservation.id, p_job_id,
      'refund', v_item.quantity,
      'refund:' || v_reservation.id::text || ':' || v_item.lot_id::text
    )
    on conflict (idempotency_key) do nothing;
  end loop;

  update public.ticket_reservations
  set status = 'refunded', refunded_at = now()
  where id = v_reservation.id;

  return 'refunded';
end;
$$;

create or replace function public._recover_stale_analysis_jobs(
  p_now timestamptz default now()
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.analysis_jobs%rowtype;
  v_recovered integer := 0;
  v_max_stale_recoveries constant integer := 2;
begin
  for v_job in
    select aj.*
    from public.analysis_jobs aj
    where aj.status = 'processing'
      and aj.lease_expires_at <= p_now
    order by aj.lease_expires_at, aj.id
    for update skip locked
  loop
    update public.processing_runs
    set status = 'failed',
        error_code = 'STALE_LEASE',
        completed_at = p_now
    where request_id = v_job.processing_request_id
      and status = 'processing';

    update public.experiences
    set status = 'failed',
        processing_started_at = null,
        processing_request_id = null,
        processing_attempts = greatest(processing_attempts - 1, 0),
        error_code = 'STALE_LEASE',
        last_error = 'STALE_LEASE',
        version = version + 1
    where id = v_job.experience_id
      and user_id = v_job.user_id
      and status = 'processing'
      and processing_request_id = v_job.processing_request_id;

    if v_job.stale_recovery_count >= v_max_stale_recoveries then
      perform public._refund_ticket_reservation(v_job.id);

      update public.analysis_jobs
      set status = 'failed',
          lease_token = null,
          worker_id = null,
          lease_expires_at = null,
          last_heartbeat_at = p_now,
          failure_code = 'AI_TIMEOUT',
          failure_class = 'provider_temporary',
          completed_at = p_now,
          updated_at = p_now
      where id = v_job.id;
    else
      update public.analysis_jobs
      set status = 'queued',
          processing_request_id = gen_random_uuid(),
          lease_token = null,
          worker_id = null,
          lease_expires_at = null,
          last_heartbeat_at = null,
          started_at = null,
          stale_recovery_count = stale_recovery_count + 1,
          failure_code = null,
          failure_class = null,
          updated_at = p_now
      where id = v_job.id;

      v_recovered := v_recovered + 1;
    end if;
  end loop;

  return v_recovered;
end;
$$;

create or replace function public.grant_school_signup_tickets(
  user_id uuid,
  school_email text,
  verification_key text,
  verified_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := user_id;
  v_email text := lower(btrim(coalesce(school_email, '')));
  v_verification_key text := btrim(coalesce(verification_key, ''));
  v_auth_email text;
  v_email_confirmed_at timestamptz;
  v_existing public.school_email_verifications%rowtype;
  v_verification_id uuid;
  v_lot public.ticket_lots%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if v_user_id is null
     or char_length(v_email) not between 3 and 320
     or char_length(v_verification_key) not between 1 and 200
     or verified_at is null
     or verified_at > now() + interval '5 minutes' then
    raise exception using errcode = 'P0001', message = 'INVALID_VERIFICATION';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select lower(au.email), au.email_confirmed_at
  into v_auth_email, v_email_confirmed_at
  from auth.users au
  where au.id = v_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'USER_NOT_FOUND';
  end if;
  if v_email_confirmed_at is null or v_auth_email is distinct from v_email then
    raise exception using errcode = 'P0001', message = 'SCHOOL_EMAIL_NOT_CONFIRMED';
  end if;
  if verified_at < v_email_confirmed_at then
    raise exception using errcode = 'P0001', message = 'INVALID_VERIFICATION';
  end if;

  select sev.* into v_existing
  from public.school_email_verifications sev
  where sev.user_id = v_user_id
  for update;

  if found then
    select tl.* into v_lot
    from public.ticket_lots tl
    where tl.user_id = v_user_id and tl.source = 'school_signup'
    order by tl.created_at
    limit 1;

    if not found then
      raise exception using errcode = 'P0001', message = 'TICKET_LEDGER_MISMATCH';
    end if;

    return jsonb_build_object(
      'ok', true,
      'verification_id', v_existing.id,
      'ticket_lot_id', v_lot.id,
      'granted_tickets', coalesce(v_lot.granted_tickets, 10),
      'ticket_action', 'already_granted'
    );
  end if;

  insert into public.school_email_verifications (
    user_id, school_email, verification_key, verified_at
  ) values (
    v_user_id, v_email, v_verification_key, verified_at
  )
  returning id into v_verification_id;

  insert into public.user_ai_entitlements (user_id, plan_tier)
  values (v_user_id, 'free')
  on conflict on constraint user_ai_entitlements_pkey do nothing;

  insert into public.ticket_lots (
    user_id, source, source_key, granted_tickets, available_tickets, expires_at
  ) values (
    v_user_id, 'school_signup', v_verification_key, 10, 10,
    verified_at + interval '90 days'
  )
  returning * into v_lot;

  insert into public.ticket_ledger (
    user_id, lot_id, event_type, quantity, idempotency_key
  ) values (
    v_user_id, v_lot.id, 'grant', 10,
    'grant:school_signup:' || v_user_id::text
  );

  return jsonb_build_object(
    'ok', true,
    'verification_id', v_verification_id,
    'ticket_lot_id', v_lot.id,
    'granted_tickets', 10,
    'expires_at', v_lot.expires_at,
    'ticket_action', 'granted'
  );
end;
$$;

create or replace function public.enqueue_analysis_job(
  experience_id uuid,
  client_request_id uuid,
  product_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_experience_id uuid := experience_id;
  v_client_request_id uuid := client_request_id;
  v_product_key text := lower(btrim(coalesce(product_key, '')));
  v_experience public.experiences%rowtype;
  v_existing public.analysis_jobs%rowtype;
  v_job public.analysis_jobs%rowtype;
  v_plan_tier text;
  v_ticket_cost integer;
  v_recent_count integer;
  v_reservation_id uuid;
  v_config public.ai_runtime_config%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AUTH_REQUIRED';
  end if;
  if v_experience_id is null
     or v_client_request_id is null
     or v_product_key not in ('basic', 'precision') then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_REQUEST')
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select aj.* into v_existing
  from public.analysis_jobs aj
  where aj.user_id = v_user_id
    and aj.client_request_id = v_client_request_id
  for update;

  if found then
    if v_existing.experience_id <> v_experience_id
       or v_existing.product_key <> v_product_key then
      return jsonb_build_object(
        'ok', false,
        'error', jsonb_build_object('code', 'IDEMPOTENCY_KEY_REUSED')
      );
    end if;

    return jsonb_build_object(
      'ok', true,
      'job', jsonb_build_object(
        'job_id', v_existing.id,
        'experience_id', v_existing.experience_id,
        'client_request_id', v_existing.client_request_id,
        'status', v_existing.status,
        'product_key', v_existing.product_key,
        'plan_tier', v_existing.plan_tier,
        'ticket_cost', v_existing.ticket_cost,
        'attempt_count', v_existing.attempt_count,
        'created_at', v_existing.created_at
      ),
      'ticket_action', case
        when v_existing.status = 'succeeded' then 'settled'
        when v_existing.status in ('failed', 'cancelled', 'expired') then 'refunded'
        else 'reserved'
      end
    );
  end if;

  select arc.* into v_config
  from public.ai_runtime_config arc
  where arc.singleton;

  if not coalesce(v_config.accepting_new_jobs, false) then
    return jsonb_build_object(
      'ok', false,
      'error', jsonb_build_object(
        'code', 'PROVIDER_UNAVAILABLE',
        'reason', v_config.reason
      )
    );
  end if;

  perform public._recover_stale_analysis_jobs(now());

  select e.* into v_experience
  from public.experiences e
  where e.id = v_experience_id and e.user_id = v_user_id
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'EXPERIENCE_NOT_FOUND')
    );
  end if;

  if v_experience.status = 'processing'
     and v_experience.processing_started_at <= now() - interval '2 minutes' then
    update public.processing_runs
    set status = 'failed', error_code = 'STALE_CLAIM', completed_at = now()
    where request_id = v_experience.processing_request_id
      and status = 'processing';

    update public.experiences
    set status = 'failed',
        processing_started_at = null,
        processing_request_id = null,
        processing_attempts = greatest(processing_attempts - 1, 0),
        error_code = 'STALE_CLAIM',
        last_error = 'STALE_CLAIM',
        version = version + 1
    where id = v_experience.id
    returning * into v_experience;
  end if;

  if v_experience.status = 'processing' then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'ALREADY_PROCESSING')
    );
  end if;
  if not public._experience_lifecycle_is_active(v_experience.id) then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_STATE')
    );
  end if;
  if v_experience.status not in ('draft', 'failed') then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_STATE')
    );
  end if;
  if exists (
    select 1 from public.analysis_jobs aj
    where aj.experience_id = v_experience_id
      and aj.status in ('queued', 'processing')
  ) then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'ALREADY_PROCESSING')
    );
  end if;

  select count(*)::integer into v_recent_count
  from public.analysis_jobs aj
  where aj.user_id = v_user_id
    and aj.created_at > now() - interval '1 minute';

  if v_recent_count >= 3 then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'RATE_LIMITED')
    );
  end if;

  insert into public.user_ai_entitlements (user_id, plan_tier)
  values (v_user_id, 'free')
  on conflict (user_id) do nothing;

  select case
    when ua.plan_tier = 'pro'
      and (ua.plan_expires_at is null or ua.plan_expires_at > now())
      then 'pro'
    else 'free'
  end
  into v_plan_tier
  from public.user_ai_entitlements ua
  where ua.user_id = v_user_id;

  -- Image/PDF surcharges are intentionally not guessed here. A later enabled
  -- model policy may supply them; the approved text prices are 1 and 3.
  v_ticket_cost := case v_product_key when 'precision' then 3 else 1 end;

  insert into public.analysis_jobs (
    experience_id, user_id, client_request_id, product_key,
    plan_tier, ticket_cost
  ) values (
    v_experience_id, v_user_id, v_client_request_id, v_product_key,
    v_plan_tier, v_ticket_cost
  )
  returning * into v_job;

  v_reservation_id := public._reserve_tickets(
    v_job.id, v_user_id, v_ticket_cost
  );

  if v_reservation_id is null then
    delete from public.analysis_jobs where id = v_job.id;
    return jsonb_build_object(
      'ok', false,
      'error', jsonb_build_object(
        'code', 'INSUFFICIENT_TICKETS',
        'required', v_ticket_cost
      )
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'job', jsonb_build_object(
      'job_id', v_job.id,
      'experience_id', v_job.experience_id,
      'client_request_id', v_job.client_request_id,
      'status', v_job.status,
      'product_key', v_job.product_key,
      'plan_tier', v_job.plan_tier,
      'ticket_cost', v_job.ticket_cost,
      'attempt_count', v_job.attempt_count,
      'created_at', v_job.created_at
    ),
    'reservation_id', v_reservation_id,
    'ticket_action', 'reserved'
  );
end;
$$;

create or replace function public.lease_analysis_job(
  job_id uuid,
  worker_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid := job_id;
  v_worker_id uuid := worker_id;
  v_job public.analysis_jobs%rowtype;
  v_experience public.experiences%rowtype;
  v_config public.ai_runtime_config%rowtype;
  v_now timestamptz := now();
  v_lease_token uuid := gen_random_uuid();
  v_concurrency_limit integer;
  v_active_count integer;
  v_attachment_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if v_job_id is null or v_worker_id is null then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST';
  end if;

  perform public._recover_stale_analysis_jobs(v_now);

  select arc.* into v_config
  from public.ai_runtime_config arc
  where arc.singleton;

  if not coalesce(v_config.leasing_enabled, false) then
    return jsonb_build_object('ok', true, 'job', null, 'status', 'paused');
  end if;

  select aj.* into v_job
  from public.analysis_jobs aj
  where aj.id = v_job_id
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'JOB_NOT_FOUND')
    );
  end if;

  if v_job.status = 'processing'
     and v_job.worker_id = v_worker_id
     and v_job.lease_expires_at > v_now then
    return jsonb_build_object(
      'ok', true,
      'job', jsonb_build_object(
        'job_id', v_job.id,
        'experience_id', v_job.experience_id,
        'user_id', v_job.user_id,
        'client_request_id', v_job.client_request_id,
        'status', v_job.status,
        'product_key', v_job.product_key,
        'plan_tier', v_job.plan_tier,
        'ticket_cost', v_job.ticket_cost,
        'lease_token', v_job.lease_token,
        'processing_request_id', v_job.processing_request_id,
        'lease_expires_at', v_job.lease_expires_at,
        'attempt_count', v_job.attempt_count
      ),
      'ticket_action', 'reserved'
    );
  end if;

  if v_job.status <> 'queued' then
    return jsonb_build_object('ok', true, 'job', null, 'status', v_job.status);
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_job.user_id::text, 0));

  select case
    when ua.plan_tier = 'pro'
      and (ua.plan_expires_at is null or ua.plan_expires_at > v_now)
      then 3
    else 1
  end
  into v_concurrency_limit
  from public.user_ai_entitlements ua
  where ua.user_id = v_job.user_id;
  v_concurrency_limit := coalesce(v_concurrency_limit, 1);

  select count(*)::integer into v_active_count
  from public.analysis_jobs aj
  where aj.user_id = v_job.user_id
    and aj.status = 'processing'
    and aj.lease_expires_at > v_now;

  if v_active_count >= v_concurrency_limit then
    return jsonb_build_object(
      'ok', true, 'job', null, 'status', 'queued',
      'concurrency_limit', v_concurrency_limit
    );
  end if;

  select e.* into v_experience
  from public.experiences e
  where e.id = v_job.experience_id and e.user_id = v_job.user_id
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'EXPERIENCE_NOT_FOUND')
    );
  end if;
  if not public._experience_lifecycle_is_active(v_experience.id) then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_STATE')
    );
  end if;

  if v_experience.status = 'processing'
     and v_experience.processing_request_id <> v_job.processing_request_id
     and v_experience.processing_started_at > v_now - interval '2 minutes' then
    return jsonb_build_object('ok', true, 'job', null, 'status', 'queued');
  end if;

  if v_experience.status not in ('draft', 'failed', 'processing') then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_STATE')
    );
  end if;

  if v_experience.status = 'processing'
     and v_experience.processing_request_id <> v_job.processing_request_id then
    update public.processing_runs
    set status = 'failed', error_code = 'STALE_CLAIM', completed_at = v_now
    where request_id = v_experience.processing_request_id
      and status = 'processing';
  end if;

  update public.experiences
  set status = 'processing',
      processing_started_at = v_now,
      processing_request_id = v_job.processing_request_id,
      processing_attempts = processing_attempts + 1,
      error_code = null,
      last_error = null,
      version = version + 1
  where id = v_job.experience_id
  returning * into v_experience;

  select count(*)::integer into v_attachment_count
  from public.experience_attachments ea
  where ea.experience_id = v_job.experience_id;

  insert into public.processing_runs (
    experience_id, user_id, request_id, status, model,
    source_text_chars, attachment_count, started_at
  ) values (
    v_job.experience_id,
    v_job.user_id,
    v_job.processing_request_id,
    'processing',
    'ticket/' || v_job.product_key,
    char_length(v_experience.source_text),
    v_attachment_count::smallint,
    v_now
  );

  update public.analysis_jobs
  set status = 'processing',
      plan_tier = case when v_concurrency_limit = 3 then 'pro' else 'free' end,
      attempt_count = attempt_count + 1,
      lease_token = v_lease_token,
      worker_id = v_worker_id,
      lease_expires_at = v_now + make_interval(secs => v_config.lease_seconds),
      last_heartbeat_at = v_now,
      started_at = v_now,
      failure_code = null,
      failure_class = null,
      updated_at = v_now
  where id = v_job.id
  returning * into v_job;

  return jsonb_build_object(
    'ok', true,
    'job', jsonb_build_object(
      'job_id', v_job.id,
      'experience_id', v_job.experience_id,
      'user_id', v_job.user_id,
      'client_request_id', v_job.client_request_id,
      'status', v_job.status,
      'product_key', v_job.product_key,
      'plan_tier', v_job.plan_tier,
      'ticket_cost', v_job.ticket_cost,
      'lease_token', v_job.lease_token,
      'processing_request_id', v_job.processing_request_id,
      'lease_expires_at', v_job.lease_expires_at,
      'attempt_count', v_job.attempt_count
    ),
    'ticket_action', 'reserved'
  );
end;
$$;

create or replace function public.lease_next_analysis_job(
  worker_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_worker_id uuid := worker_id;
  v_job_id uuid;
  v_result jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if v_worker_id is null then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST';
  end if;

  perform public._recover_stale_analysis_jobs(now());

  for v_job_id in
    select aj.id
    from public.analysis_jobs aj
    where aj.status = 'queued'
    order by
      case when aj.plan_tier = 'pro' then 0 else 1 end,
      aj.queued_at,
      aj.id
    limit 50
  loop
    v_result := public.lease_analysis_job(v_job_id, v_worker_id);
    if coalesce((v_result -> 'job' ->> 'job_id'), '') <> '' then
      return v_result;
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'job', null, 'status', 'empty');
end;
$$;

create or replace function public.heartbeat_analysis_job(
  job_id uuid,
  lease_token uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid := job_id;
  v_lease_token uuid := lease_token;
  v_job public.analysis_jobs%rowtype;
  v_lease_seconds integer;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;

  select aj.* into v_job
  from public.analysis_jobs aj
  where aj.id = v_job_id
  for update;

  if not found or v_job.status <> 'processing'
     or v_job.lease_token is distinct from v_lease_token then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_LEASE')
    );
  end if;
  if v_job.lease_expires_at <= v_now then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'LEASE_EXPIRED')
    );
  end if;

  select arc.lease_seconds into v_lease_seconds
  from public.ai_runtime_config arc
  where arc.singleton;

  update public.analysis_jobs
  set lease_expires_at = v_now + make_interval(secs => coalesce(v_lease_seconds, 120)),
      last_heartbeat_at = v_now,
      updated_at = v_now
  where id = v_job_id
  returning * into v_job;

  return jsonb_build_object(
    'ok', true,
    'job', jsonb_build_object(
      'job_id', v_job.id,
      'status', v_job.status,
      'lease_expires_at', v_job.lease_expires_at,
      'heartbeat_at', v_job.last_heartbeat_at
    ),
    'ticket_action', 'reserved'
  );
end;
$$;

create or replace function public.settle_analysis_job(
  job_id uuid,
  lease_token uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid := job_id;
  v_lease_token uuid := lease_token;
  v_job public.analysis_jobs%rowtype;
  v_experience_status text;
  v_run public.processing_runs%rowtype;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;

  select aj.* into v_job
  from public.analysis_jobs aj
  where aj.id = v_job_id
  for update;

  if not found or v_job.lease_token is distinct from v_lease_token then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_LEASE')
    );
  end if;
  if v_job.status = 'succeeded' then
    return jsonb_build_object(
      'ok', true,
      'job', jsonb_build_object(
        'job_id', v_job.id,
        'status', v_job.status,
        'completed_at', v_job.completed_at
      ),
      'ticket_action', 'settled'
    );
  end if;
  if v_job.status <> 'processing' or v_job.lease_expires_at <= v_now then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_LEASE')
    );
  end if;

  select e.status into v_experience_status
  from public.experiences e
  where e.id = v_job.experience_id and e.user_id = v_job.user_id;

  if v_experience_status <> 'candidate' then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'CANDIDATE_NOT_PERSISTED')
    );
  end if;

  perform public._settle_ticket_reservation(v_job.id);

  select pr.* into v_run
  from public.processing_runs pr
  where pr.request_id = v_job.processing_request_id;

  update public.analysis_jobs
  set status = 'succeeded',
      lease_expires_at = null,
      last_heartbeat_at = v_now,
      model = v_run.model,
      actual_cost_usd = v_run.estimated_cost_usd,
      completed_at = v_now,
      updated_at = v_now
  where id = v_job.id
  returning * into v_job;

  return jsonb_build_object(
    'ok', true,
    'job', jsonb_build_object(
      'job_id', v_job.id,
      'experience_id', v_job.experience_id,
      'status', v_job.status,
      'product_key', v_job.product_key,
      'ticket_cost', v_job.ticket_cost,
      'completed_at', v_job.completed_at
    ),
    'ticket_action', 'settled'
  );
end;
$$;

create or replace function public.fail_analysis_job(
  job_id uuid,
  lease_token uuid,
  error_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid := job_id;
  v_lease_token uuid := lease_token;
  v_error_code text := upper(btrim(coalesce(error_code, '')));
  v_failure_class text;
  v_ticket_action text;
  v_job public.analysis_jobs%rowtype;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = 'P0001', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if char_length(v_error_code) not between 1 and 64
     or v_error_code !~ '^[A-Z0-9_]+$' then
    raise exception using errcode = 'P0001', message = 'INVALID_ERROR_CODE';
  end if;

  select aj.* into v_job
  from public.analysis_jobs aj
  where aj.id = v_job_id
  for update;

  if not found or v_job.lease_token is distinct from v_lease_token then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_LEASE')
    );
  end if;
  if v_job.status = 'failed' then
    select tr.status into v_ticket_action
    from public.ticket_reservations tr
    where tr.job_id = v_job.id;

    v_ticket_action := coalesce(v_ticket_action, 'refunded');
    return jsonb_build_object(
      'ok', true,
      'job', jsonb_build_object(
        'job_id', v_job.id,
        'status', v_job.status,
        'failure_code', v_job.failure_code,
        'error_code', v_job.failure_code,
        'failed_at', v_job.completed_at
      ),
      'failure_class', v_job.failure_class,
      'ticket_action', v_ticket_action,
      'user_attempt_consumed', v_ticket_action = 'settled'
    );
  end if;
  if v_job.status <> 'processing' or v_job.lease_expires_at <= v_now then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_LEASE')
    );
  end if;

  v_failure_class := case
    when v_error_code in (
      'PROVIDER_NOT_CONFIGURED', 'PROVIDER_KEY_INVALID',
      'PROVIDER_CREDIT_EXHAUSTED', 'PROVIDER_MODEL_INVALID'
    ) then 'provider_configuration'
    when v_error_code in (
      'PROVIDER_RATE_LIMITED', 'PROVIDER_MODEL_UNAVAILABLE',
      'PROVIDER_ROUTE_UNAVAILABLE', 'PROVIDER_UNAVAILABLE', 'AI_TIMEOUT'
    ) then 'provider_temporary'
    when v_error_code = 'PROMPT_INJECTION_DETECTED' then 'security'
    else 'technical'
  end;

  update public.processing_runs
  set status = 'failed',
      error_code = v_error_code,
      completed_at = v_now
  where request_id = v_job.processing_request_id
    and status = 'processing';

  update public.experiences
  set status = 'failed',
      processing_started_at = null,
      processing_request_id = null,
      processing_attempts = greatest(processing_attempts - 1, 0),
      error_code = v_error_code,
      last_error = null,
      version = version + 1
  where id = v_job.experience_id
    and user_id = v_job.user_id
    and status = 'processing'
    and processing_request_id = v_job.processing_request_id;

  if v_failure_class = 'security' then
    v_ticket_action := public._settle_ticket_reservation(v_job.id);
  else
    v_ticket_action := public._refund_ticket_reservation(v_job.id);
  end if;

  update public.analysis_jobs
  set status = 'failed',
      lease_expires_at = null,
      last_heartbeat_at = v_now,
      failure_code = v_error_code,
      failure_class = v_failure_class,
      completed_at = v_now,
      updated_at = v_now
  where id = v_job.id
  returning * into v_job;

  return jsonb_build_object(
    'ok', true,
    'job', jsonb_build_object(
      'job_id', v_job.id,
      'experience_id', v_job.experience_id,
      'status', v_job.status,
      'failure_code', v_job.failure_code,
      'error_code', v_job.failure_code,
      'failed_at', v_job.completed_at
    ),
    'failure_class', v_job.failure_class,
    'ticket_action', v_ticket_action,
    'user_attempt_consumed', v_ticket_action = 'settled'
  );
end;
$$;

-- The legacy failure bridge remains available to the Edge function, but a
-- refunded/system failure no longer consumes the legacy user-attempt counter.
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

  select e.* into v_experience
  from public.experiences e
  where e.id = p_experience_id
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
      processing_attempts = greatest(processing_attempts - 1, 0),
      error_code = v_error_code,
      last_error = null,
      version = version + 1
  where id = p_experience_id
  returning * into v_experience;

  update public.processing_runs
  set status = 'failed',
      error_code = v_error_code,
      completed_at = v_now
  where request_id = p_request_id
    and status = 'processing';

  if not found then
    raise exception using errcode = 'P0001', message = 'INVALID_PROCESSING_CLAIM';
  end if;

  return jsonb_build_object(
    'ok', true,
    'experience', to_jsonb(v_experience),
    'request_id', p_request_id,
    'error_code', v_error_code,
    'user_attempt_consumed', false
  );
end;
$$;

-- Keep the legacy service RPC usable while removing the lifetime five-attempt
-- cap. Stale processing is repaired before rate/state checks.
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

  select e.* into v_experience
  from public.experiences e
  where e.id = p_experience_id
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'EXPERIENCE_NOT_FOUND')
    );
  end if;

  if v_experience.status = 'processing'
     and v_experience.processing_started_at <= v_now - interval '2 minutes' then
    update public.processing_runs
    set status = 'failed', error_code = 'STALE_CLAIM', completed_at = v_now
    where request_id = v_experience.processing_request_id
      and status = 'processing';

    update public.experiences
    set status = 'failed',
        processing_started_at = null,
        processing_request_id = null,
        processing_attempts = greatest(processing_attempts - 1, 0),
        error_code = 'STALE_CLAIM',
        last_error = 'STALE_CLAIM',
        version = version + 1
    where id = v_experience.id
    returning * into v_experience;
  end if;

  if v_experience.status = 'processing' then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'ALREADY_PROCESSING')
    );
  end if;
  if v_experience.status not in ('draft', 'failed') then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_STATE')
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_experience.user_id::text, 0));

  select count(*)::integer into v_recent_count
  from public.processing_runs pr
  where pr.user_id = v_experience.user_id
    and pr.started_at > v_now - interval '1 minute';

  if v_recent_count >= 3 then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'RATE_LIMITED')
    );
  end if;
  if exists (
    select 1 from public.processing_runs pr where pr.request_id = p_request_id
  ) then
    return jsonb_build_object(
      'ok', false, 'error', jsonb_build_object('code', 'INVALID_STATE')
    );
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

alter table public.ai_runtime_config enable row level security;
alter table public.user_ai_entitlements enable row level security;
alter table public.school_email_verifications enable row level security;
alter table public.ticket_lots enable row level security;
alter table public.analysis_jobs enable row level security;
alter table public.ticket_reservations enable row level security;
alter table public.ticket_reservation_items enable row level security;
alter table public.ticket_ledger enable row level security;

revoke all on public.ai_runtime_config from public, anon, authenticated;
revoke all on public.user_ai_entitlements from public, anon, authenticated;
revoke all on public.school_email_verifications from public, anon, authenticated;
revoke all on public.ticket_lots from public, anon, authenticated;
revoke all on public.analysis_jobs from public, anon, authenticated;
revoke all on public.ticket_reservations from public, anon, authenticated;
revoke all on public.ticket_reservation_items from public, anon, authenticated;
revoke all on public.ticket_ledger from public, anon, authenticated;

grant all on public.ai_runtime_config to service_role;
grant all on public.user_ai_entitlements to service_role;
grant select on public.school_email_verifications to service_role;
grant select on public.ticket_lots to service_role;
grant select, update on public.analysis_jobs to service_role;
grant select on public.ticket_reservations to service_role;
grant select on public.ticket_reservation_items to service_role;
grant select on public.ticket_ledger to service_role;

revoke all on function public._reserve_tickets(uuid, uuid, integer)
  from public, anon, authenticated, service_role;
revoke all on function public._experience_lifecycle_is_active(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public._settle_ticket_reservation(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public._refund_ticket_reservation(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public._recover_stale_analysis_jobs(timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.grant_school_signup_tickets(
  uuid, text, text, timestamptz
) from public, anon, authenticated, service_role;
revoke all on function public.enqueue_analysis_job(uuid, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.lease_analysis_job(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.lease_next_analysis_job(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.heartbeat_analysis_job(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.settle_analysis_job(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.fail_analysis_job(uuid, uuid, text)
  from public, anon, authenticated, service_role;
revoke all on function public.claim_experience_processing(uuid, uuid, text)
  from public, anon, authenticated, service_role;

grant execute on function public.enqueue_analysis_job(uuid, uuid, text)
  to authenticated;
grant execute on function public.grant_school_signup_tickets(
  uuid, text, text, timestamptz
) to service_role;
grant execute on function public.lease_analysis_job(uuid, uuid)
  to service_role;
grant execute on function public.lease_next_analysis_job(uuid)
  to service_role;
grant execute on function public.heartbeat_analysis_job(uuid, uuid)
  to service_role;
grant execute on function public.settle_analysis_job(uuid, uuid)
  to service_role;
grant execute on function public.fail_analysis_job(uuid, uuid, text)
  to service_role;
grant execute on function public.claim_experience_processing(uuid, uuid, text)
  to service_role;

commit;
