import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = process.env.CQ_SUPABASE_URL;
const anonKey = process.env.CQ_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.CQ_SUPABASE_SERVICE_ROLE_KEY;
assert(url && anonKey && serviceRoleKey, 'CQ_SUPABASE_* 환경 변수가 필요합니다.');

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, serviceRoleKey, options);
const client = createClient(url, anonKey, options);
const otherClient = createClient(url, anonKey, options);
const email = `cq-e2e-${randomUUID()}@example.com`;
const otherEmail = `cq-e2e-other-${randomUUID()}@example.com`;
const password = `Cq-${randomUUID()}!`;
const otherPassword = `Cq-${randomUUID()}!`;
let userId = '';
let otherUserId = '';
const storageKeys = [];

function ok(result, label) {
  assert.equal(result.error, null, `${label}: ${result.error?.message}`);
  return result.data;
}

try {
  const created = ok(await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      nickname: 'E2E 사용자',
      grade: '2',
      student_id: '20260001',
      study_ratio: '65',
      major: '컴퓨터공학과',
      university: 'Campus Quest 대학교',
      hobbies: ['테스트'],
    },
  }), '사용자 생성');
  userId = created.user.id;
  const otherCreated = ok(await admin.auth.admin.createUser({
    email: otherEmail,
    password: otherPassword,
    email_confirm: true,
    user_metadata: { nickname: 'E2E 다른 사용자' },
  }), '다른 사용자 생성');
  otherUserId = otherCreated.user.id;
  ok(await client.auth.signInWithPassword({ email, password }), '로그인');
  ok(await otherClient.auth.signInWithPassword({
    email: otherEmail,
    password: otherPassword,
  }), '다른 사용자 로그인');

  const profile = ok(await client.from('profiles').select('*').single(), '프로필 trigger');
  assert.equal(profile.nickname, 'E2E 사용자');
  ok(await client.rpc('update_my_profile', {
    p_nickname: 'E2E Quester',
    p_hobbies: ['테스트', 'API'],
    p_grade: 2,
    p_student_id: '20260001',
    p_study_ratio: 65,
    p_major: '컴퓨터공학과',
    p_career_interest: '백엔드',
    p_university: 'Campus Quest 대학교',
    p_bio: '로컬 통합 테스트',
    p_ranking_visible: true,
  }), '프로필 RPC');
  const forbiddenProfileWrite = await client
    .from('profiles')
    .update({ nickname: '직접 변경' })
    .eq('user_id', userId);
  assert(forbiddenProfileWrite.error, 'profiles 직접 UPDATE가 차단되어야 합니다.');

  if (process.env.CQ_CHECK_EDGE_FAILURE === '1') {
    const edgeDraft = ok(await client.rpc('create_experience_draft', {
      p_source_text: 'OpenAI secret 누락 시 안전한 실패를 확인합니다.',
      p_attachments: [],
    }), 'Edge 검증 초안');
    const session = ok(await client.auth.getSession(), 'Edge 검증 세션').session;
    const edgeResponse = await fetch(`${url}/functions/v1/organize-experience`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        authorization: `Bearer ${session.access_token}`,
        'content-type': 'application/json',
        origin: 'http://127.0.0.1:5173',
      },
      body: JSON.stringify({
        experience_id: edgeDraft.experience.id,
        client_request_id: randomUUID(),
        product_key: 'basic',
      }),
    });
    const edgeBody = await edgeResponse.json();
    assert.equal(edgeResponse.status, 503);
    assert.equal(edgeBody.error?.code, 'PROVIDER_NOT_CONFIGURED');
    const jobs = ok(await admin
      .from('analysis_jobs')
      .select('id')
      .eq('experience_id', edgeDraft.experience.id), 'Edge job 미생성 확인');
    assert.equal(jobs.length, 0);
    ok(await client.rpc('discard_experience_draft', {
      p_experience_id: edgeDraft.experience.id,
    }), 'Edge 검증 초안 폐기');

    const cleanupResponse = await fetch(`${url}/functions/v1/cleanup-storage-outbox`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        authorization: `Bearer ${serviceRoleKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ batch_size: 1 }),
    });
    const cleanupBody = await cleanupResponse.json();
    assert.equal(cleanupResponse.status, 200);
    assert.equal(cleanupBody.ok, true);
  }

  const png = Uint8Array.from(Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nJ8AAAAASUVORK5CYII=',
    'base64',
  ));
  const draft = ok(await client.rpc('create_experience_draft', {
    p_source_text: 'Storage 정책 확인용 초안',
    p_attachments: [{ file_name: 'proof.png', mime: 'image/png', size: png.byteLength }],
  }), '초안 생성');
  assert.equal(draft.uploads.length, 1);
  storageKeys.push(draft.uploads[0].storage_key);
  ok(await client.storage.from('experience-files').upload(
    draft.uploads[0].storage_key,
    png,
    { contentType: 'image/png', upsert: false },
  ), 'Private Storage 업로드');
  const forbiddenStorageRead = await otherClient.storage
    .from('experience-files')
    .download(draft.uploads[0].storage_key);
  assert(forbiddenStorageRead.error, '다른 사용자의 비공개 Storage 객체가 차단되어야 합니다.');
  ok(await client.rpc('discard_experience_draft', {
    p_experience_id: draft.experience.id,
  }), 'DB 우선 초안 폐기');

  const manual = ok(await client.rpc('create_manual_experience', {
    p_source_text: '실제 Auth JWT로 수동 기록 API를 검증했습니다.',
    p_title: '로컬 API 통합 검증',
    p_category: 'project',
    p_activity_type: 'project',
    p_activity_date: new Date().toISOString().slice(0, 10),
    p_organization: 'Campus Quest',
    p_description: '실제 Auth JWT로 수동 기록 API를 검증했습니다.',
    p_evidence_type: 'text_only',
  }), '수동 경험 후보');
  const confirmed = ok(await client.rpc('confirm_experience', {
    p_experience_id: manual.experience.id,
    p_expected_version: manual.experience.version,
    p_title: manual.experience.title,
    p_category: manual.experience.category,
    p_activity_type: manual.experience.activity_type,
    p_activity_date: manual.experience.activity_date,
    p_organization: manual.experience.organization,
    p_description: manual.experience.description,
    p_evidence_type: manual.experience.evidence_type,
  }), '경험 확정');
  assert(confirmed.points_awarded > 0);
  const updated = ok(await client.rpc('update_confirmed_experience', {
    p_experience_id: manual.experience.id,
    p_expected_version: confirmed.experience.version,
    p_title: '로컬 API 통합 검증 완료',
    p_category: 'project',
    p_activity_type: 'project',
    p_activity_date: manual.experience.activity_date,
    p_organization: 'Campus Quest',
    p_description: '실제 Auth, RLS, RPC와 점수 계산을 함께 검증했습니다.',
    p_evidence_type: 'text_only',
  }), '확정 경험 수정');

  const publicationStatuses = ok(
    await client.rpc('list_my_experience_publication_statuses'),
    '공개 상태 조회',
  );
  const publication = publicationStatuses.find((row) =>
    row.experience_id === manual.experience.id
  );
  assert(publication?.staged_snapshot_id, '최신 버전의 공개 대기본이 있어야 합니다.');
  assert.equal(publication.staged_source_experience_version, updated.experience.version);
  assert.equal(publication.staged_review_status, 'review_required');

  const privateSnapshot = ok(await otherClient
    .from('experience_public_snapshots')
    .select('id,publication_state,visibility')
    .eq('id', publication.staged_snapshot_id), '타 계정 비공개 조회');
  assert.equal(privateSnapshot.length, 0);

  const forbiddenUpdate = await otherClient.rpc('update_confirmed_experience', {
    p_experience_id: manual.experience.id,
    p_expected_version: updated.experience.version,
    p_title: '타인 수정 시도',
    p_category: 'project',
    p_activity_type: 'project',
    p_activity_date: manual.experience.activity_date,
    p_organization: '권한 없음',
    p_description: '다른 사용자는 수정할 수 없어야 합니다.',
    p_evidence_type: 'text_only',
  });
  assert.match(forbiddenUpdate.error?.message ?? '', /EXPERIENCE_NOT_FOUND/);
  const forbiddenPublish = await otherClient.rpc('publish_experience_snapshot', {
    p_snapshot_id: publication.staged_snapshot_id,
    p_expected_experience_version: updated.experience.version,
    p_visibility: 'public',
    p_crew_id: null,
    p_acknowledge_sensitive: true,
  });
  assert.match(forbiddenPublish.error?.message ?? '', /SNAPSHOT_NOT_FOUND/);
  const forbiddenWithdraw = await otherClient.rpc('withdraw_experience_publication', {
    p_experience_id: manual.experience.id,
    p_expected_version: updated.experience.version,
  });
  assert.match(forbiddenWithdraw.error?.message ?? '', /EXPERIENCE_NOT_FOUND/);

  const unacknowledgedPublish = await client.rpc('publish_experience_snapshot', {
    p_snapshot_id: publication.staged_snapshot_id,
    p_expected_experience_version: updated.experience.version,
    p_visibility: 'public',
    p_crew_id: null,
    p_acknowledge_sensitive: false,
  });
  assert.match(
    unacknowledgedPublish.error?.message ?? '',
    /PUBLICATION_REVIEW_REQUIRED/,
  );
  const published = ok(await client.rpc('publish_experience_snapshot', {
    p_snapshot_id: publication.staged_snapshot_id,
    p_expected_experience_version: updated.experience.version,
    p_visibility: 'public',
    p_crew_id: null,
    p_acknowledge_sensitive: true,
  }), '경험 공개');
  assert.equal(published.ok, true);

  const publicSnapshot = ok(await otherClient
    .from('experience_public_snapshots')
    .select('id,publication_state,visibility')
    .eq('id', publication.staged_snapshot_id), '공개 경험 외부 조회');
  assert.equal(publicSnapshot.length, 1);
  assert.equal(publicSnapshot[0].publication_state, 'published');
  assert.equal(publicSnapshot[0].visibility, 'public');

  const openSharer = ok(await client
    .from('achievement_progress')
    .select('progress_value,current_tier,first_unlocked_at')
    .eq('achievement_id', 'open_sharer')
    .single(), 'OPEN SHARER 확인');
  assert.equal(openSharer.progress_value, 1);
  assert.equal(openSharer.current_tier, 'silver');
  assert(openSharer.first_unlocked_at);

  const withdrawn = ok(await client.rpc('withdraw_experience_publication', {
    p_experience_id: manual.experience.id,
    p_expected_version: published.experience_version,
  }), '경험 공개 철회');
  const withdrawnSnapshot = ok(await otherClient
    .from('experience_public_snapshots')
    .select('id,publication_state,visibility')
    .eq('id', publication.staged_snapshot_id), '철회 후 외부 조회');
  assert.equal(withdrawnSnapshot.length, 0);

  const crew = ok(await client.rpc('create_crew', {
    p_name: 'E2E Crew',
    p_description: '로컬 통합 검증 크루',
    p_visibility: 'public',
    p_capacity: 4,
    p_tags: ['테스트', 'API'],
    p_next_activity: '다음 주 API 회고',
  }), '크루 생성');
  const crews = ok(await client.rpc('list_crews'), '크루 조회');
  assert(crews.some((row) => row.id === crew.crew.id && row.joined));

  const goal = ok(await client.rpc('create_goal', {
    p_title: '배포 전 계약 확인',
    p_category: 'project',
    p_target_date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    p_required: [{ label: 'E2E 실행', source: 'personal' }],
    p_optional: [{ label: '브라우저 확인', source: 'personal' }],
  }), '목표 생성');
  const items = ok(await client
    .from('user_goal_items')
    .select('id,goal_id,done')
    .eq('goal_id', goal.goal_id)
    .order('sort_order'), '목표 조회');
  assert.equal(items.length, 2);
  const toggled = ok(await client.rpc('toggle_goal_item', {
    p_goal_id: goal.goal_id,
    p_item_id: items[0].id,
  }), '목표 체크');
  assert.equal(toggled.done, true);

  const rankings = ok(await client.rpc('list_personal_rankings', { p_limit: 15 }), '랭킹 조회');
  assert(rankings.some((row) => row.id === userId && row.is_current));
  const crewRankings = ok(
    await client.rpc('list_crew_rankings', { p_limit: 15 }),
    '크루 랭킹 조회',
  );
  const crewRanking = crewRankings.find((row) => row.crew_id === crew.crew.id);
  assert(crewRanking, '생성한 크루가 크루 랭킹에 있어야 합니다.');
  assert.equal(crewRanking.crew_rank, 1);
  assert.equal(crewRanking.member_count, 1);
  assert.equal(crewRanking.completed_experience_count, 1);
  assert(crewRanking.crew_score > 0);
  assert.equal(crewRanking.is_joined, true);

  ok(await client.rpc('trash_experience', {
    p_experience_id: manual.experience.id,
    p_expected_version: withdrawn.version,
  }), '경험 휴지통');

  console.log(
    `local-api-e2e: Auth/RLS/RPC/Storage/Publication${process.env.CQ_CHECK_EDGE_FAILURE === '1' ? '/Edge' : ''} 검증 통과`,
  );
} finally {
  if (storageKeys.length) {
    await admin.storage.from('experience-files').remove(storageKeys);
  }
  if (userId) await admin.auth.admin.deleteUser(userId);
  if (otherUserId) await admin.auth.admin.deleteUser(otherUserId);
}
