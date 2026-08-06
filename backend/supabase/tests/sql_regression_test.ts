import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { PGlite } from "npm:@electric-sql/pglite@0.5.4";

const MIGRATIONS = [
  new URL("../migrations/202607220001_campusquest_mvp.sql", import.meta.url),
  new URL("../migrations/202607220002_golden_path.sql", import.meta.url),
  new URL("../migrations/202607230003_ticket_jobs.sql", import.meta.url),
  new URL("../migrations/202607230004_privacy_lifecycle.sql", import.meta.url),
  new URL(
    "../migrations/202607230005_results_manual_folders.sql",
    import.meta.url,
  ),
  new URL("../migrations/202607230006_ops_cost_controls.sql", import.meta.url),
];
const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const USER_C = "77777777-7777-4777-8777-777777777777";
const REQUEST_ID = "33333333-3333-4333-8333-333333333333";
const REMOTE_FRONTEND_BASELINE_SHA = "500ddf5f31117d366fe10f96b8d473ed4ccf552e";
const FRONTEND_COMPATIBILITY_MATRIX = [
  {
    contract: "`001`~`002` draft→upload→organize→confirm",
    remote: "아직 UI 미구현",
    local: "구현",
    runtime: "Auth/RLS/RPC/Private Storage 로컬 E2E 통과",
  },
  {
    contract: "`003` Basic 빠른 경로, 안정적 요청 ID, 제한된 queue polling",
    remote: "아직 UI 미구현",
    local: "구현",
    runtime: "실제 Edge Function의 안전한 provider 미설정 실패 통과",
  },
  {
    contract: "`003` Precision 선택과 티켓 잔액",
    remote: "아직 UI 미구현",
    local: "백엔드만 구현",
    runtime: "상품·가격 확정 전이므로 UI에서 의도적으로 제외",
  },
  {
    contract: "`004` DB 우선 `discard_experience_draft`",
    remote: "아직 UI 미구현",
    local: "구현",
    runtime: "브라우저 실패 복구와 폐기 통과",
  },
  {
    contract: "`006` AI 접수 정책·운영 이벤트와 일반 UI 분리",
    remote: "즉시 호환",
    local: "구현",
    runtime: "실제 OpenAI 성공 호출만 운영 secret 필요",
  },
  {
    contract: "`009` service-only Storage 정리 계약",
    remote: "즉시 호환",
    local: "구현",
    runtime: "service-role 빈 drain과 Storage E2E 통과, 운영 scheduler 필요",
  },
  {
    contract: "`010` Auth 프로필·크루·목표·수정·랭킹",
    remote: "기준 외",
    local: "구현",
    runtime: "로컬 API와 브라우저 주요 흐름 통과",
  },
] as const;

type AppRole = "anon" | "authenticated" | "service_role";
type Draft = {
  experience: { id: string };
  uploads: Array<{ attachment_id: string; storage_key: string }>;
};
type Completed = {
  version: number;
  points: number;
  points_awarded: number;
  points_breakdown: { experience: number; evidence: number };
};
type JobResponse = {
  ok: boolean;
  job: {
    job_id: string;
    experience_id: string;
    status: string;
    product_key: string;
    ticket_cost: number;
    lease_token?: string;
    processing_request_id?: string;
    attempt_count?: number;
  } | null;
  status?: string;
  concurrency_limit?: number;
  ticket_action?: string;
  failure_class?: string;
  user_attempt_consumed?: boolean;
  error?: { code: string };
};

function testUuid(sequence: number) {
  return `99999999-9999-4999-8999-${String(sequence).padStart(12, "0")}`;
}

