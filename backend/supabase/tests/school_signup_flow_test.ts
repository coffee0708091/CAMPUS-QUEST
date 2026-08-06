import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { PGlite } from "npm:@electric-sql/pglite@0.5.4";

const MIGRATIONS = [
  "../migrations/202607220001_campusquest_mvp.sql",
  "../migrations/202607220002_golden_path.sql",
  "../migrations/202607230003_ticket_jobs.sql",
  "../migrations/202607230004_privacy_lifecycle.sql",
  "../migrations/202607230005_results_manual_folders.sql",
  "../migrations/202607230006_ops_cost_controls.sql",
  "../migrations/202607230008_school_signup_flow.sql",
].map((path) => new URL(path, import.meta.url));

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const USER_C = "33333333-3333-4333-8333-333333333333";
const USER_D = "44444444-4444-4444-8444-444444444444";

type AppRole = "anon" | "authenticated" | "service_role";

async function one<T>(
  db: PGlite,
  sql: string,
  params: unknown[] = [],
) {
  const result = await db.query<T>(sql, params);
  assertEquals(result.rows.length, 1);
  return result.rows[0]!;
}

async function bootstrap() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create schema storage;
    create schema extensions;
    create table auth.users (
      id uuid primary key,
      email text,
      email_confirmed_at timestamptz
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('app.uid', true), '')::uuid
    $$;
    create function auth.role() returns text language sql stable as $$
      select nullif(current_setting('app.role', true), '')::text
    $$;
    create table storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text not null,
      name text not null,
      owner_id uuid,
      metadata jsonb
    );
    alter table storage.objects enable row level security;
    create function storage.foldername(p_name text)
    returns text[] language sql immutable as $$
      select (string_to_array(p_name, '/'))[
        1:greatest(array_length(string_to_array(p_name, '/'), 1) - 1, 0)
      ]
    $$;
    create function storage.extension(p_name text)
    returns text language sql immutable as $$
      select lower(regexp_replace(p_name, '^.*\\.', ''))
    $$;
    grant usage on schema public, storage to anon, authenticated, service_role;
    grant select, insert, update, delete on storage.objects, storage.buckets
      to authenticated, service_role;
  `);
  return db;
}

async function migrate(db: PGlite, index: number) {
  const sql = (await Deno.readTextFile(MIGRATIONS[index])).replace(
    "create extension if not exists pgcrypto with schema extensions;",
    "-- pgcrypto is pre-supplied by Supabase; omitted only in this PGlite harness",
  );
  await db.exec(sql);
}

async function migrateThrough(db: PGlite, index: number) {
  for (let migration = 0; migration <= index; migration++) {
    await migrate(db, migration);
  }
}

async function setRole(db: PGlite, role: AppRole, userId = "") {
  await db.exec(`
    reset role;
    select set_config('app.uid', '${userId}', false);
    select set_config('app.role', '${role}', false);
    set role ${role};
  `);
}

Deno.test("008: only confirmed exact allowlist domains receive one signup grant", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 6);

    const institution = await one<{ id: string }>(
      db,
      `insert into school_institutions(slug, display_name)
       values ('test-university', '테스트대학교')
       returning id`,
    );
    await db.query(
      `insert into school_email_domains(domain, institution_id)
       values ('students.example.edu', $1)`,
      [institution.id],
    );
    await assertRejects(
      () =>
        db.query(
          `insert into school_email_domains(domain, institution_id)
           values ('gmail.com', $1)`,
          [institution.id],
        ),
      Error,
      "school_email_domains_domain_check",
    );

    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at) values
        ('${USER_A}', 'pending@students.example.edu', null),
        ('${USER_B}', 'consumer@gmail.com', now()),
        ('${USER_C}', 'nested@dept.students.example.edu', now()),
        ('${USER_D}', 'confirmed@students.example.edu', now())
    `);

    assertEquals(
      await one<{ verifications: number; lots: number }>(
        db,
        `select
           (select count(*)::int from school_email_verifications) verifications,
           (select count(*)::int from ticket_lots
             where source = 'school_signup') lots`,
      ),
      { verifications: 1, lots: 1 },
    );

    await db.exec(`
      update auth.users
      set email_confirmed_at = now()
      where id = '${USER_A}';
      update auth.users
      set email_confirmed_at = email_confirmed_at
      where id = '${USER_A}';
    `);

    assertEquals(
      await one<{
        verifications: number;
        lots: number;
        grants: number;
        available: number;
      }>(
        db,
        `select
           (select count(*)::int from school_email_verifications) verifications,
           (select count(*)::int from ticket_lots
             where source = 'school_signup') lots,
           (select count(*)::int from ticket_ledger
             where event_type = 'grant') grants,
           (select sum(available_tickets)::int from ticket_lots
             where source = 'school_signup') available`,
      ),
      { verifications: 2, lots: 2, grants: 2, available: 20 },
    );

    assertEquals(
      await one<{ institution_id: string; tickets: number }>(
        db,
        `select sev.institution_id, tl.granted_tickets tickets
         from school_email_verifications sev
         join ticket_lots tl
           on tl.user_id = sev.user_id and tl.source = 'school_signup'
         where sev.user_id = $1`,
        [USER_A],
      ),
      { institution_id: institution.id, tickets: 10 },
    );

    await setRole(db, "service_role");
    assertEquals(
      (await one<{ result: { ticket_action: string } }>(
        db,
        `select grant_school_signup_tickets(
           $1, 'pending@students.example.edu', 'legacy-server-call', now()
         ) result`,
        [USER_A],
      )).result.ticket_action,
      "already_granted",
    );
    await assertRejects(
      () =>
        db.query(
          `select grant_school_signup_tickets(
             $1, 'other@students.example.edu', 'mismatch', now()
           )`,
          [USER_A],
        ),
      Error,
      "SCHOOL_EMAIL_NOT_CONFIRMED",
    );

    await setRole(db, "authenticated", USER_A);
    assertEquals(
      (await one<{ scope: string }>(
        db,
        "select current_user_school_scope() scope",
      )).scope,
      institution.id,
    );
    assertEquals(
      (await one<{ allowed: boolean }>(
        db,
        `select has_function_privilege(
           'authenticated',
           'public.grant_school_signup_tickets(uuid,text,text,timestamptz)',
           'execute'
         ) allowed`,
      )).allowed,
      false,
    );

    await db.exec("reset role");
    assertEquals(
      (await one<{ allowed: boolean }>(
        db,
        `select has_function_privilege(
           'service_role',
           'internal.grant_confirmed_school_signup_tickets(uuid,text,text,timestamptz,boolean)',
           'execute'
         ) allowed`,
      )).allowed,
      false,
    );
  } finally {
    await db.close();
  }
});

