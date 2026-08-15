import { requireSupabase } from '../lib/supabase';
import type {
  AchievementProgressRecord,
  ActivityCategory,
  ActivityType,
  CandidateExperience,
  Crew,
  CrewRankingEntry,
  ConfirmExperienceInput,
  DraftAttachmentInput,
  DraftInput,
  EvidenceType,
  ExperienceCard,
  Goal,
  PersonalRankingEntry,
  ReservedUpload,
  UserProfile,
  UserProgress,
} from '../types';

export const MAX_EXPERIENCE_FILES = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type ExperienceUploadRetryContext = {
  experienceId: string;
  pending: Array<{ upload: ReservedUpload; file: File }>;
};

type DraftResponse = {
  ok: true;
  experience: { id: string; status: 'draft'; version: number };
  uploads: ReservedUpload[];
};

type OrganizeCandidateResponse = {
  ok: true;
  request_id: string;
  mode: 'ai';
  experience_id: string;
  version: number;
  status: 'candidate';
  candidate: CandidateExperience;
};

type OrganizePendingResponse = {
  ok: true;
  request_id: string;
  job_id: string;
  mode: 'ai';
  experience_id: string;
  status: string;
  retry_after_ms?: number;
};

type OrganizeResponse = OrganizeCandidateResponse | OrganizePendingResponse;

type ConfirmResponse = {
  ok: true;
  experience: Record<string, unknown>;
  points_awarded: number;
  user_progress: UserProgress;
  achievement_deltas: Array<Record<string, unknown>>;
};

export class CampusQuestApiError extends Error {
  constructor(
    message: string,
    readonly code = 'UNKNOWN',
    readonly experienceId?: string,
    readonly retryable = false,
    readonly uploadRetryContext?: ExperienceUploadRetryContext,
  ) {
    super(message);
    this.name = 'CampusQuestApiError';
  }
}

function assertFiles(files: File[]) {
  if (files.length > MAX_EXPERIENCE_FILES) {
    throw new CampusQuestApiError('이미지는 최대 3개까지 첨부할 수 있습니다.', 'TOO_MANY_FILES');
  }
  let total = 0;
  for (const file of files) {
    if (!ALLOWED_MIME.has(file.type)) {
      throw new CampusQuestApiError('JPG, PNG, WEBP 이미지만 첨부할 수 있습니다.', 'UNSUPPORTED_FILE');
    }
    if (file.size < 1 || file.size > MAX_FILE_BYTES) {
      throw new CampusQuestApiError('이미지 한 개는 5MiB 이하여야 합니다.', 'FILE_TOO_LARGE');
    }
    total += file.size;
  }
  if (total > MAX_TOTAL_BYTES) {
    throw new CampusQuestApiError('첨부 이미지의 전체 용량은 10MiB 이하여야 합니다.', 'FILES_TOO_LARGE');
  }
}

