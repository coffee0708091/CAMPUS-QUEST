import {
  assertEquals,
  assertNotEquals,
  assertRejects,
} from "jsr:@std/assert@1";
import { PGlite } from "npm:@electric-sql/pglite@0.5.4";

const MIGRATIONS = [
  "../migrations/202607220001_campusquest_mvp.sql",
  "../migrations/202607220002_golden_path.sql",
  "../migrations/202607230003_ticket_jobs.sql",
  "../migrations/202607230004_privacy_lifecycle.sql",
  "../migrations/202607230005_results_manual_folders.sql",
  "../migrations/202607230006_ops_cost_controls.sql",
  "../migrations/202607230008_school_signup_flow.sql",
  "../migrations/202607230009_storage_cleanup_worker.sql",
].map((path) => new URL(path, import.meta.url));

const USER_ID = "11111111-1111-4111-8111-111111111111";
const WORKER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const WORKER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

type AppRole = "authenticated" | "service_role";
type Claim = {
  outbox_id: string;
  bucket_id: string;
  object_name: string;
  lease_token: string;
  attempt: number;
};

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

  for (const migration of MIGRATIONS) {
    const sql = (await Deno.readTextFile(migration)).replace(
      "create extension if not exists pgcrypto with schema extensions;",
      "-- pgcrypto is pre-supplied by Supabase; omitted only in this PGlite harness",
    );
    await db.exec(sql);
  }
  return db;
}

async function setRole(db: PGlite, role: AppRole, userId = "") {
  await db.exec(`
    reset role;
    select set_config('app.uid', '${userId}', false);
    select set_config('app.role', '${role}', false);
    set role ${role};
  `);
}

Deno.test("009: cleanup claims are bounded, leased, retryable, and service-only", async () => {
  const db = await bootstrap();
  try {
    await db.exec(`
      insert into storage_deletion_outbox(
        bucket_id, object_name, user_id, reason
      ) values
        ('experience-files', '${USER_ID}/one.png', '${USER_ID}', 'draft_discarded'),
        ('experience-files', '${USER_ID}/two.png', '${USER_ID}', 'draft_discarded'),
        ('experience-files', '${USER_ID}/three.png', '${USER_ID}', 'experience_purged')
    `);

    await setRole(db, "authenticated", USER_ID);
    await assertRejects(
      () =>
        db.query(
          "select * from claim_storage_cleanup_batch($1, 1)",
          [WORKER_A],
        ),
      Error,
      "permission denied",
    );
    await assertRejects(
      () => db.query("select object_name from storage_deletion_outbox"),
      Error,
      "permission denied",
    );

    await setRole(db, "service_role");
    await assertRejects(
      () =>
        db.query(
          "select * from claim_storage_cleanup_batch($1, 26)",
          [WORKER_A],
        ),
      Error,
      "INVALID_CLAIM_REQUEST",
    );

    const firstClaims = (await db.query<Claim>(
      "select * from claim_storage_cleanup_batch($1, 2)",
      [WORKER_A],
    )).rows;
    assertEquals(firstClaims.length, 2);
    assertEquals(firstClaims.map((claim) => claim.attempt), [1, 1]);

    const deleted = (await one<{ result: { action: string } }>(
      db,
      "select ack_storage_cleanup($1, $2) result",
      [firstClaims[0]!.outbox_id, firstClaims[0]!.lease_token],
    )).result;
    assertEquals(deleted.action, "deleted");
    assertEquals(
      (await one<{ result: { action: string } }>(
        db,
        "select ack_storage_cleanup($1, $2) result",
        [firstClaims[0]!.outbox_id, firstClaims[0]!.lease_token],
      )).result.action,
      "already_deleted",
    );

    const failed = (await one<{ result: { action: string } }>(
      db,
      "select fail_storage_cleanup($1, $2, 'STORAGE_UNAVAILABLE') result",
      [firstClaims[1]!.outbox_id, firstClaims[1]!.lease_token],
    )).result;
    assertEquals(failed.action, "failed");
    assertEquals(
      (await one<{ result: { action: string } }>(
        db,
        "select fail_storage_cleanup($1, $2, 'STORAGE_UNAVAILABLE') result",
        [firstClaims[1]!.outbox_id, firstClaims[1]!.lease_token],
      )).result.action,
      "already_failed",
    );

    const thirdClaim = await one<Claim>(
      db,
      "select * from claim_storage_cleanup_batch($1, 25)",
      [WORKER_A],
    );
    await db.query(
      `update storage_deletion_outbox
       set lease_expires_at = now() - interval '1 second'
       where id = $1`,
      [thirdClaim.outbox_id],
    );

    const reclaimed = await one<Claim>(
      db,
      "select * from claim_storage_cleanup_batch($1, 1)",
      [WORKER_B],
    );
    assertEquals(reclaimed.outbox_id, thirdClaim.outbox_id);
    assertEquals(reclaimed.attempt, 2);
    assertNotEquals(reclaimed.lease_token, thirdClaim.lease_token);
    await assertRejects(
      () =>
        db.query(
          "select ack_storage_cleanup($1, $2)",
          [thirdClaim.outbox_id, thirdClaim.lease_token],
        ),
      Error,
      "INVALID_LEASE",
    );
    await db.query(
      "select ack_storage_cleanup($1, $2)",
      [reclaimed.outbox_id, reclaimed.lease_token],
    );

    await db.query(
      `update storage_deletion_outbox
       set available_at = now() - interval '1 second'
       where id = $1`,
      [firstClaims[1]!.outbox_id],
    );
    const retried = await one<Claim>(
      db,
      "select * from claim_storage_cleanup_batch($1, 1)",
      [WORKER_B],
    );
    assertEquals(retried.outbox_id, firstClaims[1]!.outbox_id);
    assertEquals(retried.attempt, 2);
    await db.query(
      "select ack_storage_cleanup($1, $2)",
      [retried.outbox_id, retried.lease_token],
    );

    assertEquals(
      await one<{ deleted: number; processing: number; failed: number }>(
        db,
        `select
           count(*) filter (where status = 'deleted')::int deleted,
           count(*) filter (where status = 'processing')::int processing,
           count(*) filter (where status = 'failed')::int failed
         from storage_deletion_outbox`,
      ),
      { deleted: 3, processing: 0, failed: 0 },
    );
  } finally {
    await db.close();
  }
});