async function one<T>(db: PGlite, sql: string, params: unknown[] = []) {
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
    create function storage.foldername(p_name text) returns text[] language sql immutable as $$
      select (string_to_array(p_name, '/'))[1:greatest(array_length(string_to_array(p_name, '/'), 1) - 1, 0)]
    $$;
    create function storage.extension(p_name text) returns text language sql immutable as $$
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

async function createDraft(db: PGlite, sourceText: string) {
  return (await one<{ result: Draft }>(
    db,
    "select create_experience_draft($1, '[]') result",
    [sourceText],
  )).result;
}

async function enqueueJob(
  db: PGlite,
  experienceId: string,
  requestId: string,
  product = "basic",
) {
  return (await one<{ result: JobResponse }>(
    db,
    "select enqueue_analysis_job($1, $2, $3) result",
    [experienceId, requestId, product],
  )).result;
}

async function leaseJob(db: PGlite, jobId: string, workerId: string) {
  return (await one<{ result: JobResponse }>(
    db,
    "select lease_analysis_job($1, $2) result",
    [jobId, workerId],
  )).result;
}

async function setRole(db: PGlite, role: AppRole, userId = "") {
  await db.exec(`
    reset role;
    select set_config('app.uid', '${userId}', false);
    select set_config('app.role', '${role}', false);
    set role ${role};
  `);
}

function iso(value: string | Date) {
  return new Date(value).toISOString();
}

Deno.test("001 -> 002 fresh: golden path permissions and idempotence", async () => {
  const db = await bootstrap();
  try {
    await migrate(db, 0);
    await migrate(db, 1);
    await db.exec(
      `insert into auth.users(id) values ('${USER_A}'), ('${USER_B}')`,
    );

    await setRole(db, "authenticated", USER_A);
    const { result: draft } = await one<{ result: Draft }>(
      db,
      `select create_experience_draft(
        '검증',
        '[{"file_name":"proof.png","mime":"image/png","size":1234}]'
      ) result`,
    );
    const upload = draft.uploads[0];

    assertEquals(
      (await one<{ ok: boolean }>(
        db,
        `select can_upload_experience_attachment(
          $1, '{"mimetype":"image/png","contentLength":1234}'
        ) ok`,
        [upload.storage_key],
      )).ok,
      true,
    );
    assertEquals(
      (await one<{ ok: boolean }>(
        db,
        `select can_upload_experience_attachment(
          $1, '{"mimetype":"image/png","size":1234}'
        ) ok`,
        [upload.storage_key],
      )).ok,
      true,
    );
    assertEquals(
      (await one<{ ok: boolean }>(
        db,
        `select can_upload_experience_attachment(
          $1, '{"mimetype":"image/png","contentLength":1235}'
        ) ok`,
        [upload.storage_key],
      )).ok,
      false,
    );
    await db.query(
      `insert into storage.objects(bucket_id, name, owner_id, metadata)
       values ('experience-files', $1, '${USER_A}', '{"size":1234,"mimetype":"image/png"}')`,
      [upload.storage_key],
    );

    await setRole(db, "service_role");
    const model = "m".repeat(201);
    await assertRejects(
      () =>
        db.query(
          "select claim_experience_processing($1, $2, $3)",
          [draft.experience.id, REQUEST_ID, "m".repeat(256)],
        ),
      Error,
      "INVALID_REQUEST",
    );
    const { result: claim } = await one<{ result: { ok: boolean } }>(
      db,
      "select claim_experience_processing($1, $2, $3) result",
      [draft.experience.id, REQUEST_ID, model],
    );
    assertEquals(claim.ok, true);

    const invalidCandidates = [
      `{"title":"t","category":"study","activity_type":"course","activity_date":null,"organization":null,"description":"d","evidence_type":"photo","needs_confirmation":true}`,
      `{"title":"t","category":"study","activity_type":"course","activity_date":null,"organization":null,"description":"d","evidence_type":"photo","confidence":null,"needs_confirmation":true}`,
      `{"title":"t","category":"study","activity_type":"course","activity_date":null,"organization":null,"description":"d","evidence_type":"photo","confidence":0.9,"needs_confirmation":true,"admin":true}`,
      `{"title":"t","category":"study","activity_type":"course","activity_date":null,"organization":null,"description":"d","evidence_type":"photo","confidence":0.9,"needs_confirmation":"yes"}`,
    ];
    const verifiedAttachments = JSON.stringify([{
      id: upload.attachment_id,
      verified_mime: "image/png",
      verified_size: 1234,
      sha256: "a".repeat(64),
    }]);
    for (const candidate of invalidCandidates) {
      await assertRejects(
        () =>
          db.query(
            `select complete_experience_processing(
              $1, $2, $3::jsonb, $4::jsonb, 'ai', $5, 1, 1, 0
            )`,
            [
              draft.experience.id,
              REQUEST_ID,
              candidate,
              verifiedAttachments,
              model,
            ],
          ),
        Error,
        "AI_INVALID_OUTPUT",
      );
    }

    const candidate =
      `{"title":"t","category":"study","activity_type":"course","activity_date":null,"organization":null,"description":"d","evidence_type":"photo","confidence":0.9,"needs_confirmation":true}`;
    const { result: completed } = await one<{ result: Completed }>(
      db,
      `select complete_experience_processing(
        $1, $2, $3::jsonb, $4::jsonb, 'ai', $5, 1, 1, 0
      ) result`,
      [draft.experience.id, REQUEST_ID, candidate, verifiedAttachments, model],
    );
    assertEquals(completed.version, 3);
    assertEquals(
      await one<
        {
          processing_attempts: number;
          processing_request_id: string | null;
          processing_started_at: string | null;
          needs_confirmation: boolean;
        }
      >(
        db,
        `select processing_attempts, processing_request_id,
                processing_started_at, needs_confirmation
         from experiences where id = $1`,
        [draft.experience.id],
      ),
      {
        processing_attempts: 1,
        processing_request_id: null,
        processing_started_at: null,
        needs_confirmation: true,
      },
    );

    const { result: candidateClaim } = await one<{
      result: { ok: boolean; error: { code: string } };
    }>(
      db,
      "select claim_experience_processing($1, '55555555-5555-4555-8555-555555555555', 'test') result",
      [draft.experience.id],
    );
    assertEquals(candidateClaim.error.code, "INVALID_STATE");

    await setRole(db, "authenticated", USER_A);
    await assertRejects(
      () =>
        db.query("select discard_experience_draft($1)", [draft.experience.id]),
      Error,
      "INVALID_STATE",
    );
    await assertRejects(
      () =>
        db.query(
          "select confirm_experience($1, $2, 't', 'study', 'course', 'infinity', null, 'd', 'photo')",
          [draft.experience.id, completed.version],
        ),
      Error,
      "INVALID_CONFIRMATION",
    );
    const { result: confirmed } = await one<{ result: Completed }>(
      db,
      "select confirm_experience($1, $2, 't', 'study', 'course', null, null, 'd', 'photo') result",
      [draft.experience.id, completed.version],
    );
    assertEquals(confirmed.points, 30);
    assertEquals(confirmed.points_awarded, 30);
    assertEquals(confirmed.points_breakdown, { experience: 20, evidence: 10 });

    const firstUnlock = await one<{
      first_unlocked_at: string | Date;
      unlocked_at: string | Date;
    }>(
      db,
      `select ap.first_unlocked_at, ua.unlocked_at
       from achievement_progress ap
       join user_achievements ua using (user_id, achievement_id)
       where ap.user_id = $1 and ap.achievement_id = 'first_record'`,
      [USER_A],
    );
    assert(firstUnlock.first_unlocked_at);
    assertEquals(
      iso(firstUnlock.unlocked_at),
      iso(firstUnlock.first_unlocked_at),
    );

    await setRole(db, "service_role");
    const reopened = await one<{ version: number }>(
      db,
      `update experiences
       set status = 'candidate', confirmed_at = null, needs_confirmation = true
       where id = $1 returning version`,
      [draft.experience.id],
    );
    await db.exec("reset role");
    await db.query("select refresh_user_progress($1, $2::timestamptz)", [
      USER_A,
      new Date(new Date(firstUnlock.first_unlocked_at).getTime() + 60_000)
        .toISOString(),
    ]);
    const afterProgressDip = await one<{
      first_unlocked_at: string | Date;
      unlocked_at: string | Date;
    }>(
      db,
      `select ap.first_unlocked_at, ua.unlocked_at
       from achievement_progress ap
       join user_achievements ua using (user_id, achievement_id)
       where ap.user_id = $1 and ap.achievement_id = 'first_record'`,
      [USER_A],
    );
    assertEquals(
      iso(afterProgressDip.first_unlocked_at),
      iso(firstUnlock.first_unlocked_at),
    );
    assertEquals(
      iso(afterProgressDip.unlocked_at),
      iso(firstUnlock.unlocked_at),
    );

    await setRole(db, "authenticated", USER_A);
    const { result: reconfirmed } = await one<{ result: Completed }>(
      db,
      "select confirm_experience($1, $2, 't', 'study', 'course', null, null, 'd', 'photo') result",
      [draft.experience.id, reopened.version],
    );
    assertEquals(reconfirmed.points, 30);
    assertEquals(reconfirmed.points_awarded, 0);
    assertEquals(reconfirmed.points_breakdown, { experience: 0, evidence: 0 });
    assertEquals(
      (await one<{ count: number }>(
        db,
        "select count(*)::int count from score_events where experience_id = $1",
        [draft.experience.id],
      )).count,
      2,
    );
    assertEquals(
      (await one<{ ok: boolean }>(
        db,
        "select has_function_privilege('authenticated', 'public.set_updated_at()', 'execute') ok",
      )).ok,
      false,
    );
  } finally {
    await db.close();
  }
});

Deno.test("001 -> legacy data -> 002: backfill remains safe", async () => {
  const db = await bootstrap();
  try {
    await migrate(db, 0);
    await db.exec(
      `insert into auth.users(id) values ('${USER_A}'), ('${USER_B}')`,
    );
    await db.exec(`
      insert into experiences(
        id, user_id, title, category, study_play, description, status, created_at, updated_at
      ) values
        ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '${USER_A}', 'old confirmed', 'project', 'study', 'old', 'confirmed', '2025-01-01T00:00:00Z', '2025-02-01T00:00:00Z'),
        ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '${USER_B}', 'old candidate', 'course', 'study', 'candidate', 'candidate', '2025-03-01T00:00:00Z', '2025-04-01T00:00:00Z'),
        ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '${USER_B}', 'old processing', 'course', 'study', 'processing', 'processing', '2025-05-01T00:00:00Z', '2025-06-01T00:00:00Z');
    `);
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int count from user_achievements
         where user_id = '${USER_B}' and achievement_id = 'first_record'`,
      )).count,
      1,
    );

    await migrate(db, 1);
    const confirmed = await one<
      { updated_at: string | Date; confirmed_at: string | Date }
    >(
      db,
      "select updated_at, confirmed_at from experiences where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'",
    );
    assertEquals(iso(confirmed.updated_at), "2025-02-01T00:00:00.000Z");
    assertEquals(iso(confirmed.confirmed_at), "2025-02-01T00:00:00.000Z");
    assertEquals(
      iso(
        (await one<{ created_at: string | Date }>(
          db,
          "select created_at from score_events where experience_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'",
        )).created_at,
      ),
      "2025-02-01T00:00:00.000Z",
    );
    assertEquals(
      await one<{ first_unlocked_at: string | null; mirrored: number }>(
        db,
        `select ap.first_unlocked_at, count(ua.*)::int mirrored
         from achievement_progress ap
         left join user_achievements ua using (user_id, achievement_id)
         where ap.user_id = '${USER_B}' and ap.achievement_id = 'first_record'
         group by ap.first_unlocked_at`,
      ),
      { first_unlocked_at: null, mirrored: 0 },
    );
    assertEquals(
      await one<{
        status: string;
        error_code: string;
        processing_started_at: null;
        processing_request_id: null;
      }>(
        db,
        `select status, error_code, processing_started_at, processing_request_id
         from experiences where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'`,
      ),
      {
        status: "failed",
        error_code: "LEGACY_INTERRUPTED",
        processing_started_at: null,
        processing_request_id: null,
      },
    );
    assertEquals(
      await one<{
        sync_user_achievements: string | null;
        achievement_trigger: string | null;
      }>(
        db,
        `select
           to_regprocedure('public.sync_user_achievements(uuid)')::text
             sync_user_achievements,
           to_regprocedure('public.on_experience_achievement_change()')::text
             achievement_trigger`,
      ),
      { sync_user_achievements: null, achievement_trigger: null },
    );
  } finally {
    await db.close();
  }
});