const rpcMessages: Record<string, string> = {
  AUTH_REQUIRED: '로그인이 필요합니다.',
  SOURCE_TEXT_TOO_LONG: '기록은 2,000자 이하여야 합니다.',
  EMPTY_EVIDENCE: '기록이나 이미지를 한 개 이상 입력해주세요.',
  TOO_MANY_ATTACHMENTS: '이미지는 최대 3개까지 첨부할 수 있습니다.',
  FILE_TOO_LARGE: '이미지 한 개는 5MiB 이하여야 합니다.',
  ATTACHMENTS_TOO_LARGE: '첨부 이미지의 전체 용량은 10MiB 이하여야 합니다.',
  INVALID_ATTACHMENT: 'JPG, PNG, WEBP 이미지만 첨부할 수 있습니다.',
  EXPERIENCE_NOT_FOUND: '경험을 찾을 수 없습니다.',
  VERSION_CONFLICT: '다른 화면에서 경험이 변경됐습니다. 새로고침 후 다시 확인해주세요.',
  INVALID_STATE: '현재 상태에서는 이 작업을 할 수 없습니다.',
  INVALID_CONFIRMATION: '확정할 경험의 필수 항목을 확인해주세요.',
  INVALID_MANUAL_EXPERIENCE: '수동 기록의 필수 항목을 확인해주세요.',
  INVALID_PROFILE: '프로필 입력값을 확인해주세요.',
  INVALID_CREW: '크루 입력값을 확인해주세요.',
  CREW_NOT_FOUND: '크루를 찾을 수 없습니다.',
  OWNER_CANNOT_LEAVE: '크루장은 크루를 탈퇴할 수 없습니다.',
  PRIVATE_CREW: '비공개 크루에는 초대 없이 참여할 수 없습니다.',
  CREW_FULL: '크루 정원이 가득 찼습니다.',
  INVALID_GOAL: '목표 입력값을 확인해주세요.',
  INVALID_GOAL_ITEM: '체크리스트 입력값을 확인해주세요.',
  GOAL_ITEM_NOT_FOUND: '체크리스트 항목을 찾을 수 없습니다.',
  INVALID_EXPERIENCE: '경험 기록의 필수 항목을 확인해주세요.',
  SNAPSHOT_NOT_FOUND: '공개할 최신 경험 버전을 찾지 못했습니다. 새로고침 후 다시 시도해주세요.',
  PUBLICATION_REVIEW_REQUIRED: '공개 전 개인정보 포함 여부를 확인하고 동의해주세요.',
  INVALID_PUBLICATION: '공개 설정을 확인해주세요.',
};

const ORGANIZE_PRODUCT = 'basic';
const PRECISION_PRODUCT_ENABLED = import.meta.env.VITE_ENABLE_PRECISION_PRODUCT === 'true';
const MAX_ORGANIZE_POLLS = 8;
const ORGANIZE_REQUEST_PREFIX = 'cq-organize-request-v1';
const volatileRequestIds = new Map<string, string>();
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function organizeRequestKey(experienceId: string, productKey: string) {
  return `${ORGANIZE_REQUEST_PREFIX}:${experienceId}:${productKey}`;
}

function stableOrganizeRequestId(experienceId: string, productKey: string) {
  const key = organizeRequestKey(experienceId, productKey);
  try {
    const stored = window.localStorage.getItem(key);
    if (stored && UUID_PATTERN.test(stored)) return stored;
    const requestId = crypto.randomUUID();
    window.localStorage.setItem(key, requestId);
    return requestId;
  } catch {
    const stored = volatileRequestIds.get(key);
    if (stored) return stored;
    const requestId = crypto.randomUUID();
    volatileRequestIds.set(key, requestId);
    return requestId;
  }
}

function clearOrganizeRequestId(experienceId: string, productKey: string) {
  const key = organizeRequestKey(experienceId, productKey);
  volatileRequestIds.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // 메모리 fallback은 위에서 이미 제거했습니다.
  }
}