Deno.test("008: legacy domain scope remains readable and reconciles without a second grant", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 5);
    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at)
      values ('${USER_A}', 'legacy@legacy.example.edu', now())
    `);
    await setRole(db, "service_role");
    await db.query(
      `select grant_school_signup_tickets(
         $1, 'legacy@legacy.example.edu', 'legacy-verification', now()
       )`,
      [USER_A],
    );

    await db.exec("reset role");
    await migrate(db, 6);
    await setRole(db, "authenticated", USER_A);
    assertEquals(
      (await one<{ scope: string }>(
        db,
        "select current_user_school_scope() scope",
      )).scope,
      "legacy.example.edu",
    );

    await db.exec("reset role");
    const institution = await one<{ id: string }>(
      db,
      `insert into school_institutions(slug, display_name)
       values ('legacy-university', '기존대학교')
       returning id`,
    );
    await db.query(
      `insert into school_email_domains(domain, institution_id)
       values ('legacy.example.edu', $1)`,
      [institution.id],
    );

    await setRole(db, "service_role");
    await db.query(
      `select grant_school_signup_tickets(
         $1, 'legacy@legacy.example.edu', 'reconcile-attempt', now()
       )`,
      [USER_A],
    );
    assertEquals(
      await one<{ lots: number; grants: number }>(
        db,
        `select
           count(*)::int lots,
           (select count(*)::int from ticket_ledger
             where user_id = $1 and event_type = 'grant') grants
         from ticket_lots
         where user_id = $1 and source = 'school_signup'`,
        [USER_A],
      ),
      { lots: 1, grants: 1 },
    );

    await setRole(db, "authenticated", USER_A);
    assertEquals(
      (await one<{ scope: string }>(
        db,
        "select current_user_school_scope() scope",
      )).scope,
      institution.id,
    );
  } finally {
    await db.close();
  }
});
