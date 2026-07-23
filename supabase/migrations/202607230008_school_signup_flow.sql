begin;

-- Operators register institutions and exact school domains. No domain is
-- trusted by default, and wildcard/suffix matching is intentionally unsupported.
create table if not exists public.school_institutions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (
    char_length(slug) between 2 and 80
    and slug = lower(btrim(slug))
    and slug ~ '^[a-z0-9][a-z0-9-]*[a-z0-9]$'
  ),
  display_name text not null check (
    char_length(btrim(display_name)) between 1 and 160
  ),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_email_domains (
  domain text primary key check (
    char_length(domain) between 4 and 253
    and domain = lower(btrim(domain))
    and domain ~ '^[a-z0-9][a-z0-9.-]*[a-z0-9]$'
    and position('.' in domain) > 1
    and domain not like '%.'
    and domain not like '.%'
    and domain not like '%..%'
    and domain not in (
      'gmail.com', 'googlemail.com',
      'naver.com', 'daum.net', 'hanmail.net', 'kakao.com',
      'outlook.com', 'hotmail.com', 'live.com',
      'yahoo.com', 'icloud.com', 'me.com', 'mac.com',
      'proton.me', 'protonmail.com'
    )
  ),
  institution_id uuid not null
    references public.school_institutions(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (institution_id, domain)
);

alter table public.school_email_verifications
  add column if not exists institution_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.school_email_verifications'::regclass
      and conname = 'school_email_verifications_institution_fkey'
  ) then
    alter table public.school_email_verifications
      add constraint school_email_verifications_institution_fkey
      foreign key (institution_id)
      references public.school_institutions(id) on delete restrict;
  end if;
end;
$$;

create index if not exists school_email_verifications_institution_idx
  on public.school_email_verifications (institution_id)
  where institution_id is not null;

alter table public.school_institutions enable row level security;
alter table public.school_email_domains enable row level security;

create or replace function internal.grant_confirmed_school_signup_tickets(
  p_user_id uuid,
  p_school_email text,
  p_verification_key text,
  p_verified_at timestamptz,
  p_raise_if_not_eligible boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_school_email, '')));
  v_verification_key text := btrim(coalesce(p_verification_key, ''));
  v_auth_email text;
  v_email_confirmed_at timestamptz;
  v_domain text;
  v_institution_id uuid;
  v_existing public.school_email_verifications%rowtype;
  v_verification_id uuid;
  v_lot public.ticket_lots%rowtype;