function wait(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function rpcError(error: { message: string; code?: string } | null, fallback: string) {
  if (!error) return;
  const normalized = Object.keys(rpcMessages).find((code) =>
    error.message.toUpperCase().includes(code)
  );
  throw new CampusQuestApiError(
    normalized ? rpcMessages[normalized] : fallback,
    normalized ?? error.code ?? 'RPC_ERROR',
  );
}

export async function createExperienceDraft(
  sourceText: string,
  files: File[],
): Promise<DraftResponse> {
  const normalized = sourceText.replace(/\r\n?/g, '\n').trim();
  if (normalized.length > 2000) {
    throw new CampusQuestApiError('기록은 2,000자 이하여야 합니다.', 'TEXT_TOO_LONG');
  }
  assertFiles(files);
  if (!normalized && files.length === 0) {
    throw new CampusQuestApiError('기록이나 이미지를 한 개 이상 입력해주세요.', 'EMPTY_EVIDENCE');
  }
  const attachments: DraftAttachmentInput[] = files.map((file) => ({
    file_name: file.name,
    mime: file.type as DraftAttachmentInput['mime'],
    size: file.size,
  }));
  const { data, error } = await requireSupabase().rpc('create_experience_draft', {
    p_source_text: normalized,
    p_attachments: attachments,
  });
  rpcError(error, '경험 초안을 만들지 못했습니다.');
  const response = data as DraftResponse;
  if (
    !response?.ok || !response.experience?.id || !Array.isArray(response.uploads) ||
    response.uploads.length !== files.length || response.uploads.some((upload) =>
      !upload?.attachment_id || !upload.storage_key
    )
  ) {
    throw new CampusQuestApiError('업로드 예약 결과가 올바르지 않습니다.', 'INVALID_DRAFT_RESPONSE');
  }
  return response;
}

export async function uploadExperienceAttachment(
  upload: ReservedUpload,
  file: File,
) {
  const bucket = requireSupabase().storage.from('experience-files');
  const { error } = await bucket.upload(upload.storage_key, await file.arrayBuffer(), {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });
  if (!error) return;

  const duplicate = error.status === 409 && (
    error.statusCode === 'Duplicate' || /already exists|duplicate/i.test(error.message)
  );
  if (duplicate) {
    const { data: existing, error: infoError } = await bucket.info(upload.storage_key);
    if (!infoError && existing.size === file.size && existing.contentType === file.type) {
      return;
    }
  }

  throw new CampusQuestApiError(error.message, 'UPLOAD_FAILED');
}

export async function organizeExperience(
  experienceId: string,
  productKey: 'basic' | 'precision' = ORGANIZE_PRODUCT,
) {
  if (productKey === 'precision' && !PRECISION_PRODUCT_ENABLED) {
    throw new CampusQuestApiError(
      '정밀 분석 상품은 현재 출시 버전에서 제공하지 않습니다.',
      'FEATURE_NOT_AVAILABLE',
      experienceId,
    );
  }
  const clientRequestId = stableOrganizeRequestId(experienceId, productKey);
  for (let attempt = 0; attempt < MAX_ORGANIZE_POLLS; attempt += 1) {
    const { data, error } = await requireSupabase().functions.invoke<OrganizeResponse>(
      'organize-experience',
      {
        body: {
          experience_id: experienceId,
          client_request_id: clientRequestId,
          product_key: productKey,
        },
      },
    );
    if (error) {
      const context = 'context' in error ? error.context : undefined;
      let code = 'ORGANIZE_FAILED';
      let message = error.message;
      let retryable = false;
      let status = '';
      if (context instanceof Response) {
        try {
          const body = await context.clone().json() as {
            status?: string;
            error?: { code?: string; message?: string; retryable?: boolean };
          };
          code = body.error?.code ?? code;
          message = body.error?.message ?? message;
          retryable = body.error?.retryable ?? false;
          status = body.status ?? '';
        } catch {
          // Supabase 기본 오류 메시지를 사용합니다.
        }
      }
      if (
        ['failed', 'cancelled', 'expired'].includes(status) ||
        code === 'IDEMPOTENCY_KEY_REUSED'
      ) {
        clearOrganizeRequestId(experienceId, productKey);
      }
      throw new CampusQuestApiError(message, code, experienceId, retryable);
    }
    if (
      data?.ok && data.status === 'candidate' && 'candidate' in data &&
      data.request_id === clientRequestId &&
      data.experience_id === experienceId &&
      Number.isInteger(data.version) && data.version > 0 &&
      data.candidate?.status === 'candidate' &&
      data.candidate.id === experienceId
    ) {
      clearOrganizeRequestId(experienceId, productKey);
      return {
        ...data.candidate,
        version: data.version,
      };
    }
    if (
      !data?.ok || data.request_id !== clientRequestId ||
      data.experience_id !== experienceId ||
      !['queued', 'processing', 'result_persistence_pending',
        'candidate_persistence_pending', 'settlement_pending',
        'failure_pending'].includes(data.status)
    ) {
      throw new CampusQuestApiError(
        'AI 정리 상태 응답이 올바르지 않습니다.',
        'INVALID_ORGANIZE_RESPONSE',
        experienceId,
      );
    }
    if (attempt === MAX_ORGANIZE_POLLS - 1) {
      throw new CampusQuestApiError(
        'AI 정리가 계속 진행 중입니다. 잠시 후 다시 시도해주세요.',
        'ANALYSIS_PENDING',
        experienceId,
        true,
      );
    }
    const retryAfter = 'retry_after_ms' in data && typeof data.retry_after_ms === 'number'
      ? Math.min(2_000, Math.max(250, data.retry_after_ms))
      : 750;
    await wait(retryAfter);
  }
  throw new CampusQuestApiError(
    'AI 정리가 계속 진행 중입니다. 잠시 후 다시 시도해주세요.',
    'ANALYSIS_PENDING',
    experienceId,
    true,
  );
}

async function uploadPendingAndOrganize(context: ExperienceUploadRetryContext) {
  const results = await Promise.allSettled(
    context.pending.map(({ upload, file }) => uploadExperienceAttachment(upload, file)),
  );
  const pending = context.pending.filter((_, index) => results[index].status === 'rejected');
  if (pending.length > 0) {
    const firstFailure = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    throw new CampusQuestApiError(
      '일부 파일을 업로드하지 못했습니다. 실패한 파일만 다시 시도해주세요.',
      firstFailure?.reason instanceof CampusQuestApiError
        ? firstFailure.reason.code
        : 'UPLOAD_FAILED',
      context.experienceId,
      false,
      { experienceId: context.experienceId, pending },
    );
  }
  return organizeExperience(context.experienceId);
}

export async function createAndOrganizeExperience(input: DraftInput) {
  const draft = await createExperienceDraft(input.sourceText, input.files);
  return uploadPendingAndOrganize({
    experienceId: draft.experience.id,
    pending: draft.uploads.map((upload, index) => ({ upload, file: input.files[index] })),
  });
}

export async function retryExperienceUploads(context: ExperienceUploadRetryContext) {
  return uploadPendingAndOrganize(context);
}

export async function getExperienceDetail(experienceId: string) {
  const { data, error } = await requireSupabase()
    .from('experiences')
    .select(`
      id,title,category,activity_type,activity_date,organization,description,
      evidence_type,confidence,needs_confirmation,status,version,created_at,
      experience_attachments(id,original_name,storage_key,status,sort_order)
    `)
    .eq('id', experienceId)
    .single();
  rpcError(error, '경험 상세를 불러오지 못했습니다.');
  if (!data) {
    throw new CampusQuestApiError('경험 상세 응답이 올바르지 않습니다.', 'INVALID_DETAIL_RESPONSE');
  }
  const { experience_attachments: attachments, ...experience } = data;
  return { ...experience, attachments: attachments ?? [] } as CandidateExperience;
}

export async function discardExperienceDraft(experienceId: string) {
  const { error } = await requireSupabase().rpc('discard_experience_draft', {
    p_experience_id: experienceId,
  });
  rpcError(error, '경험 초안을 버리지 못했습니다.');
}

export async function confirmExperience(input: ConfirmExperienceInput) {
  const { data, error } = await requireSupabase().rpc('confirm_experience', {
    p_experience_id: input.experienceId,
    p_expected_version: input.expectedVersion,
    p_title: input.title,
    p_category: input.category,
    p_activity_type: input.activityType,
    p_activity_date: input.activityDate || null,
    p_organization: input.organization?.trim() || null,
    p_description: input.description,
    p_evidence_type: input.evidenceType,
  });
  rpcError(error, '경험을 확정하지 못했습니다.');
  const response = data as ConfirmResponse;
  if (
    !response?.ok || !response.experience ||
    typeof response.points_awarded !== 'number' || !response.user_progress ||
    !Array.isArray(response.achievement_deltas)
  ) {
    throw new CampusQuestApiError('경험 확정 응답이 올바르지 않습니다.', 'INVALID_CONFIRM_RESPONSE');
  }
  return response;
}

export async function listArchiveExperiences(): Promise<ExperienceCard[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('experiences')
    .select(`
      id,title,category,activity_type,activity_date,organization,description,
      evidence_type,confidence,needs_confirmation,status,version,visibility,
      lifecycle_state,created_at,
      experience_attachments(
        id,original_name,storage_key,declared_mime,declared_size,status,sort_order
      )
    `)
    .eq('status', 'confirmed')
    .eq('lifecycle_state', 'active')
    .order('created_at', { ascending: false });
  rpcError(error, '아카이브를 불러오지 못했습니다.');
  const rows = data ?? [];
  const ids = rows.map((row) => row.id);
  const points = new Map<string, number>();
  const publicationByExperience = new Map<string, {
    staged_snapshot_id: string | null;
    staged_source_experience_version: number | null;
    staged_review_status: 'clear' | 'review_required' | 'blocked' | null;
    staged_sensitivity_labels: string[] | null;
    published_snapshot_id: string | null;
    published_at: string | null;
  }>();
  if (ids.length > 0) {
    const { data: events, error: scoreError } = await client
      .from('score_events')
      .select('experience_id,points')
      .in('experience_id', ids);
    rpcError(scoreError, '경험 점수를 불러오지 못했습니다.');
    for (const event of events ?? []) {
      points.set(event.experience_id, (points.get(event.experience_id) ?? 0) + event.points);
    }

    const { data: publicationRows, error: publicationError } = await client.rpc(
      'list_my_experience_publication_statuses',
    );
    rpcError(publicationError, '경험 공개 상태를 불러오지 못했습니다.');
    for (const publication of (publicationRows ?? []) as Array<{
      experience_id: string;
      staged_snapshot_id: string | null;
      staged_source_experience_version: number | null;
      staged_review_status: 'clear' | 'review_required' | 'blocked' | null;
      staged_sensitivity_labels: string[] | null;
      published_snapshot_id: string | null;
      published_at: string | null;
    }>) {
      publicationByExperience.set(publication.experience_id, publication);
    }
  }

  return rows.map((row) => {
    const attachments = (row.experience_attachments ?? []) as Array<{
      id: string;
      original_name: string;
      storage_key: string;
      declared_mime: string;
      declared_size: number;
      status: string;
    }>;
    const category = row.category as ActivityCategory;
    const description = row.description ?? '';
    const publication = publicationByExperience.get(row.id);
    return {
      id: row.id,
      title: row.title ?? '제목 확인 필요',
      category,
      date: row.activity_date ?? row.created_at.slice(0, 10),
      summary: description.slice(0, 160),
      detail: description,
      evidenceName: attachments[0]?.original_name,
      points: points.get(row.id) ?? 0,
      visibility: row.visibility === 'public' ? 'public' : 'private',
      accent: category === 'play' ? 'orange' : category === 'career' ? 'green' : 'blue',
      createdAt: row.created_at,
      activityType: row.activity_type as ActivityType,
      evidenceType: row.evidence_type as EvidenceType,
      status: row.status,
      version: row.version,
      organization: row.organization ?? undefined,
      confidence: row.confidence ?? undefined,
      needsConfirmation: row.needs_confirmation,
      attachments: attachments
        .filter((attachment) => attachment.status !== 'deleted')
        .map((attachment) => ({
          id: attachment.id,
          originalName: attachment.original_name,
          storageKey: attachment.storage_key,
          mime: attachment.declared_mime,
          size: attachment.declared_size,
        })),
      publication: publication
        ? {
            stagedSnapshotId: publication.staged_snapshot_id ?? undefined,
            stagedSourceVersion: publication.staged_source_experience_version ?? undefined,
            reviewStatus: publication.staged_review_status ?? undefined,
            sensitivityLabels: publication.staged_sensitivity_labels ?? [],
            publishedSnapshotId: publication.published_snapshot_id ?? undefined,
            publishedAt: publication.published_at ?? undefined,
          }
        : undefined,
    } satisfies ExperienceCard;
  });
}

export async function getUserProgress(): Promise<UserProgress | null> {
  const { data, error } = await requireSupabase()
    .from('user_progress')
    .select('*')
    .maybeSingle();
  rpcError(error, '사용자 진행도를 불러오지 못했습니다.');
  return data as UserProgress | null;
}

export async function getAchievementProgress(): Promise<AchievementProgressRecord[]> {
  const { data, error } = await requireSupabase()
    .from('achievement_progress')
    .select(`
      achievement_id,progress_value,target_count,current_tier,next_target,first_unlocked_at,
      achievements(name,description,icon,category)
    `)
    .order('achievement_id');
  rpcError(error, '업적 진행도를 불러오지 못했습니다.');
  return (data ?? []).map((row) => {
    const definition = Array.isArray(row.achievements)
      ? row.achievements[0]
      : row.achievements;
    return {
      achievement_id: row.achievement_id,
      name: definition?.name ?? row.achievement_id,
      description: definition?.description ?? '',
      icon: definition?.icon ?? '✦',
      category: definition?.category ?? 'balance',
      progress_value: row.progress_value,
      target_count: row.target_count,
      current_tier: row.current_tier,
      next_target: row.next_target,
      first_unlocked_at: row.first_unlocked_at,
    } as AchievementProgressRecord;
  });
}

export async function getProfile(): Promise<UserProfile> {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .select(`
      nickname,hobbies,grade,student_id,play_ratio,department,
      career_interest,university,bio,ranking_visible
    `)
    .single();
  rpcError(error, '프로필을 불러오지 못했습니다.');
  if (!data) throw new CampusQuestApiError('프로필 응답이 올바르지 않습니다.', 'INVALID_PROFILE_RESPONSE');

  return {
    nickname: data.nickname ?? 'CampusQuester',
    hobbies: data.hobbies ?? [],
    grade: `${data.grade ?? 1}학년`,
    studentId: data.student_id ?? '',
    studyRatio: 100 - (data.play_ratio ?? 40),
    major: data.department ?? '',
    careerInterest: data.career_interest ?? '',
    university: data.university ?? '',
    bio: data.bio ?? '',
    rankingVisible: data.ranking_visible ?? false,
  };
}

export async function updateProfile(profile: UserProfile) {
  const grade = Number.parseInt(profile.grade, 10);
  const { data, error } = await requireSupabase().rpc('update_my_profile', {
    p_nickname: profile.nickname,
    p_hobbies: profile.hobbies,
    p_grade: grade,
    p_student_id: profile.studentId,
    p_study_ratio: profile.studyRatio,
    p_major: profile.major,
    p_career_interest: profile.careerInterest,
    p_university: profile.university,
    p_bio: profile.bio,
    p_ranking_visible: profile.rankingVisible,
  });
  rpcError(error, '프로필을 저장하지 못했습니다.');
  return data;
}

const activityTypeByCategory: Record<ActivityCategory, ActivityType> = {
  study: 'course',
  play: 'other',
  community: 'club',
  project: 'project',
  career: 'internship',
};

function activityTypeFor(card: Pick<ExperienceCard, 'category' | 'activityType'>) {
  return card.activityType ?? activityTypeByCategory[card.category];
}

function evidenceTypeFor(card: Pick<ExperienceCard, 'evidenceType'>): EvidenceType {
  return card.evidenceType ?? 'text_only';
}

export async function createManualExperience(
  card: Omit<ExperienceCard, 'id' | 'createdAt'>,
) {
  const description = card.detail.trim() || card.summary.trim();
  const { data, error } = await requireSupabase().rpc('create_manual_experience', {
    p_source_text: description,
    p_title: card.title,
    p_category: card.category,
    p_activity_type: activityTypeFor(card),
    p_activity_date: card.date || null,
    p_organization: card.organization?.trim() || null,
    p_description: description,
    p_evidence_type: evidenceTypeFor(card),
  });
  rpcError(error, '수동 경험을 만들지 못했습니다.');
  const candidate = (data as {
    ok?: boolean;
    experience?: { id?: string; version?: number };
  } | null)?.experience;
  if (!candidate?.id || !candidate.version) {
    throw new CampusQuestApiError('수동 경험 응답이 올바르지 않습니다.', 'INVALID_MANUAL_RESPONSE');
  }
  return confirmExperience({
    experienceId: candidate.id,
    expectedVersion: candidate.version,
    title: card.title,
    category: card.category,
    activityType: activityTypeFor(card),
    activityDate: card.date || null,
    organization: card.organization ?? null,
    description,
    evidenceType: evidenceTypeFor(card),
  });
}

export async function updateExperience(card: ExperienceCard) {
  if (!card.version) {
    throw new CampusQuestApiError('경험 버전이 없어 수정할 수 없습니다.', 'MISSING_VERSION');
  }
  const { data, error } = await requireSupabase().rpc('update_confirmed_experience', {
    p_experience_id: card.id,
    p_expected_version: card.version,
    p_title: card.title,
    p_category: card.category,
    p_activity_type: activityTypeFor(card),
    p_activity_date: card.date || null,
    p_organization: card.organization?.trim() || null,
    p_description: card.detail.trim() || card.summary.trim(),
    p_evidence_type: evidenceTypeFor(card),
  });
  rpcError(error, '경험을 수정하지 못했습니다.');
  return data;
}

export async function trashExperience(card: ExperienceCard) {
  if (!card.version) {
    throw new CampusQuestApiError('경험 버전이 없어 삭제할 수 없습니다.', 'MISSING_VERSION');
  }
  const { data, error } = await requireSupabase().rpc('trash_experience', {
    p_experience_id: card.id,
    p_expected_version: card.version,
  });
  rpcError(error, '경험을 휴지통으로 옮기지 못했습니다.');
  return data;
}

export async function publishExperience(input: {
  card: ExperienceCard;
  acknowledgeSensitive: boolean;
}) {
  const { card } = input;
  if (!card.version) {
    throw new CampusQuestApiError('경험 버전이 없어 공개할 수 없습니다.', 'MISSING_VERSION');
  }
  if (
    !card.publication?.stagedSnapshotId ||
    card.publication.stagedSourceVersion !== card.version
  ) {
    throw new CampusQuestApiError(
      '공개할 최신 경험 버전이 준비되지 않았습니다. 새로고침 후 다시 시도해주세요.',
      'SNAPSHOT_NOT_FOUND',
    );
  }

  const { data, error } = await requireSupabase().rpc('publish_experience_snapshot', {
    p_snapshot_id: card.publication.stagedSnapshotId,
    p_expected_experience_version: card.version,
    p_visibility: 'public',
    p_crew_id: null,
    p_acknowledge_sensitive: input.acknowledgeSensitive,
  });
  rpcError(error, '경험을 공개하지 못했습니다.');
  const response = data as { ok?: boolean; experience_version?: number } | null;
  if (!response?.ok || typeof response.experience_version !== 'number') {
    throw new CampusQuestApiError('경험 공개 응답이 올바르지 않습니다.', 'INVALID_PUBLICATION_RESPONSE');
  }
  return response;
}

export async function withdrawExperience(card: ExperienceCard) {
  if (!card.version) {
    throw new CampusQuestApiError('경험 버전이 없어 공개를 철회할 수 없습니다.', 'MISSING_VERSION');
  }
  const { data, error } = await requireSupabase().rpc('withdraw_experience_publication', {
    p_experience_id: card.id,
    p_expected_version: card.version,
  });
  rpcError(error, '경험 공개를 철회하지 못했습니다.');
  const response = data as { ok?: boolean; visibility?: string; version?: number } | null;
  if (!response?.ok || response.visibility !== 'private' || typeof response.version !== 'number') {
    throw new CampusQuestApiError('공개 철회 응답이 올바르지 않습니다.', 'INVALID_WITHDRAW_RESPONSE');
  }
  return response;
}

export async function createAttachmentSignedUrl(storageKey: string) {
  const { data, error } = await requireSupabase()
    .storage
    .from('experience-files')
    .createSignedUrl(storageKey, 60);
  if (error) throw new CampusQuestApiError(error.message, 'SIGNED_URL_FAILED');
  return data.signedUrl;
}

export async function listCrews(): Promise<Crew[]> {
  const { data, error } = await requireSupabase().rpc('list_crews');
  rpcError(error, '크루를 불러오지 못했습니다.');
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ''),
    visibility: row.visibility === 'private' ? 'private' : 'public',
    memberCount: Number(row.member_count ?? 0),
    capacity: Number(row.capacity ?? 0),
    rank: Number(row.rank ?? 0),
    activityScore: Number(row.activity_score ?? 0),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    nextActivity: String(row.next_activity ?? ''),
    joined: Boolean(row.joined),
  }));
}

