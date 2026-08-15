import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.CQ_SUPABASE_URL;
const anonKey = process.env.CQ_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.CQ_SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !anonKey || !serviceRoleKey) {
  throw new Error('CQ_SUPABASE_URL, CQ_SUPABASE_ANON_KEY, CQ_SUPABASE_SERVICE_ROLE_KEY가 필요합니다.');
}

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

function firstInteger(locator: Locator) {
  return locator.textContent().then((value) => {
    const match = value?.match(/\d+/);
    if (!match) throw new Error(`숫자를 찾지 못했습니다: ${value ?? ''}`);
    return Number(match[0]);
  });
}

async function findUserIdByEmail(
  admin: ReturnType<typeof createClient>,
  email: string,
) {
  let userId = '';
  await expect.poll(async () => {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1_000 });
    if (error) throw error;
    userId = data.users.find((user) => user.email === email)?.id ?? '';
    return userId;
  }, { timeout: 15_000 }).not.toBe('');
  return userId;
}

async function navigateFromSidebar(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name, exact: true })
    .click();
}

test('release flow keeps server state, publication, achievements, rankings, and account boundaries aligned', async ({ page }) => {
  test.setTimeout(120_000);

  const admin = createClient(supabaseUrl, serviceRoleKey, clientOptions);
  const ownerClient = createClient(supabaseUrl, anonKey, clientOptions);
  const otherClient = createClient(supabaseUrl, anonKey, clientOptions);
  const suffix = randomUUID();
  const email = `cq-browser-${suffix}@example.com`;
  const otherEmail = `cq-browser-other-${suffix}@example.com`;
  const password = `Cq-${randomUUID()}!`;
  const otherPassword = `Cq-${randomUUID()}!`;
  const experienceTitle = `브라우저 출시 검증 ${suffix.slice(0, 8)}`;
  const crewName = `브라우저 크루 ${suffix.slice(0, 8)}`;
  let ownerId = '';
  let otherId = '';

  try {
    await page.goto('/');
    await page.getByRole('button', { name: /회원가입/ }).click();

    await page.getByPlaceholder('홍길동').fill('브라우저 사용자');
    await page.getByPlaceholder('name@university.ac.kr').fill(email);
    await page.getByPlaceholder('20260001').fill('20268888');
    await page.getByPlaceholder('캠퍼스대학교').fill('Campus Quest 대학교');
    await page.getByPlaceholder('예: UX 디자인, 데이터 분석, 공기업').fill('출시 검증');
    await page.getByPlaceholder('8자 이상 입력').fill(password);
    await page.getByPlaceholder('비밀번호 다시 입력').fill(password);
    await page.getByRole('button', { name: /가입하고 시작하기/ }).click();
    await expect(page.getByRole('status')).toContainText('인증 메일을 보냈습니다.');

    ownerId = await findUserIdByEmail(admin, email);
    const confirmed = await admin.auth.admin.updateUserById(ownerId, { email_confirm: true });
    expect(confirmed.error, '회원가입 계정 이메일 확인').toBeNull();

    const otherCreated = await admin.auth.admin.createUser({
      email: otherEmail,
      password: otherPassword,
      email_confirm: true,
      user_metadata: {
        nickname: '브라우저 다른 사용자',
        grade: '2',
        student_id: '20267777',
        study_ratio: '50',
        university: 'Campus Quest 대학교',
      },
    });
    expect(otherCreated.error, '다른 사용자 생성').toBeNull();
    otherId = otherCreated.data.user?.id ?? '';
    expect(otherId).not.toBe('');

    await page.getByRole('button', { name: /이미 계정이 있나요/ }).click();
    await page.getByPlaceholder('name@university.ac.kr').fill(email);
    await page.getByPlaceholder('비밀번호 입력').fill(password);
    await page.getByRole('button', { name: '로그인', exact: true }).click();

    const onboarding = page.getByRole('dialog', { name: 'CQ 시작하기' });
    await expect(onboarding).toBeVisible();
    const onboardingProgress = onboarding.locator('.onboarding-progress');
    await expect(onboardingProgress).toHaveAttribute('aria-label', '1/3 단계');
    await onboarding.getByRole('button', { name: '다음', exact: true }).click();
    await expect(onboardingProgress).toHaveAttribute('aria-label', '2/3 단계');
    await onboarding.getByRole('button', { name: '다음', exact: true }).click();
    await expect(onboardingProgress).toHaveAttribute('aria-label', '3/3 단계');
    await onboarding.getByRole('button', { name: '시작하기', exact: true }).click();
    await expect(onboarding).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
    await expect(onboarding).toBeHidden();
    await expect(page.getByText('브라우저 사용자', { exact: true }).first()).toBeVisible();

    const ownerSignIn = await ownerClient.auth.signInWithPassword({ email, password });
    const otherSignIn = await otherClient.auth.signInWithPassword({
      email: otherEmail,
      password: otherPassword,
    });
    expect(ownerSignIn.error, '소유자 API 로그인').toBeNull();
    expect(otherSignIn.error, '다른 사용자 API 로그인').toBeNull();

    await navigateFromSidebar(page, '아카이브');
    await page.getByRole('button', { name: '기록', exact: true }).click();
    await page.getByRole('button', { name: /기록 추가/ }).click();
    await page.getByPlaceholder('경험의 제목을 입력하세요').fill(experienceTitle);
    await page.getByLabel('분류').selectOption('project');
    await page.getByPlaceholder('무엇을 했고 무엇을 배웠는지 자유롭게 기록하세요.').fill(
      '회원가입부터 공개 철회까지 실제 브라우저 출시 흐름을 검증했습니다.',
    );
    await page.getByRole('button', { name: '기록 저장', exact: true }).click();

    let experience: { id: string; version: number; visibility: string } | null = null;
    await expect.poll(async () => {
      const result = await ownerClient
        .from('experiences')
        .select('id,version,visibility')
        .eq('title', experienceTitle)
        .single();
      if (result.error) return '';
      experience = result.data;
      return result.data.visibility;
    }, { timeout: 15_000 }).toBe('private');
    if (!experience) throw new Error('생성한 경험을 찾지 못했습니다.');

    let snapshotId = '';
    await expect.poll(async () => {
      const result = await ownerClient.rpc('list_my_experience_publication_statuses');
      if (result.error) throw result.error;
      const status = (result.data as Array<{
        experience_id: string;
        staged_snapshot_id: string | null;
      }>).find((row) => row.experience_id === experience!.id);
      snapshotId = status?.staged_snapshot_id ?? '';
      return snapshotId;
    }).not.toBe('');

    const privateOwnerOnly = await otherClient
      .from('experiences')
      .select('id')
      .eq('id', experience.id);
    expect(privateOwnerOnly.error).toBeNull();
    expect(privateOwnerOnly.data).toEqual([]);
    const privateSnapshots = await otherClient
      .from('experience_public_snapshots')
      .select('id')
      .eq('id', snapshotId);
    expect(privateSnapshots.error).toBeNull();
    expect(privateSnapshots.data).toEqual([]);

    await page.getByRole('button', { name: '저장소', exact: true }).click();
    await page.getByRole('button').filter({ hasText: experienceTitle }).click();
    const publication = page.locator('.archive-publication');
    await expect(publication).toHaveAttribute('data-visibility', 'private');
    await publication.getByRole('checkbox').check();
    await publication.getByRole('button', { name: '경험 공개', exact: true }).click();
    await expect(publication).toHaveAttribute('data-visibility', 'public');
    await expect(publication.getByText('전체 공개', { exact: true })).toBeVisible();

    await expect.poll(async () => {
      const result = await otherClient
        .from('experience_public_snapshots')
        .select('id')
        .eq('id', snapshotId);
      if (result.error) throw result.error;
      return result.data.length;
    }).toBe(1);

    await navigateFromSidebar(page, '홈');
    const homeCount = await firstInteger(page.locator('[data-achievement-count="home"]'));
    await navigateFromSidebar(page, '업적');
    const achievementCount = await firstInteger(
      page.locator('[data-achievement-count="achievements"]'),
    );
    const openSharer = page.locator('article.achievement-badge').filter({
      has: page.getByRole('heading', { name: 'OPEN SHARER', exact: true }),
    });
    await expect(openSharer).toHaveClass(/is-earned/);
    await page.getByRole('button', { name: '랭킹', exact: true }).click();
    const rankingCount = await firstInteger(page.locator('[data-achievement-count="ranking"]'));
    expect({ homeCount, achievementCount, rankingCount }).toEqual({
      homeCount: achievementCount,
      achievementCount,
      rankingCount: achievementCount,
    });

    const createdCrew = await ownerClient.rpc('create_crew', {
      p_name: crewName,
      p_description: '크루 랭킹 브라우저 검증',
      p_visibility: 'public',
      p_capacity: 4,
      p_tags: ['E2E'],
      p_next_activity: '출시 검증 회고',
    });
    expect(createdCrew.error, '크루 생성').toBeNull();
    const crewId = (createdCrew.data as { crew?: { id?: string } } | null)?.crew?.id;
    expect(crewId).toBeTruthy();
    const joinedCrew = await otherClient.rpc('toggle_crew_membership', { p_crew_id: crewId });
    expect(joinedCrew.error, '다른 사용자 크루 참여').toBeNull();

    await page.reload();
    await navigateFromSidebar(page, '업적');
    const reloadedOpenSharer = page.locator('article.achievement-badge').filter({
      has: page.getByRole('heading', { name: 'OPEN SHARER', exact: true }),
    });
    await expect(reloadedOpenSharer).toHaveClass(/is-earned/);
    const reloadedAchievementCount = await firstInteger(
      page.locator('[data-achievement-count="achievements"]'),
    );
    expect(reloadedAchievementCount).toBe(achievementCount);
    await page.getByRole('button', { name: '랭킹', exact: true }).click();
    const reloadedRankingCount = await firstInteger(
      page.locator('[data-achievement-count="ranking"]'),
    );
    expect(reloadedRankingCount).toBe(achievementCount);
    await expect(page.locator('table[data-ranking-kind="personal"]')).toBeVisible();
    await expect(page.locator('table[data-ranking-kind="personal"] th')).toContainText([
      '순위', '이름', '활동 점수', '업적', '기록', '집계',
    ]);
    await page.getByRole('tab', { name: '크루 랭킹', exact: true }).click();
    const crewTable = page.locator('table[data-ranking-kind="crew"]');
    await expect(crewTable).toBeVisible();
    await expect(page.locator('table[data-ranking-kind="personal"]')).toHaveCount(0);
    await expect(crewTable.locator('th')).toContainText([
      '순위', '크루', '크루 점수', '구성원', '완료 경험', '참여',
    ]);
    await expect(crewTable.locator('th', { hasText: '활동 점수' })).toHaveCount(0);
    await expect(crewTable.locator('th', { hasText: '업적' })).toHaveCount(0);
    const crewRow = crewTable.locator('tr').filter({ hasText: crewName });
    await expect(crewRow).toContainText('2명');
    await expect(crewRow).toContainText('1개');

    await navigateFromSidebar(page, '아카이브');
    await page.getByRole('button', { name: '저장소', exact: true }).click();
    await page.getByRole('button').filter({ hasText: experienceTitle }).click();
    await publication.getByRole('button', { name: '공개 철회', exact: true }).click();
    await expect(publication).toHaveAttribute('data-visibility', 'private');

    await expect.poll(async () => {
      const result = await otherClient
        .from('experience_public_snapshots')
        .select('id')
        .eq('id', snapshotId);
      if (result.error) throw result.error;
      return result.data.length;
    }).toBe(0);

    const latest = await ownerClient
      .from('experiences')
      .select('version')
      .eq('id', experience.id)
      .single();
    expect(latest.error).toBeNull();
    const forbiddenUpdate = await otherClient.rpc('update_confirmed_experience', {
      p_experience_id: experience.id,
      p_expected_version: latest.data!.version,
      p_title: '타인 수정 시도',
      p_category: 'project',
      p_activity_type: 'project',
      p_activity_date: new Date().toISOString().slice(0, 10),
      p_organization: null,
      p_description: '다른 계정은 수정할 수 없어야 합니다.',
      p_evidence_type: 'text_only',
    });
    expect(forbiddenUpdate.error?.message ?? '').toMatch(/EXPERIENCE_NOT_FOUND/);
    const forbiddenWithdraw = await otherClient.rpc('withdraw_experience_publication', {
      p_experience_id: experience.id,
      p_expected_version: latest.data!.version,
    });
    expect(forbiddenWithdraw.error?.message ?? '').toMatch(/EXPERIENCE_NOT_FOUND/);
  } finally {
    if (!ownerId) ownerId = await findUserIdByEmail(admin, email).catch(() => '');
    if (ownerId) await admin.auth.admin.deleteUser(ownerId);
    if (otherId) await admin.auth.admin.deleteUser(otherId);
  }
});