Deno.test("002 legacy retry cap, discard ownership, and composite owner FK", async () => {
  const db = await bootstrap();
  try {
    await migrate(db, 0);
    await migrate(db, 1);
    await db.exec(
      `insert into auth.users(id) values ('${USER_A}'), ('${USER_B}')`,
    );

    await setRole(db, "authenticated", USER_A);
    const { result: draft } = await one<{ result: Draft }>(
      db,
      "select create_experience_draft('재시도 검증', '[]') result",
    );

    await setRole(db, "service_role");
    for (let attempt = 1; attempt <= 5; attempt++) {
      const requestId = `44444444-4444-4444-8444-${
        String(attempt).padStart(12, "0")
      }`;
      const { result: claim } = await one<{ result: { ok: boolean } }>(
        db,
        "select claim_experience_processing($1, $2, 'test') result",
        [draft.experience.id, requestId],
      );
      assertEquals(claim.ok, true);

      const { result: failed } = await one<{ result: { ok: boolean } }>(
        db,
        "select fail_experience_processing($1, $2, 'TEST_FAILURE') result",
        [draft.experience.id, requestId],
      );
      assertEquals(failed.ok, true);
      assertEquals(
        await one<{
          status: string;
          processing_attempts: number;
          processing_request_id: string | null;
          processing_started_at: string | null;
        }>(
          db,
          `select status, processing_attempts,
                  processing_request_id, processing_started_at
           from experiences where id = $1`,
          [draft.experience.id],
        ),
        {
          status: "failed",
          processing_attempts: attempt,
          processing_request_id: null,
          processing_started_at: null,
        },
      );

      await db.query(
        "update processing_runs set started_at = now() - interval '2 days' where request_id = $1",
        [requestId],
      );
    }

    const { result: capped } = await one<{
      result: { ok: boolean; error: { code: string } };
    }>(
      db,
      "select claim_experience_processing($1, '66666666-6666-4666-8666-666666666666', 'test') result",
      [draft.experience.id],
    );
    assertEquals(capped.error.code, "MAX_ATTEMPTS_EXCEEDED");

    await setRole(db, "authenticated", USER_B);
    await assertRejects(
      () =>
        db.query("select discard_experience_draft($1)", [draft.experience.id]),
      Error,
      "EXPERIENCE_NOT_FOUND",
    );

    await setRole(db, "service_role");
    await assertRejects(
      () =>
        db.query(
          `insert into experience_attachments(
             experience_id, user_id, storage_key, original_name,
             declared_mime, declared_size, sort_order
           ) values ($1, $2, 'owner-mismatch.png', 'proof.png', 'image/png', 1, 0)`,
          [draft.experience.id, USER_B],
        ),
      Error,
      "experience_attachments_experience_owner_fkey",
    );

    await setRole(db, "authenticated", USER_A);
    const { result: discarded } = await one<{
      result: { ok: boolean; experience_id: string };
    }>(
      db,
      "select discard_experience_draft($1) result",
      [draft.experience.id],
    );
    assertEquals(discarded, {
      ok: true,
      experience_id: draft.experience.id,
    });
    assertEquals(
      await one<{ experiences: number; runs: number }>(
        db,
        `select
           (select count(*)::int from experiences where id = $1) experiences,
           (select count(*)::int from processing_runs where experience_id = $1) runs`,
        [draft.experience.id],
      ),
      { experiences: 0, runs: 0 },
    );
  } finally {
    await db.close();
  }
});