export async function createCrew(
  crew: Omit<Crew, 'id' | 'memberCount' | 'rank' | 'activityScore' | 'joined'>,
) {
  const { data, error } = await requireSupabase().rpc('create_crew', {
    p_name: crew.name,
    p_description: crew.description,
    p_visibility: crew.visibility,
    p_capacity: crew.capacity,
    p_tags: crew.tags,
    p_next_activity: crew.nextActivity,
  });
  rpcError(error, '크루를 만들지 못했습니다.');
  return data;
}

export async function toggleCrewMembership(crewId: string) {
  const { data, error } = await requireSupabase().rpc('toggle_crew_membership', {
    p_crew_id: crewId,
  });
  rpcError(error, '크루 참여 상태를 변경하지 못했습니다.');
  return data;
}

export async function listGoals(): Promise<Goal[]> {
  const client = requireSupabase();
  const [goalsResult, itemsResult] = await Promise.all([
    client.from('user_goals').select('id,title,category,target_date').order('target_date'),
    client
      .from('user_goal_items')
      .select('id,goal_id,label,done,source,required,sort_order')
      .order('sort_order'),
  ]);
  rpcError(goalsResult.error, '목표를 불러오지 못했습니다.');
  rpcError(itemsResult.error, '목표 체크리스트를 불러오지 못했습니다.');
  const items = (itemsResult.data ?? []) as Array<{
    id: string;
    goal_id: string;
    label: string;
    done: boolean;
    source: 'ai' | 'community' | 'personal';
    required: boolean;
  }>;

  return (goalsResult.data ?? []).map((goal) => {
    const ownItems = items.filter((item) => item.goal_id === goal.id);
    const done = ownItems.filter((item) => item.done).length;
    const mapItem = (item: typeof ownItems[number]) => ({
      id: item.id,
      label: item.label,
      done: item.done,
      source: item.source,
    });
    return {
      id: goal.id,
      title: goal.title,
      category: goal.category as ActivityCategory,
      targetDate: goal.target_date,
      progress: ownItems.length === 0 ? 0 : Math.round((done / ownItems.length) * 100),
      required: ownItems.filter((item) => item.required).map(mapItem),
      optional: ownItems.filter((item) => !item.required).map(mapItem),
    };
  });
}