begin
  if p_user_id is null
     or char_length(v_email) not between 3 and 320
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$'
     or char_length(v_verification_key) not between 1 and 200
     or p_verified_at is null
     or p_verified_at > now() + interval '5 minutes' then
    raise exception using errcode = 'P0001', message = 'INVALID_VERIFICATION';
  end if;

  select lower(btrim(au.email)), au.email_confirmed_at
  into v_auth_email, v_email_confirmed_at
  from auth.users au
  where au.id = p_user_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'USER_NOT_FOUND';
  end if;
  if v_email_confirmed_at is null or v_auth_email is distinct from v_email then
    raise exception using errcode = 'P0001', message = 'SCHOOL_EMAIL_NOT_CONFIRMED';
  end if;
  if p_verified_at < v_email_confirmed_at then
    raise exception using errcode = 'P0001', message = 'INVALID_VERIFICATION';
  end if;

  v_domain := split_part(v_email, '@', 2);
  select sed.institution_id
  into v_institution_id
  from public.school_email_domains sed
  join public.school_institutions si on si.id = sed.institution_id
  where sed.domain = v_domain
    and sed.active
    and si.active;

  if not found then
    if p_raise_if_not_eligible then
      raise exception using
        errcode = 'P0001',
        message = 'SCHOOL_EMAIL_DOMAIN_NOT_ALLOWED';
    end if;
    return jsonb_build_object(
      'ok', false,
      'ticket_action', 'not_eligible',
      'reason', 'SCHOOL_EMAIL_DOMAIN_NOT_ALLOWED'
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select sev.* into v_existing
  from public.school_email_verifications sev
  where sev.user_id = p_user_id
  for update;

  if found then
    update public.school_email_verifications
    set school_email = v_email,
        institution_id = v_institution_id,
        verified_at = greatest(verified_at, v_email_confirmed_at)
    where id = v_existing.id
    returning * into v_existing;

    select tl.* into v_lot
    from public.ticket_lots tl
    where tl.user_id = p_user_id and tl.source = 'school_signup'
    order by tl.created_at
    limit 1;

    if not found then
      raise exception using errcode = 'P0001', message = 'TICKET_LEDGER_MISMATCH';
    end if;

    return jsonb_build_object(
      'ok', true,
      'verification_id', v_existing.id,
      'institution_id', v_existing.institution_id,
      'ticket_lot_id', v_lot.id,
      'granted_tickets', v_lot.granted_tickets,
      'expires_at', v_lot.expires_at,
      'ticket_action', 'already_granted'
    );
  end if;

  insert into public.school_email_verifications (
    user_id, school_email, verification_key, verified_at, institution_id
  ) values (
    p_user_id,
    v_email,
    v_verification_key,
    v_email_confirmed_at,
    v_institution_id
  )
  returning id into v_verification_id;

  insert into public.user_ai_entitlements (user_id, plan_tier)
  values (p_user_id, 'free')
  on conflict on constraint user_ai_entitlements_pkey do nothing;

  insert into public.ticket_lots (
    user_id, source, source_key, granted_tickets, available_tickets, expires_at
  ) values (
    p_user_id,
    'school_signup',
    v_verification_key,
    10,
    10,
    v_email_confirmed_at + interval '90 days'
  )
  returning * into v_lot;

  insert into public.ticket_ledger (
    user_id, lot_id, event_type, quantity, idempotency_key
  ) values (
    p_user_id,
    v_lot.id,
    'grant',
    10,
    'grant:school_signup:' || p_user_id::text
  );

  return jsonb_build_object(
    'ok', true,
    'verification_id', v_verification_id,
    'institution_id', v_institution_id,
    'ticket_lot_id', v_lot.id,
    'granted_tickets', 10,
    'expires_at', v_lot.expires_at,
    'ticket_action', 'granted'
  );
end;
$$;

-- Keep the 003 service contract for server callers, but route every grant
-- through the same exact-domain and auth-confirmation checks as the trigger.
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
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'SERVICE_ROLE_REQUIRED';
  end if;

  return internal.grant_confirmed_school_signup_tickets(
    user_id,
    school_email,
    verification_key,
    verified_at,
    true
  );
end;
$$;

create or replace function internal.handle_confirmed_school_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or new.email_confirmed_at is null then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and lower(btrim(old.email)) is not distinct from lower(btrim(new.email))
     and old.email_confirmed_at is not distinct from new.email_confirmed_at then
    return new;
  end if;

  perform internal.grant_confirmed_school_signup_tickets(
    new.id,
    new.email,
    'auth-email-confirmed:' || new.id::text,
    new.email_confirmed_at,
    false
  );
  return new;
end;
$$;

drop trigger if exists grant_confirmed_school_signup_tickets on auth.users;
create trigger grant_confirmed_school_signup_tickets
after insert or update on auth.users
for each row execute function internal.handle_confirmed_school_signup();

-- New rows use an institution id as the school visibility scope. Rows created
-- before this migration keep their domain fallback until an operator reconciles
-- them through the compatible grant function.
create or replace function public.current_user_school_scope()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_scope text;
begin
  if v_user_id is null then
    return null;
  end if;

  select case
    when sev.institution_id is null
      then lower(split_part(sev.school_email, '@', 2))
    when si.active and sed.active
      then sev.institution_id::text
    else null
  end
  into v_scope
  from public.school_email_verifications sev
  left join public.school_institutions si on si.id = sev.institution_id
  left join public.school_email_domains sed
    on sed.institution_id = sev.institution_id
   and sed.domain = lower(split_part(sev.school_email, '@', 2))
  where sev.user_id = v_user_id
    and sev.verified_at is not null
  limit 1;

  return nullif(v_scope, '');
end;
$$;

create or replace function public.can_view_experience_snapshot(
  p_experience_id uuid,
  p_owner_id uuid,
  p_publication_state text,
  p_visibility text,
  p_crew_id uuid,
  p_school_scope text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_scope text;
begin
  if v_user_id is not null and v_user_id = p_owner_id then
    return true;
  end if;

  if p_publication_state <> 'published'
     or not exists (
       select 1
       from public.experiences e
       where e.id = p_experience_id
         and e.lifecycle_state = 'active'
     ) then
    return false;
  end if;

  if p_visibility = 'public' then
    return true;
  end if;

  if v_user_id is null then
    return false;
  end if;

  if p_visibility = 'school' then
    v_current_scope := public.current_user_school_scope();
    return p_school_scope is not null
      and (
        p_school_scope = v_current_scope
        or exists (
          select 1
          from public.school_email_verifications sev
          join public.school_institutions si
            on si.id = sev.institution_id and si.active
          join public.school_email_domains sed
            on sed.institution_id = sev.institution_id and sed.active
          where sev.user_id = v_user_id
            and sed.domain = p_school_scope
        )
      );
  end if;

  if p_visibility = 'crew' then
    return p_crew_id is not null
      and exists (
        select 1
        from public.crew_members cm
        where cm.crew_id = p_crew_id
          and cm.user_id = v_user_id
      );
  end if;

  return false;
end;
$$;

revoke all on public.school_institutions
  from public, anon, authenticated;
revoke all on public.school_email_domains
  from public, anon, authenticated;
grant select, insert, update, delete on public.school_institutions
  to service_role;
grant select, insert, update, delete on public.school_email_domains
  to service_role;

revoke all on function internal.grant_confirmed_school_signup_tickets(
  uuid, text, text, timestamptz, boolean
) from public, anon, authenticated, service_role;
revoke all on function internal.handle_confirmed_school_signup()
  from public, anon, authenticated, service_role;
revoke all on function public.grant_school_signup_tickets(
  uuid, text, text, timestamptz
) from public, anon, authenticated, service_role;
grant execute on function public.grant_school_signup_tickets(
  uuid, text, text, timestamptz
) to service_role;

revoke all on function public.current_user_school_scope()
  from public, anon, authenticated, service_role;
grant execute on function public.current_user_school_scope()
  to authenticated;

revoke all on function public.can_view_experience_snapshot(
  uuid, uuid, text, text, uuid, text
) from public, anon, authenticated, service_role;
grant execute on function public.can_view_experience_snapshot(
  uuid, uuid, text, text, uuid, text
) to anon, authenticated;

commit;