Deno.test("003: verified-school grant and ticket reserve/settle/refund are idempotent", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 2);
    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at) values
        ('${USER_A}', 'student@korea.ac.kr', now()),
        ('${USER_C}', 'pending@korea.ac.kr', null)
    `);

    await setRole(db, "service_role");
    await assertRejects(
      () =>
        db.query(
          "select grant_school_signup_tickets($1, $2, $3, now())",
          [USER_C, "pending@korea.ac.kr", "pending-verification"],
        ),
      Error,
      "SCHOOL_EMAIL_NOT_CONFIRMED",
    );

    const firstGrant = (await one<{ result: { ticket_action: string } }>(
      db,
      "select grant_school_signup_tickets($1, $2, $3, now()) result",
      [USER_A, "student@korea.ac.kr", "school-verification-a"],
    )).result;
    const repeatedGrant = (await one<{ result: { ticket_action: string } }>(
      db,
      "select grant_school_signup_tickets($1, $2, $3, now()) result",
      [USER_A, "student@korea.ac.kr", "school-verification-a"],
    )).result;
    assertEquals(firstGrant.ticket_action, "granted");
    assertEquals(repeatedGrant.ticket_action, "already_granted");
    assertEquals(
      await one<{
        lots: number;
        grants: number;
        available: number;
        reserved: number;
        consumed: number;
      }>(
        db,
        `select
          count(*)::int lots,
          (select count(*)::int from ticket_ledger
            where user_id = $1 and event_type = 'grant') grants,
          sum(available_tickets)::int available,
          sum(reserved_tickets)::int reserved,
          sum(consumed_tickets)::int consumed
        from ticket_lots where user_id = $1`,
        [USER_A],
      ),
      { lots: 1, grants: 1, available: 10, reserved: 0, consumed: 0 },
    );

    await setRole(db, "authenticated", USER_A);
    assertEquals(
      (await one<{ ok: boolean }>(
        db,
        `select has_function_privilege(
          'authenticated',
          'public.grant_school_signup_tickets(uuid,text,text,timestamptz)',
          'execute'
        ) ok`,
      )).ok,
      false,
    );

    const settledDraft = await createDraft(db, "정상 정산");
    const settleRequest = testUuid(1);
    const firstEnqueue = await enqueueJob(
      db,
      settledDraft.experience.id,
      settleRequest,
    );
    const repeatedEnqueue = await enqueueJob(
      db,
      settledDraft.experience.id,
      settleRequest,
    );
    assert(firstEnqueue.job);
    assertEquals(repeatedEnqueue.job?.job_id, firstEnqueue.job.job_id);
    await assertRejects(
      () => db.query("select count(*) from analysis_jobs"),
      Error,
      "permission denied",
    );

    await setRole(db, "service_role");
    assertEquals(
      (await one<{ count: number }>(
        db,
        "select count(*)::int count from analysis_jobs where user_id = $1",
        [USER_A],
      )).count,
      1,
    );

    const leased = await leaseJob(
      db,
      firstEnqueue.job.job_id,
      testUuid(101),
    );
    assert(leased.job?.lease_token);
    const candidate =
      `{"title":"정상 결과","category":"study","activity_type":"course","activity_date":null,"organization":null,"description":"정상 저장","evidence_type":"text_only","confidence":0.9,"needs_confirmation":true}`;
    await db.query(
      `select complete_experience_processing(
        $1, $2, $3::jsonb, '[]'::jsonb, 'ai', 'policy-v1', 1, 1, 0
      )`,
      [
        settledDraft.experience.id,
        leased.job.processing_request_id,
        candidate,
      ],
    );
    const settled = (await one<{ result: JobResponse }>(
      db,
      "select settle_analysis_job($1, $2) result",
      [leased.job.job_id, leased.job.lease_token],
    )).result;
    const settledAgain = (await one<{ result: JobResponse }>(
      db,
      "select settle_analysis_job($1, $2) result",
      [leased.job.job_id, leased.job.lease_token],
    )).result;
    assertEquals(settled.ticket_action, "settled");
    assertEquals(settledAgain.ticket_action, "settled");

    const providerFailures = [
      "PROVIDER_NOT_CONFIGURED",
      "PROVIDER_CREDIT_EXHAUSTED",
      "PROVIDER_MODEL_INVALID",
    ];
    for (const [index, errorCode] of providerFailures.entries()) {
      await db.exec(
        "update analysis_jobs set created_at = now() - interval '2 minutes'",
      );
      await setRole(db, "authenticated", USER_A);
      const draft = await createDraft(db, `반환 ${index}`);
      const enqueued = await enqueueJob(
        db,
        draft.experience.id,
        testUuid(index + 2),
      );
      assert(enqueued.job);

      await setRole(db, "service_role");
      const failureLease = await leaseJob(
        db,
        enqueued.job.job_id,
        testUuid(index + 102),
      );
      assert(failureLease.job?.lease_token);
      const failed = (await one<{ result: JobResponse }>(
        db,
        "select fail_analysis_job($1, $2, $3) result",
        [
          failureLease.job.job_id,
          failureLease.job.lease_token,
          errorCode,
        ],
      )).result;
      assertEquals(failed.failure_class, "provider_configuration");
      assertEquals(failed.ticket_action, "refunded");
    }

    await db.exec(
      "update analysis_jobs set created_at = now() - interval '2 minutes'",
    );
    await setRole(db, "authenticated", USER_A);
    const blockedDraft = await createDraft(db, "인젝션 차단");
    const blockedJob = await enqueueJob(
      db,
      blockedDraft.experience.id,
      testUuid(5),
    );
    assert(blockedJob.job);

    await setRole(db, "service_role");
    const blockedLease = await leaseJob(
      db,
      blockedJob.job.job_id,
      testUuid(105),
    );
    assert(blockedLease.job?.lease_token);
    const blocked = (await one<{ result: JobResponse }>(
      db,
      "select fail_analysis_job($1, $2, 'PROMPT_INJECTION_DETECTED') result",
      [blockedLease.job.job_id, blockedLease.job.lease_token],
    )).result;
    const blockedAgain = (await one<{ result: JobResponse }>(
      db,
      "select fail_analysis_job($1, $2, 'PROMPT_INJECTION_DETECTED') result",
      [blockedLease.job.job_id, blockedLease.job.lease_token],
    )).result;
    assertEquals(blocked.failure_class, "security");
    assertEquals(blocked.ticket_action, "settled");
    assertEquals(blocked.user_attempt_consumed, true);
    assertEquals(blockedAgain.ticket_action, "settled");

    assertEquals(
      await one<{
        available: number;
        reserved: number;
        consumed: number;
        reservations: number;
        settled: number;
        refunded: number;
      }>(
        db,
        `select
          sum(available_tickets)::int available,
          sum(reserved_tickets)::int reserved,
          sum(consumed_tickets)::int consumed,
          (select count(*)::int from ticket_reservations
            where user_id = $1) reservations,
          (select count(*)::int from ticket_reservations
            where user_id = $1 and status = 'settled') settled,
          (select count(*)::int from ticket_reservations
            where user_id = $1 and status = 'refunded') refunded
        from ticket_lots where user_id = $1`,
        [USER_A],
      ),
      {
        available: 8,
        reserved: 0,
        consumed: 2,
        reservations: 5,
        settled: 2,
        refunded: 3,
      },
    );
  } finally {
    await db.close();
  }
});

Deno.test("003-004: discarding a refunded draft keeps an anonymized ticket ledger", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 3);
    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at)
      values ('${USER_A}', 'discard@korea.ac.kr', now())
    `);

    await setRole(db, "service_role");
    await db.query(
      "select grant_school_signup_tickets($1, $2, $3, now())",
      [USER_A, "discard@korea.ac.kr", "discard-verification"],
    );

    await setRole(db, "authenticated", USER_A);
    const draft = await createDraft(db, "반환 후 폐기");
    const enqueued = await enqueueJob(
      db,
      draft.experience.id,
      testUuid(10),
    );
    assert(enqueued.job);

    await setRole(db, "service_role");
    const leased = await leaseJob(
      db,
      enqueued.job.job_id,
      testUuid(110),
    );
    assert(leased.job?.lease_token);
    const failed = (await one<{ result: JobResponse }>(
      db,
      "select fail_analysis_job($1, $2, 'PROVIDER_CREDIT_EXHAUSTED') result",
      [enqueued.job.job_id, leased.job.lease_token],
    )).result;
    assertEquals(failed.ticket_action, "refunded");
    const reservation = await one<{ id: string }>(
      db,
      "select id from ticket_reservations where job_id = $1",
      [enqueued.job.job_id],
    );

    await setRole(db, "authenticated", USER_A);
    const discarded = (await one<{
      result: { ok: boolean; experience_id: string };
    }>(
      db,
      "select discard_experience_draft($1) result",
      [draft.experience.id],
    )).result;
    assertEquals(discarded.ok, true);
    assertEquals(discarded.experience_id, draft.experience.id);

    await setRole(db, "service_role");
    assertEquals(
      await one<{
        experiences: number;
        jobs: number;
        reservations: number;
        preserved_events: number;
        anonymized_events: number;
      }>(
        db,
        `select
           (select count(*)::int from experiences where id = $1) experiences,
           (select count(*)::int from analysis_jobs where id = $2) jobs,
           (select count(*)::int from ticket_reservations where id = $3) reservations,
           (select count(*)::int from ticket_ledger
             where user_id = $4 and event_type in ('reserve', 'refund')) preserved_events,
           (select count(*)::int from ticket_ledger
             where user_id = $4
               and event_type in ('reserve', 'refund')
               and job_id is null
               and reservation_id is null) anonymized_events`,
        [
          draft.experience.id,
          enqueued.job.job_id,
          reservation.id,
          USER_A,
        ],
      ),
      {
        experiences: 0,
        jobs: 0,
        reservations: 0,
        preserved_events: 2,
        anonymized_events: 2,
      },
    );
  } finally {
    await db.close();
  }
});