export async function createGoal(goal: Omit<Goal, 'id' | 'progress'>) {
  const itemPayload = (items: Goal['required']) =>
    items.map(({ label, source }) => ({ label, source: source ?? 'personal' }));
  const { data, error } = await requireSupabase().rpc('create_goal', {
    p_title: goal.title,
    p_category: goal.category,
    p_target_date: goal.targetDate,
    p_required: itemPayload(goal.required),
    p_optional: itemPayload(goal.optional),
  });
  rpcError(error, '목표를 만들지 못했습니다.');
  return data;
}

export async function toggleGoalItem(goalId: string, itemId: string) {
  const { data, error } = await requireSupabase().rpc('toggle_goal_item', {
    p_goal_id: goalId,
    p_item_id: itemId,
  });
  rpcError(error, '체크리스트를 변경하지 못했습니다.');
  return data;
}

export async function listPersonalRankings(): Promise<PersonalRankingEntry[]> {
  const { data, error } = await requireSupabase().rpc('list_personal_rankings', {
    p_limit: 15,
  });
  rpcError(error, '랭킹을 불러오지 못했습니다.');
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    rank: Number(row.rank),
    name: String(row.name),
    detail: String(row.detail ?? ''),
    score: Number(row.score ?? 0),
    achievements: Number(row.achievements ?? 0),
    records: Number(row.records ?? 0),
    isCurrent: Boolean(row.is_current),
  }));
}

export async function listCrewRankings(): Promise<CrewRankingEntry[]> {
  const { data, error } = await requireSupabase().rpc('list_crew_rankings', {
    p_limit: 15,
  });
  rpcError(error, '크루 랭킹을 불러오지 못했습니다.');
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.crew_id),
    rank: Number(row.crew_rank),
    name: String(row.crew_name),
    score: Number(row.crew_score ?? 0),
    memberCount: Number(row.member_count ?? 0),
    completedExperiences: Number(row.completed_experience_count ?? 0),
    isJoined: Boolean(row.is_joined),
  }));
}
