import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { PGlite } from "npm:@electric-sql/pglite@0.5.4";

const MIGRATIONS = [
  "../migrations/202607220001_campusquest_mvp.sql",
  "../migrations/202607220002_golden_path.sql",
  "../migrations/202607230002_ai_analysis_scaffold.sql",
  "../migrations/202607230003_ticket_jobs.sql",
  "../migrations/202607230004_privacy_lifecycle.sql",
  "../migrations/202607230005_results_manual_folders.sql",
  "../migrations/202607230006_ops_cost_controls.sql",
  "../migrations/202607230008_school_signup_flow.sql",
  "../migrations/202607230009_storage_cleanup_worker.sql",
  "../migrations/202607300010_frontend_app_contract.sql",
  "../migrations/20260815153217_achievements_single_source.sql",
  "../migrations/20260816100000_publication_user_flow.sql",
  "../migrations/20260816110000_crew_rankings.sql",
].map((path) => new URL(path, import.meta.url));

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

type AppRole = "authenticated" | "service_role";

async function one<T>(
  db: PGlite,
  sql: string,
  params: unknown[] = [],
) {
  const result = await db.query<T>(sql, params);
  assertEquals(result.rows.length, 1);
  return result.rows[0]!;
}

async function setRole(db: PGlite, role: AppRole, userId = "") {
  await db.exec(`
    reset role;
    select set_config('app.uid', '${userId}', false);
    select set_config('app.role', '${role}', false);
    set role ${role};
  `);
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
      email_confirmed_at timestamptz,
      raw_user_meta_data jsonb not null default '{}'::jsonb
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

Deno.test("010-011: frontend contracts and server achievement progress", async () => {
  const db = await bootstrap();
  try {
    await db.exec(`
      insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data)
      values
        (
          '${USER_A}',
          'first@example.edu',
          now(),
          '{"nickname":"첫 사용자","major":"컴퓨터학과","grade":"2",
            "study_ratio":"70","hobbies":["개발","산책"]}'::jsonb
        ),
        ('${USER_B}', 'second@example.edu', now(), '{"nickname":"둘째"}'::jsonb);

      insert into public.experiences (
        id, user_id, title, category, activity_type, activity_date,
        description, evidence_type, source_text, status, confirmed_at,
        lifecycle_state, version, needs_confirmation
      ) values (
        '33333333-3333-4333-8333-333333333333',
        '${USER_A}',
        '수정 전',
        'study',
        'course',
        current_date,
        '수정 전 설명',
        'text_only',
        '원본은 보존한다',
        'confirmed',
        now(),
        'active',
        1,
        false
      );

      insert into public.score_events (
        user_id, experience_id, event_type, points
      ) values (
        '${USER_A}',
        '33333333-3333-4333-8333-333333333333',
        'experience_confirmed',
        20
      );
    `);

    await setRole(db, "authenticated", USER_A);
    assertEquals(
      await one<{
        nickname: string;
        department: string;
        grade: number;
        play_ratio: number;
        hobbies: string[];
      }>(
        db,
        `select nickname, department, grade, play_ratio, hobbies
         from profiles where user_id = '${USER_A}'`,
      ),
      {
        nickname: "첫 사용자",
        department: "컴퓨터학과",
        grade: 2,
        play_ratio: 30,
        hobbies: ["개발", "산책"],
      },
    );

    await db.query(
      `select update_my_profile(
        '새 이름', array['사진'], 3::smallint, '20261234', 65::smallint,
        '디자인학과', 'UX', '테스트대학교', '한 줄 소개', true
      )`,
    );
    await assertRejects(
      () =>
        db.query(
          `update profiles set nickname = '직접 변경'
           where user_id = '${USER_A}'`,
        ),
      Error,
      "permission denied",
    );

    const crew = await one<{ result: { crew: { id: string } } }>(
      db,
      `select create_crew(
        'API 크루', '연결 테스트', 'public', 4::smallint,
        array['개발'], '금요일 모임'
      ) result`,
    );

    await setRole(db, "authenticated", USER_B);
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int from list_crews() where id = $1`,
        [crew.result.crew.id],
      )).count,
      1,
    );
    const joined = (await one<{
      result: { joined: boolean; member_count: number };
    }>(
      db,
      "select toggle_crew_membership($1) result",
      [crew.result.crew.id],
    )).result;
    assertEquals(joined.joined, true);
    assertEquals(joined.member_count, 2);
    await assertRejects(
      () =>
        db.query(
          `insert into crew_members(crew_id, user_id)
           values ($1, '${USER_B}')`,
          [crew.result.crew.id],
        ),
      Error,
      "permission denied",
    );

    const goal = await one<{ result: { goal_id: string } }>(
      db,
      `select create_goal(
        '포트폴리오 완성',
        'career',
        current_date + 30,
        '[{"label":"초안 작성","source":"ai"}]'::jsonb,
        '[{"label":"피드백 받기","source":"community"}]'::jsonb
      ) result`,
    );
    const item = await one<{ id: string }>(
      db,
      "select id from user_goal_items where goal_id = $1 order by sort_order limit 1",
      [goal.result.goal_id],
    );
    assertEquals(
      (await one<{ result: { done: boolean } }>(
        db,
        "select toggle_goal_item($1, $2) result",
        [goal.result.goal_id, item.id],
      )).result.done,
      true,
    );

    await setRole(db, "authenticated", USER_A);
    const updated = (await one<{
      result: { experience: { title: string; version: number } };
    }>(
      db,
      `select update_confirmed_experience(
        '33333333-3333-4333-8333-333333333333',
        1,
        '수정 후',
        'project',
        'project',
        current_date,
        null,
        '수정 후 설명',
        'text_only'
      ) result`,
    )).result.experience;
    assertEquals(updated.title, "수정 후");
    assertEquals(updated.version, 2);
    const achievementRows = await db.query<{
      achievement_id: string;
      progress_value: number;
      target_count: number;
      current_tier: string | null;
    }>(
      `select achievement_id, progress_value, target_count, current_tier
       from achievement_progress
       where user_id = '${USER_A}'
         and achievement_id in ('first_record', 'open_sharer')
       order by achievement_id`,
    );
    assertEquals(achievementRows.rows, [
      {
        achievement_id: "first_record",
        progress_value: 1,
        target_count: 1,
        current_tier: "bronze",
      },
      {
        achievement_id: "open_sharer",
        progress_value: 0,
        target_count: 1,
        current_tier: null,
      },
    ]);

    const publication = await one<{
      experience_id: string;
      staged_snapshot_id: string;
      staged_source_experience_version: number;
      staged_review_status: string;
      published_snapshot_id: string | null;
    }>(
      db,
      `select experience_id, staged_snapshot_id,
              staged_source_experience_version, staged_review_status,
              published_snapshot_id
       from list_my_experience_publication_statuses()
       where experience_id = '33333333-3333-4333-8333-333333333333'`,
    );
    assertEquals(publication.staged_source_experience_version, 2);
    assertEquals(publication.staged_review_status, "review_required");
    assertEquals(publication.published_snapshot_id, null);

    await setRole(db, "authenticated", USER_B);
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int from experience_public_snapshots
         where id = $1`,
        [publication.staged_snapshot_id],
      )).count,
      0,
    );
    await assertRejects(
      () =>
        db.query(
          "select publish_experience_snapshot($1, 2, 'public', null, true)",
          [publication.staged_snapshot_id],
        ),
      Error,
      "SNAPSHOT_NOT_FOUND",
    );
    await assertRejects(
      () =>
        db.query(
          `select withdraw_experience_publication(
            '33333333-3333-4333-8333-333333333333', 2
          )`,
        ),
      Error,
      "EXPERIENCE_NOT_FOUND",
    );

    await setRole(db, "authenticated", USER_A);
    await assertRejects(
      () =>
        db.query(
          "select publish_experience_snapshot($1, 2, 'public', null, false)",
          [publication.staged_snapshot_id],
        ),
      Error,
      "PUBLICATION_REVIEW_REQUIRED",
    );
    const published = (await one<{
      result: { ok: boolean; experience_version: number };
    }>(
      db,
      "select publish_experience_snapshot($1, 2, 'public', null, true) result",
      [publication.staged_snapshot_id],
    )).result;
    assertEquals(published.ok, true);
    assertEquals(published.experience_version, 3);

    const openSharer = await one<{
      progress_value: number;
      current_tier: string;
      first_unlocked_at: Date;
    }>(
      db,
      `select progress_value, current_tier, first_unlocked_at
       from achievement_progress
       where user_id = '${USER_A}' and achievement_id = 'open_sharer'`,
    );
    assertEquals(openSharer.progress_value, 1);
    assertEquals(openSharer.current_tier, "silver");
    assertEquals(Boolean(openSharer.first_unlocked_at), true);

    await setRole(db, "authenticated", USER_B);
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int from experience_public_snapshots
         where id = $1 and publication_state = 'published'
           and visibility = 'public'`,
        [publication.staged_snapshot_id],
      )).count,
      1,
    );

    await setRole(db, "authenticated", USER_A);
    const withdrawn = (await one<{
      result: {
        ok: boolean;
        experience_id: string;
        visibility: string;
        version: number;
      };
    }>(
      db,
      `select withdraw_experience_publication(
        '33333333-3333-4333-8333-333333333333', 3
      ) result`,
    )).result;
    assertEquals(withdrawn, {
      ok: true,
      experience_id: "33333333-3333-4333-8333-333333333333",
      visibility: "private",
      version: 4,
    });

    await setRole(db, "authenticated", USER_B);
    assertEquals(
      (await one<{ count: number }>(
        db,
        `select count(*)::int from experience_public_snapshots
         where id = $1 and publication_state = 'published'
           and visibility = 'public'`,
        [publication.staged_snapshot_id],
      )).count,
      0,
    );

    await setRole(db, "authenticated", USER_A);
    const unlockedAfterWithdrawal = await one<{
      progress_value: number;
      current_tier: string;
      first_unlocked_at: Date;
    }>(
      db,
      `select progress_value, current_tier, first_unlocked_at
       from achievement_progress
       where user_id = '${USER_A}' and achievement_id = 'open_sharer'`,
    );
    assertEquals(unlockedAfterWithdrawal.progress_value, 0);
    assertEquals(unlockedAfterWithdrawal.current_tier, "silver");
    assertEquals(Boolean(unlockedAfterWithdrawal.first_unlocked_at), true);

    await setRole(db, "authenticated", USER_B);
    const rankings = await db.query<{ name: string; is_current: boolean }>(
      "select name, is_current from list_personal_rankings(15)",
    );
    assertEquals(
      rankings.rows.map((row) => [row.name, row.is_current]),
      [["새 이름", false], ["둘째", true]],
    );

    const crewRanking = await one<{
      crew_rank: number;
      crew_score: number;
      member_count: number;
      completed_experience_count: number;
      is_joined: boolean;
    }>(
      db,
      `select crew_rank, crew_score, member_count,
              completed_experience_count, is_joined
       from list_crew_rankings(15)
       where crew_id = $1`,
      [crew.result.crew.id],
    );
    assertEquals(crewRanking.crew_rank, 1);
    assertEquals(crewRanking.crew_score > 0, true);
    assertEquals(crewRanking.member_count, 2);
    assertEquals(crewRanking.completed_experience_count, 1);
    assertEquals(crewRanking.is_joined, true);
  } finally {
    await db.close();
  }
});