Deno.test("003: Free 1 / Pro 3 leases and stale jobs stop after two recoveries", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 2);
    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at) values
        ('${USER_A}', 'free@korea.ac.kr', now()),
        ('${USER_B}', 'pro@korea.ac.kr', now())
    `);

    await setRole(db, "service_role");
    for (
      const [userId, email, verification] of [
        [USER_A, "free@korea.ac.kr", "free-verification"],
        [USER_B, "pro@korea.ac.kr", "pro-verification"],
      ]
    ) {
      await db.query(
        "select grant_school_signup_tickets($1, $2, $3, now())",
        [userId, email, verification],
      );
    }
    await db.query(
      "update user_ai_entitlements set plan_tier = 'pro' where user_id = $1",
      [USER_B],
    );

    await setRole(db, "authenticated", USER_A);
    const freeDraftA = await createDraft(db, "Free 첫 작업");
    const freeDraftB = await createDraft(db, "Free 두 번째 작업");
    const freeJobA = await enqueueJob(
      db,
      freeDraftA.experience.id,
      testUuid(20),
      "basic",
    );
    const freeJobB = await enqueueJob(
      db,
      freeDraftB.experience.id,
      testUuid(21),
      "precision",
    );
    assertEquals(freeJobA.job?.ticket_cost, 1);
    assertEquals(freeJobB.job?.ticket_cost, 3);
    assert(freeJobA.job && freeJobB.job);

    await setRole(db, "service_role");
    const firstFreeLease = await leaseJob(
      db,
      freeJobA.job.job_id,
      testUuid(120),
    );
    assert(firstFreeLease.job?.lease_token);
    const blockedFreeLease = await leaseJob(
      db,
      freeJobB.job.job_id,
      testUuid(121),
    );
    assertEquals(blockedFreeLease.job, null);
    assertEquals(blockedFreeLease.status, "queued");
    assertEquals(blockedFreeLease.concurrency_limit, 1);

    await db.query(
      `update analysis_jobs
       set lease_expires_at = now() - interval '1 second'
       where id = $1`,
      [freeJobA.job.job_id],
    );
    const recoveredFreeLease = await leaseJob(
      db,
      freeJobA.job.job_id,
      testUuid(122),
    );
    assertEquals(recoveredFreeLease.job?.attempt_count, 2);
    assert(recoveredFreeLease.job?.lease_token);
    assertEquals(
      await one<{
        stale_recovery_count: number;
        attempt_count: number;
      }>(
        db,
        `select stale_recovery_count, attempt_count
         from analysis_jobs where id = $1`,
        [freeJobA.job.job_id],
      ),
      { stale_recovery_count: 1, attempt_count: 2 },
    );
    await db.query(
      `update analysis_jobs
       set lease_expires_at = now() - interval '1 second'
       where id = $1`,
      [freeJobA.job.job_id],
    );
    const finalFreeLease = await leaseJob(
      db,
      freeJobA.job.job_id,
      testUuid(124),
    );
    assertEquals(finalFreeLease.job?.attempt_count, 3);
    assert(finalFreeLease.job?.lease_token);
    await db.query(
      `update analysis_jobs
       set lease_expires_at = now() - interval '1 second'
       where id = $1`,
      [freeJobA.job.job_id],
    );
    const exhaustedFreeLease = await leaseJob(
      db,
      freeJobA.job.job_id,
      testUuid(125),
    );
    assertEquals(exhaustedFreeLease.job, null);
    assertEquals(exhaustedFreeLease.status, "failed");
    assertEquals(
      await one<{
        status: string;
        stale_recovery_count: number;
        failure_code: string;
        reservation_status: string;
      }>(
        db,
        `select aj.status, aj.stale_recovery_count, aj.failure_code,
           tr.status reservation_status
         from analysis_jobs aj
         join ticket_reservations tr on tr.job_id = aj.id
         where aj.id = $1`,
        [freeJobA.job.job_id],
      ),
      {
        status: "failed",
        stale_recovery_count: 2,
        failure_code: "AI_TIMEOUT",
        reservation_status: "refunded",
      },
    );
    const secondFreeLease = await leaseJob(
      db,
      freeJobB.job.job_id,
      testUuid(123),
    );
    assert(secondFreeLease.job?.lease_token);
    await db.query(
      "select fail_analysis_job($1, $2, 'PROVIDER_MODEL_INVALID')",
      [freeJobB.job.job_id, secondFreeLease.job.lease_token],
    );
    assertEquals(
      await one<{ available: number; reserved: number; consumed: number }>(
        db,
        `select
           sum(available_tickets)::int available,
           sum(reserved_tickets)::int reserved,
           sum(consumed_tickets)::int consumed
         from ticket_lots where user_id = $1`,
        [USER_A],
      ),
      { available: 10, reserved: 0, consumed: 0 },
    );

    const proJobs: JobResponse[] = [];
    for (let index = 0; index < 4; index++) {
      await setRole(db, "authenticated", USER_B);
      const draft = await createDraft(db, `Pro 작업 ${index + 1}`);
      const enqueued = await enqueueJob(
        db,
        draft.experience.id,
        testUuid(30 + index),
      );
      assert(enqueued.job);
      proJobs.push(enqueued);

      await setRole(db, "service_role");
      await db.query(
        `update analysis_jobs
         set created_at = now() - interval '2 minutes'
         where id = $1`,
        [enqueued.job.job_id],
      );
    }

    for (let index = 0; index < 3; index++) {
      assert(proJobs[index].job);
      const leased = await leaseJob(
        db,
        proJobs[index].job!.job_id,
        testUuid(130 + index),
      );
      assert(leased.job?.lease_token);
    }
    assert(proJobs[3].job);
    const blockedProLease = await leaseJob(
      db,
      proJobs[3].job!.job_id,
      testUuid(133),
    );
    assertEquals(blockedProLease.job, null);
    assertEquals(blockedProLease.status, "queued");
    assertEquals(blockedProLease.concurrency_limit, 3);
  } finally {
    await db.close();
  }
});

Deno.test("004-005: manual records, derived snapshots, DB-first deletion, and purge preserve privacy", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 5);
    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at) values
        ('${USER_A}', 'owner@korea.ac.kr', now()),
        ('${USER_B}', 'reader@korea.ac.kr', now())
    `);

    await setRole(db, "authenticated", USER_A);
    const manual = (await one<{
      result: {
        experience: { id: string; version: number; status: string };
        ticket_cost: number;
        points_awarded: number;
      };
    }>(
      db,
      `select create_manual_experience(
        '직접 입력 원문', '수동 기록', 'study', 'course', null, null,
        '사용자가 직접 정리한 기록', 'text_only'
      ) result`,
    )).result;
    assertEquals(manual.ticket_cost, 0);
    assertEquals(manual.points_awarded, 0);
    assertEquals(manual.experience.status, "candidate");
    await setRole(db, "service_role");
    assertEquals(
      await one<{ tickets: number; scores: number; visibility: string }>(
        db,
        `select
           (select count(*)::int from ticket_ledger where user_id = $1) tickets,
           (select count(*)::int from score_events where user_id = $1) scores,
           visibility
         from experiences where id = $2`,
        [USER_A, manual.experience.id],
      ),
      { tickets: 0, scores: 0, visibility: "private" },
    );

    await setRole(db, "authenticated", USER_A);
    const folder = (await one<{
      result: { folder: { id: string } };
    }>(
      db,
      "select save_activity_folder(null, '학업', '수동 기록 모음') result",
    )).result;
    await db.query(
      "select set_activity_folder_link($1, $2, true)",
      [folder.folder.id, manual.experience.id],
    );
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int count
         from activity_folder_experiences
         where folder_id = $1 and experience_id = $2`,
        [folder.folder.id, manual.experience.id],
      )).count,
      1,
    );

    const confirmed = (await one<{
      result: {
        experience: { version: number };
        points_awarded: number;
      };
    }>(
      db,
      `select confirm_experience(
        $1, $2, '수동 기록', 'study', 'course', null, null,
        '사용자가 직접 정리한 기록', 'text_only'
      ) result`,
      [manual.experience.id, manual.experience.version],
    )).result;
    assertEquals(confirmed.points_awarded, 20);

    await setRole(db, "service_role");
    const staged = (await one<{
      result: { snapshot: { id: string; source_experience_version: number } };
    }>(
      db,
      `select stage_experience_publication(
        $1, $2, '공개 제목', '공개 요약', '원문이 아닌 공개용 본문',
        array['학업']::text[], 'study', 'course',
        'clear', array[]::text[], 'privacy-scan-v1'
      ) result`,
      [manual.experience.id, testUuid(200)],
    )).result;
    assertEquals(
      staged.snapshot.source_experience_version,
      confirmed.experience.version,
    );

    await setRole(db, "authenticated", USER_A);
    const published = (await one<{
      result: { experience_version: number };
    }>(
      db,
      "select publish_experience_snapshot($1, $2, 'public') result",
      [staged.snapshot.id, confirmed.experience.version],
    )).result;

    await setRole(db, "authenticated", USER_B);
    assertEquals(
      await one<{ title: string; summary: string }>(
        db,
        `select title, summary
         from experience_public_snapshots where id = $1`,
        [staged.snapshot.id],
      ),
      { title: "공개 제목", summary: "공개 요약" },
    );
    assertEquals(
      (await one<{ count: number }>(
        db,
        "select count(*)::int count from experiences where id = $1",
        [manual.experience.id],
      )).count,
      0,
    );

    await setRole(db, "anon");
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(id)::int count
         from experience_public_snapshots where id = $1`,
        [staged.snapshot.id],
      )).count,
      1,
    );

    await setRole(db, "service_role");
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int count
         from pg_attribute
         where attrelid = 'public.experience_public_snapshots'::regclass
           and attnum > 0 and not attisdropped
           and attname in (
             'source_text', 'file_path', 'storage_key',
             'provider_request_id', 'raw_analysis'
           )`,
      )).count,
      0,
    );

    await setRole(db, "authenticated", USER_A);
    const discardDraft = (await one<{ result: Draft }>(
      db,
      `select create_experience_draft(
        '삭제할 초안',
        '[{"file_name":"delete.png","mime":"image/png","size":1}]'
      ) result`,
    )).result;
    await db.query(
      `insert into storage.objects(bucket_id, name, owner_id, metadata)
       values ('experience-files', $1, $2, '{"size":1,"mimetype":"image/png"}')`,
      [discardDraft.uploads[0].storage_key, USER_A],
    );
    const discarded = (await one<{
      result: { storage_deletion_pending: number };
    }>(
      db,
      "select discard_experience_draft($1) result",
      [discardDraft.experience.id],
    )).result;
    assertEquals(discarded.storage_deletion_pending, 1);
    await assertRejects(
      () => db.query("select count(*) from storage_deletion_outbox"),
      Error,
      "permission denied",
    );
    await db.query(
      "delete from storage.objects where bucket_id = 'experience-files' and name = $1",
      [discardDraft.uploads[0].storage_key],
    );

    await setRole(db, "service_role");
    assertEquals(
      await one<{ experience: number; outbox: number; object: number }>(
        db,
        `select
           (select count(*)::int from experiences where id = $1) experience,
           (select count(*)::int from storage_deletion_outbox
             where experience_id = $1 and status = 'pending') outbox,
           (select count(*)::int from storage.objects
             where bucket_id = 'experience-files' and name = $2) object`,
        [discardDraft.experience.id, discardDraft.uploads[0].storage_key],
      ),
      { experience: 0, outbox: 1, object: 1 },
    );

    await setRole(db, "authenticated", USER_A);
    const trashed = (await one<{
      result: { version: number; lifecycle_state: string };
    }>(
      db,
      "select trash_experience($1, $2) result",
      [manual.experience.id, published.experience_version],
    )).result;
    assertEquals(trashed.lifecycle_state, "trashed");
    const purgeRequested = (await one<{
      result: { version: number; lifecycle_state: string };
    }>(
      db,
      "select request_experience_purge($1, $2) result",
      [manual.experience.id, trashed.version],
    )).result;
    assertEquals(purgeRequested.lifecycle_state, "purge_pending");

    await setRole(db, "service_role");
    const purged = (await one<{
      result: { lifecycle_state: string };
    }>(
      db,
      "select purge_experience($1, $2, 'USER_REQUESTED_PURGE') result",
      [manual.experience.id, USER_A],
    )).result;
    assertEquals(purged.lifecycle_state, "purged");
    assertEquals(
      await one<{
        lifecycle_state: string;
        source_text: string;
        score_events: number;
        snapshots: number;
        folder_links: number;
        total_points: number;
      }>(
        db,
        `select
           e.lifecycle_state,
           e.source_text,
           (select count(*)::int from score_events
             where experience_id = e.id) score_events,
           (select count(*)::int from experience_public_snapshots
             where experience_id = e.id) snapshots,
           (select count(*)::int from activity_folder_experiences
             where experience_id = e.id) folder_links,
           coalesce((select total_points from user_progress
             where user_id = e.user_id), 0)::int total_points
         from experiences e where e.id = $1`,
        [manual.experience.id],
      ),
      {
        lifecycle_state: "purged",
        source_text: "",
        score_events: 0,
        snapshots: 0,
        folder_links: 0,
        total_points: 0,
      },
    );
  } finally {
    await db.close();
  }
});

Deno.test("005: analysis results are owner-readable immutable revisions with private metadata", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 5);
    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at) values
        ('${USER_A}', 'results@korea.ac.kr', now()),
        ('${USER_B}', 'other@korea.ac.kr', now())
    `);

    await setRole(db, "service_role");
    await db.query(
      "select grant_school_signup_tickets($1, $2, $3, now())",
      [USER_A, "results@korea.ac.kr", "results-verification"],
    );

    await setRole(db, "authenticated", USER_A);
    const draft = await createDraft(db, "분석 결과 리비전");
    const enqueued = await enqueueJob(
      db,
      draft.experience.id,
      testUuid(210),
    );
    assert(enqueued.job);
    const analysisJobId = enqueued.job.job_id;

    await setRole(db, "service_role");
    const leased = await leaseJob(
      db,
      analysisJobId,
      testUuid(211),
    );
    assert(leased.job?.lease_token);
    const payload = {
      title: "AI 분석",
      summary: "AI가 만든 첫 요약",
      classification: { category: "study" },
      keywords: ["회귀", "분석"],
      traits: [{ key: "steady" }],
      competencies: [{ key: "analysis" }],
      details: { note: "공개 가능한 파생 결과" },
    };
    const metadata = {
      model_identifier: "provider/model",
      model_policy_version: "policy-v1",
      prompt_version: "prompt-v1",
      tool_version: "tool-v1",
      provider_request_id: "provider-request-1",
      input_tokens: 100,
      output_tokens: 50,
      estimated_cost_usd: 0.001,
    };
    const stored = (await one<{
      result: {
        result: { id: string; revision: number; revision_source: string };
      };
    }>(
      db,
      "select store_analysis_result($1, $2, 'basic', $3::jsonb, $4::jsonb) result",
      [
        draft.experience.id,
        analysisJobId,
        JSON.stringify(payload),
        JSON.stringify(metadata),
      ],
    )).result.result;
    const storedAgain = (await one<{
      result: { result: { id: string } };
    }>(
      db,
      "select store_analysis_result($1, $2, 'basic', $3::jsonb, $4::jsonb) result",
      [
        draft.experience.id,
        analysisJobId,
        JSON.stringify(payload),
        JSON.stringify(metadata),
      ],
    )).result.result;
    assertEquals(stored.revision, 1);
    assertEquals(stored.revision_source, "ai");
    assertEquals(storedAgain.id, stored.id);
    await db.query(
      "select fail_analysis_job($1, $2, 'PROVIDER_UNAVAILABLE')",
      [analysisJobId, leased.job.lease_token],
    );

    await setRole(db, "authenticated", USER_A);
    await assertRejects(
      () => db.query("select count(*) from processing_runs"),
      Error,
      "permission denied",
    );
    await assertRejects(
      () => db.query("select count(*) from internal.analysis_result_metadata"),
      Error,
      "permission denied",
    );
    assertEquals(
      (await one<{ ok: boolean }>(
        db,
        "select has_schema_privilege('authenticated', 'internal', 'usage') ok",
      )).ok,
      false,
    );
    await assertRejects(
      () =>
        db.query(
          "select store_analysis_result($1, $2, 'basic', $3::jsonb, $4::jsonb)",
          [
            draft.experience.id,
            analysisJobId,
            JSON.stringify(payload),
            JSON.stringify(metadata),
          ],
        ),
      Error,
      "permission denied",
    );

    const revised = (await one<{
      result: {
        result: {
          id: string;
          revision: number;
          revision_source: string;
          summary: string;
        };
      };
    }>(
      db,
      `select revise_analysis_result(
        $1, 1, '{"summary":"사용자가 고친 요약"}'::jsonb
      ) result`,
      [stored.id],
    )).result.result;
    assertEquals(revised.revision, 2);
    assertEquals(revised.revision_source, "user");
    assertEquals(revised.summary, "사용자가 고친 요약");
    assertEquals(
      await one<{
        revisions: number;
        current_revisions: number;
        current_revision: number;
      }>(
        db,
        `select
           count(*)::int revisions,
           count(*) filter (where is_current)::int current_revisions,
           max(revision) filter (where is_current)::int current_revision
         from analysis_results where experience_id = $1`,
        [draft.experience.id],
      ),
      { revisions: 2, current_revisions: 1, current_revision: 2 },
    );
    await assertRejects(
      () =>
        db.query(
          `select revise_analysis_result(
            $1, 1, '{"summary":"낡은 리비전 수정"}'::jsonb
          )`,
          [stored.id],
        ),
      Error,
      "ANALYSIS_RESULT_NOT_CURRENT",
    );

    await setRole(db, "authenticated", USER_B);
    assertEquals(
      (await one<{ count: number }>(
        db,
        "select count(*)::int count from analysis_results where experience_id = $1",
        [draft.experience.id],
      )).count,
      0,
    );
  } finally {
    await db.close();
  }
});

