begin;

alter table public.storage_deletion_outbox
  add column if not exists worker_id uuid,
  add column if not exists lease_token uuid,
  add column if not exists lease_expires_at timestamptz;

-- No worker existed before this migration, so an old processing row cannot
-- have a valid lease and must be made retryable.
update public.storage_deletion_outbox
set status = 'failed',
    available_at = now(),
    claimed_at = null,
    lease_expires_at = null,
    last_error_code = 'LEASE_EXPIRED',
    updated_at = now()
where status = 'processing';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.storage_deletion_outbox'::regclass
      and conname = 'storage_deletion_outbox_lease_state_check'
  ) then
    alter table public.storage_deletion_outbox
      add constraint storage_deletion_outbox_lease_state_check
      check (
        (
          status = 'processing'
          and worker_id is not null
          and lease_token is not null
          and claimed_at is not null
          and lease_expires_at is not null
        )
        or (
          status <> 'processing'
          and lease_expires_at is null
        )
      );
  end if;
end;
$$;

create index if not exists storage_deletion_outbox_lease_idx
  on public.storage_deletion_outbox (lease_expires_at)
  where status = 'processing';

create or replace function public.claim_storage_cleanup_batch(
  p_worker_id uuid,
  p_batch_size integer
)
returns table (
  outbox_id uuid,
  bucket_id text,
  object_name text,
  lease_token uuid,
  attempt integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_worker_id is null or p_batch_size not between 1 and 25 then
    raise exception using errcode = 'P0001', message = 'INVALID_CLAIM_REQUEST';
  end if;

  update public.storage_deletion_outbox
  set status = 'failed',
      available_at = now(),
      lease_expires_at = null,
      last_error_code = 'LEASE_EXPIRED',
      updated_at = now()
  where status = 'processing'
    and lease_expires_at <= now();

  return query
  with candidates as (
    select outbox.id
    from public.storage_deletion_outbox outbox
    where outbox.status in ('pending', 'failed')
      and outbox.available_at <= now()
      and outbox.attempts < 10
      and outbox.bucket_id = 'experience-files'
    order by outbox.available_at, outbox.created_at, outbox.id
    for update skip locked
    limit p_batch_size
  ),
  claimed as (
    update public.storage_deletion_outbox outbox
    set status = 'processing',
        attempts = outbox.attempts + 1,
        worker_id = p_worker_id,
        lease_token = gen_random_uuid(),
        claimed_at = now(),
        lease_expires_at = now() + interval '2 minutes',
        last_error_code = null,
        updated_at = now()
    from candidates
    where outbox.id = candidates.id
    returning
      outbox.id,
      outbox.bucket_id,
      outbox.object_name,
      outbox.lease_token,
      outbox.attempts
  )
  select
    claimed.id,
    claimed.bucket_id,
    claimed.object_name,
    claimed.lease_token,
    claimed.attempts
  from claimed;
end;
$$;

create or replace function public.ack_storage_cleanup(
  p_outbox_id uuid,
  p_lease_token uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.storage_deletion_outbox%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_outbox_id is null or p_lease_token is null then
    raise exception using errcode = 'P0001', message = 'INVALID_ACK_REQUEST';
  end if;

  select outbox.* into v_row
  from public.storage_deletion_outbox outbox
  where outbox.id = p_outbox_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'OUTBOX_ITEM_NOT_FOUND';
  end if;
  if v_row.status = 'deleted' and v_row.lease_token = p_lease_token then
    return jsonb_build_object(
      'ok', true,
      'outbox_id', p_outbox_id,
      'action', 'already_deleted'
    );
  end if;
  if v_row.status <> 'processing'
     or v_row.lease_token is distinct from p_lease_token then
    raise exception using errcode = 'P0001', message = 'INVALID_LEASE';
  end if;

  update public.storage_deletion_outbox
  set status = 'deleted',
      deleted_at = now(),
      lease_expires_at = null,
      last_error_code = null,
      updated_at = now()
  where id = p_outbox_id;

  return jsonb_build_object(
    'ok', true,
    'outbox_id', p_outbox_id,
    'action', 'deleted'
  );
end;
$$;

create or replace function public.fail_storage_cleanup(
  p_outbox_id uuid,
  p_lease_token uuid,
  p_error_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.storage_deletion_outbox%rowtype;
  v_error_code text := upper(btrim(coalesce(p_error_code, '')));
  v_delay_seconds integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_outbox_id is null
     or p_lease_token is null
     or v_error_code not in (
       'STORAGE_DELETE_FAILED',
       'STORAGE_UNAVAILABLE',
       'STORAGE_RATE_LIMITED',
       'ACK_FAILED',
       'LEASE_EXPIRED'
     ) then
    raise exception using errcode = 'P0001', message = 'INVALID_FAILURE';
  end if;

  select outbox.* into v_row
  from public.storage_deletion_outbox outbox
  where outbox.id = p_outbox_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'OUTBOX_ITEM_NOT_FOUND';
  end if;
  if v_row.status = 'failed'
     and v_row.lease_token = p_lease_token
     and v_row.last_error_code = v_error_code then
    return jsonb_build_object(
      'ok', true,
      'outbox_id', p_outbox_id,
      'action', 'already_failed',
      'retry_at', v_row.available_at
    );
  end if;
  if v_row.status <> 'processing'
     or v_row.lease_token is distinct from p_lease_token then
    raise exception using errcode = 'P0001', message = 'INVALID_LEASE';
  end if;

  v_delay_seconds := least(
    3600,
    15 * power(2, least(greatest(v_row.attempts - 1, 0), 8))::integer
  );

  update public.storage_deletion_outbox
  set status = 'failed',
      available_at = now() + interval '1 second' * v_delay_seconds,
      lease_expires_at = null,
      last_error_code = v_error_code,
      updated_at = now()
  where id = p_outbox_id
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'outbox_id', p_outbox_id,
    'action', 'failed',
    'retry_at', v_row.available_at
  );
end;
$$;

revoke all on function public.claim_storage_cleanup_batch(uuid, integer)
  from public, anon, authenticated, service_role;
revoke all on function public.ack_storage_cleanup(uuid, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.fail_storage_cleanup(uuid, uuid, text)
  from public, anon, authenticated, service_role;

grant execute on function public.claim_storage_cleanup_batch(uuid, integer)
  to service_role;
grant execute on function public.ack_storage_cleanup(uuid, uuid)
  to service_role;
grant execute on function public.fail_storage_cleanup(uuid, uuid, text)
  to service_role;

comment on function public.claim_storage_cleanup_batch(uuid, integer) is
  'Service-only bounded Storage deletion lease. Object paths must never be returned to end users or logs.';

commit;