Deno.test("006: ops auditor kill switch is audited and blocks enqueue without reserving tickets", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 5);
    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at) values
        ('${USER_A}', 'ops-user@korea.ac.kr', now()),
        ('${USER_B}', 'ops-auditor@korea.ac.kr', now())
    `);

    await setRole(db, "service_role");
    await db.query(
      "select grant_school_signup_tickets($1, $2, $3, now())",
      [USER_A, "ops-user@korea.ac.kr", "ops-user-verification"],
    );
    await assertRejects(
      () =>
        db.query(
          "select set_ai_ops_settings(false, null, 'MAINTENANCE_MODE', $1)",
          [USER_B],
        ),
      Error,
      "OPS_ADMIN_REQUIRED",
    );

    await db.exec("reset role");
    await db.query(
      `insert into admin_role_assignments(
         user_id, admin_role, granted_by, reason
       ) values ($1, 'ops_auditor', $1, 'INITIAL_OPS_AUDITOR')`,
      [USER_B],
    );

    await setRole(db, "service_role");
    const disabled = (await one<{
      result: {
        runtime: { accepting_new_jobs: boolean; reason: string };
      };
    }>(
      db,
      "select set_ai_ops_settings(false, null, 'MAINTENANCE_MODE', $1) result",
      [USER_B],
    )).result;
    assertEquals(disabled.runtime.accepting_new_jobs, false);
    assertEquals(disabled.runtime.reason, "MAINTENANCE_MODE");
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int count
         from admin_audit_logs
         where actor_user_id = $1
           and actor_role = 'ops_auditor'
           and action = 'set_ai_ops_settings'
           and reason = 'MAINTENANCE_MODE'
           and request_id is not null`,
        [USER_B],
      )).count,
      1,
    );

    const admission = (await one<{
      result: {
        accepted: boolean;
        start_immediately: boolean;
        reason_code: string;
      };
    }>(
      db,
      "select check_ai_admission($1, 'basic') result",
      [USER_A],
    )).result;
    assertEquals(admission.accepted, false);
    assertEquals(admission.start_immediately, false);
    assertEquals(admission.reason_code, "AI_KILL_SWITCH_ACTIVE");

    await setRole(db, "authenticated", USER_A);
    await assertRejects(
      () => db.query("select * from ai_ops_settings"),
      Error,
      "permission denied",
    );
    await assertRejects(
      () =>
        db.query(
          "select set_ai_ops_settings(true, null, 'RESUME_AI_JOBS', $1)",
          [USER_B],
        ),
      Error,
      "permission denied",
    );
    const draft = await createDraft(db, "kill switch 차단");
    const rejected = await enqueueJob(
      db,
      draft.experience.id,
      testUuid(220),
    );
    assertEquals(rejected.ok, false);
    assertEquals(rejected.error?.code, "PROVIDER_UNAVAILABLE");

    await setRole(db, "service_role");
    assertEquals(
      await one<{ reservations: number; available: number }>(
        db,
        `select
           (select count(*)::int from ticket_reservations
             where user_id = $1) reservations,
           sum(available_tickets)::int available
         from ticket_lots where user_id = $1`,
        [USER_A],
      ),
      { reservations: 0, available: 10 },
    );
    const enabled = (await one<{
      result: {
        runtime: { accepting_new_jobs: boolean; reason: string | null };
      };
    }>(
      db,
      `select set_ai_ops_settings(
        true, null, 'RESUME_AI_JOBS', $1, $2
      ) result`,
      [USER_B, testUuid(221)],
    )).result;
    assertEquals(enabled.runtime.accepting_new_jobs, true);
    assertEquals(enabled.runtime.reason, null);
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int count
         from admin_audit_logs
         where actor_user_id = $1 and action = 'set_ai_ops_settings'`,
        [USER_B],
      )).count,
      2,
    );
  } finally {
    await db.close();
  }
});

Deno.test("frontend compatibility matrix is pinned to the remote SHA and local-uncommitted boundary", async () => {
  const goldenPath = await Deno.readTextFile(
    new URL("../../docs/golden-path.md", import.meta.url),
  );
  assert(goldenPath.includes(REMOTE_FRONTEND_BASELINE_SHA));
  assert(goldenPath.includes("현재 로컬 frontend는 미커밋 변경"));
  for (const row of FRONTEND_COMPATIBILITY_MATRIX) {
    assert(goldenPath.includes(row.contract));
    assert(goldenPath.includes(row.remote));
    assert(goldenPath.includes(row.local));
    assert(goldenPath.includes(row.runtime));
  }
});

Deno.test("001 -> 006 fresh: forward migrations apply", async () => {
  const db = await bootstrap();
  try {
    await migrateThrough(db, 5);
    assertEquals(
      await one<{
        analysis_jobs: string;
        snapshots: string;
        analysis_results: string;
        ops_settings: string;
      }>(
        db,
        `select
          to_regclass('public.analysis_jobs')::text analysis_jobs,
          to_regclass('public.experience_public_snapshots')::text snapshots,
          to_regclass('public.analysis_results')::text analysis_results,
          to_regclass('public.ai_ops_settings')::text ops_settings`,
      ),
      {
        analysis_jobs: "analysis_jobs",
        snapshots: "experience_public_snapshots",
        analysis_results: "analysis_results",
        ops_settings: "ai_ops_settings",
      },
    );
    assertEquals(
      await db.query<{
        product_key: string;
        provider_key: string;
        model_identifier: string | null;
        base_ticket_cost: number;
        image_ticket_surcharge: number | null;
        pdf_base_ticket_surcharge: number | null;
        pdf_page_ticket_surcharge: number | null;
      }>(
        `select product_key, provider_key, model_identifier, base_ticket_cost, image_ticket_surcharge,
                pdf_base_ticket_surcharge, pdf_page_ticket_surcharge
         from ai_model_policies
         where policy_version = 'luna-high-v1'
         order by product_key`,
      ).then((result) => result.rows),
      [
        {
          product_key: "basic",
          provider_key: "openai",
          model_identifier: "gpt-5.6-luna",
          base_ticket_cost: 1,
          image_ticket_surcharge: null,
          pdf_base_ticket_surcharge: null,
          pdf_page_ticket_surcharge: null,
        },
        {
          product_key: "precision",
          provider_key: "openai",
          model_identifier: "gpt-5.6-luna",
          base_ticket_cost: 3,
          image_ticket_surcharge: null,
          pdf_base_ticket_surcharge: null,
          pdf_page_ticket_surcharge: null,
        },
      ],
    );
    assertEquals(
      await db.query<{ tier_key: string; concurrent_job_limit: number }>(
        `select tier_key, concurrent_job_limit
         from ai_tier_limits order by tier_key`,
      ).then((result) => result.rows),
      [
        { tier_key: "free", concurrent_job_limit: 1 },
        { tier_key: "pro", concurrent_job_limit: 3 },
      ],
    );
  } finally {
    await db.close();
  }
});
