import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import {
  EXPERIENCE_PROMPT_VERSION,
  EXPERIENCE_TOOL_VERSION,
  getProviderConfig,
  organizeWithProvider,
  type ProviderConfig,
  ProviderError,
  type ProviderErrorCode,
  type ProviderFailureClass,
  type ProviderResult,
  type VerifiedAttachment,
} from "../_shared/ai-provider.ts";
import { toLegacyCandidate } from "../_shared/experience-schema.ts";

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 3;
const MAX_SOURCE_TEXT_CHARS = 2_000;
const MAX_DRAIN_JOBS = 3;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ErrorCode =
  | "INVALID_REQUEST"
  | "AUTH_REQUIRED"
  | "ORIGIN_NOT_ALLOWED"
  | "EXPERIENCE_NOT_FOUND"
  | "ALREADY_PROCESSING"
  | "INVALID_STATE"
  | "ATTACHMENT_NOT_FOUND"
  | "EMPTY_EVIDENCE"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FILE"
  | "IDEMPOTENCY_KEY_REUSED"
  | "INSUFFICIENT_TICKETS"
  | "JOB_NOT_FOUND"
  | "INVALID_LEASE"
  | "LEASE_EXPIRED"
  | "CANDIDATE_NOT_PERSISTED"
  | "RATE_LIMITED"
  | "AI_KILL_SWITCH_ACTIVE"
  | "PROJECT_BUDGET_EXCEEDED"
  | "MODEL_POLICY_UNAVAILABLE"
  | "USER_COST_LIMIT_EXCEEDED"
  | "RATE_LIMIT_EXCEEDED"
  | "QUEUE_LIMIT_EXCEEDED"
  | "TICKET_POLICY_MISMATCH"
  | "INTERNAL_ERROR"
  | ProviderErrorCode;

type FailureClass =
  | "request"
  | "authentication"
  | "authorization"
  | ProviderFailureClass;

type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type AttachmentRow = {
  id: string;
  experience_id: string;
  storage_key: string;
  original_name: string;
  declared_mime: string;
  declared_size: number;
  status: "reserved" | "verified";
  sort_order: number;
};

type ExperienceRow = {
  id: string;
  user_id: string;
  status: string;
  source_text: string;
  version: number;
  processing_attempts: number;
  processing_request_id: string | null;
};

type LeasedJob = {
  jobId: string;
  experienceId: string;
  userId: string;
  clientRequestId: string;
  leaseToken: string;
  processingRequestId: string;
  productKey: "basic" | "precision";
  tierKey: "free" | "pro";
  ticketCost: number;
  attemptNumber: number;
  workerId: string;
};

type AnalysisJobRow = {
  id: string;
  experience_id: string;
  user_id: string;
  client_request_id: string;
  product_key: "basic" | "precision";
  plan_tier: "free" | "pro";
  ticket_cost: number;
  status:
    | "queued"
    | "processing"
    | "succeeded"
    | "failed"
    | "cancelled"
    | "expired";
  attempt_count: number;
  processing_request_id: string;
  failure_code: string | null;
  failure_class: FailureClass | null;
};

type JobProcessResult = {
  ok: boolean;
  job_id: string;
  status: string;
  ticket_action: string | null;
  failure_class: FailureClass | null;
  error_code?: ErrorCode;
};

class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status: number,
    readonly retryable = false,
    readonly failureClass: FailureClass = "technical",
    readonly jobId: string | null = null,
    readonly jobStatus: string = "failed",
    readonly ticketAction: string | null = null,
  ) {
    super(message);
    this.name = "AppError";
  }
}

const ERROR_MESSAGES: Record<ErrorCode, string> = {
  INVALID_REQUEST: "요청 형식이 올바르지 않습니다.",
  AUTH_REQUIRED: "로그인이 필요합니다.",
  ORIGIN_NOT_ALLOWED: "허용되지 않은 요청 출처입니다.",
  EXPERIENCE_NOT_FOUND: "경험 초안을 찾을 수 없습니다.",
  ALREADY_PROCESSING: "이미 분석 중인 경험입니다.",
  INVALID_STATE: "현재 상태에서는 분석할 수 없습니다.",
  ATTACHMENT_NOT_FOUND: "첨부 파일을 확인할 수 없습니다.",
  EMPTY_EVIDENCE: "활동 설명이나 이미지가 필요합니다.",
  FILE_TOO_LARGE: "첨부 파일 용량 제한을 초과했습니다.",
  UNSUPPORTED_FILE: "지원하지 않는 첨부 파일 형식입니다.",
  IDEMPOTENCY_KEY_REUSED: "같은 요청 식별자가 다른 분석에 사용됐습니다.",
  INSUFFICIENT_TICKETS: "분석에 필요한 티켓이 부족합니다.",
  JOB_NOT_FOUND: "분석 작업을 찾을 수 없습니다.",
  INVALID_LEASE: "분석 작업 점유 상태가 유효하지 않습니다.",
  LEASE_EXPIRED: "분석 작업 점유 시간이 만료됐습니다.",
  CANDIDATE_NOT_PERSISTED: "분석 결과 저장이 아직 완료되지 않았습니다.",
  RATE_LIMITED: "분석 요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.",
  AI_KILL_SWITCH_ACTIVE: "AI 분석 접수가 일시 중지됐습니다.",
  PROJECT_BUDGET_EXCEEDED: "AI 분석 예산 한도에 도달했습니다.",
  MODEL_POLICY_UNAVAILABLE: "선택한 분석 상품을 지금 사용할 수 없습니다.",
  USER_COST_LIMIT_EXCEEDED: "이번 달 AI 분석 한도에 도달했습니다.",
  RATE_LIMIT_EXCEEDED:
    "분석 요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.",
  QUEUE_LIMIT_EXCEEDED:
    "분석 대기열이 가득 찼습니다. 잠시 후 다시 시도해주세요.",
  TICKET_POLICY_MISMATCH: "분석 상품의 티켓 정책을 확인할 수 없습니다.",
  PROVIDER_NOT_CONFIGURED: "AI 분석을 지금 시작할 수 없습니다.",
  PROVIDER_KEY_INVALID: "AI 분석을 지금 시작할 수 없습니다.",
  PROVIDER_CREDIT_EXHAUSTED: "AI 분석을 지금 시작할 수 없습니다.",
  PROVIDER_MODEL_INVALID: "AI 분석을 지금 시작할 수 없습니다.",
  PROVIDER_RATE_LIMITED: "AI 분석이 지연되고 있습니다.",
  PROVIDER_MODEL_UNAVAILABLE: "AI 분석이 일시적으로 지연되고 있습니다.",
  PROVIDER_ROUTE_UNAVAILABLE: "AI 분석이 일시적으로 지연되고 있습니다.",
  PROVIDER_UNAVAILABLE: "AI 분석을 일시적으로 사용할 수 없습니다.",
  AI_TIMEOUT: "AI 분석 시간이 초과됐습니다.",
  AI_INVALID_OUTPUT: "AI 분석 결과 형식을 확인할 수 없습니다.",
  PROMPT_INJECTION_DETECTED:
    "입력에서 분석 규칙을 변경하려는 지시가 감지됐습니다.",
  PROVIDER_USAGE_LIMIT_EXCEEDED: "AI 분석 입력 한도를 초과했습니다.",
  INTERNAL_ERROR: "경험 분석 중 내부 오류가 발생했습니다.",
};

function configuredOrigins(): string[] {
  return (Deno.env.get("APP_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function isOriginAllowed(req: Request, serviceRequest: boolean): boolean {
  if (serviceRequest) return true;
  const origin = req.headers.get("origin");
  if (!origin) return Deno.env.get("ALLOW_ORIGINLESS_REQUESTS") === "true";
  return configuredOrigins().includes(origin);
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  const allowed = configuredOrigins();
  const allowOrigin = origin && allowed.includes(origin) ? origin : "";
  return {
    ...(allowOrigin ? { "Access-Control-Allow-Origin": allowOrigin } : {}),
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function errorResponse(req: Request, error: AppError, requestId: string) {
  return json(req, {
    ok: false,
    request_id: requestId,
    job_id: error.jobId,
    status: error.jobStatus,
    ticket_action: error.ticketAction,
    failure_class: error.failureClass,
    error: {
      code: error.code,
      message: ERROR_MESSAGES[error.code],
      retryable: error.retryable,
    },
  }, error.status);
}

function statusForCode(code: ErrorCode): number {
  const statuses: Partial<Record<ErrorCode, number>> = {
    INVALID_REQUEST: 400,
    AUTH_REQUIRED: 401,
    ORIGIN_NOT_ALLOWED: 403,
    EXPERIENCE_NOT_FOUND: 404,
    ALREADY_PROCESSING: 409,
    INVALID_STATE: 409,
    IDEMPOTENCY_KEY_REUSED: 409,
    INSUFFICIENT_TICKETS: 402,
    JOB_NOT_FOUND: 404,
    INVALID_LEASE: 409,
    LEASE_EXPIRED: 409,
    CANDIDATE_NOT_PERSISTED: 409,
    AI_KILL_SWITCH_ACTIVE: 503,
    PROJECT_BUDGET_EXCEEDED: 503,
    MODEL_POLICY_UNAVAILABLE: 503,
    USER_COST_LIMIT_EXCEEDED: 429,
    RATE_LIMIT_EXCEEDED: 429,
    QUEUE_LIMIT_EXCEEDED: 429,
    TICKET_POLICY_MISMATCH: 503,
    FILE_TOO_LARGE: 413,
    UNSUPPORTED_FILE: 415,
    ATTACHMENT_NOT_FOUND: 422,
    EMPTY_EVIDENCE: 422,
    AI_INVALID_OUTPUT: 422,
    PROMPT_INJECTION_DETECTED: 422,
    PROVIDER_USAGE_LIMIT_EXCEEDED: 422,
    RATE_LIMITED: 429,
    PROVIDER_RATE_LIMITED: 503,
    PROVIDER_NOT_CONFIGURED: 503,
    PROVIDER_KEY_INVALID: 503,
    PROVIDER_CREDIT_EXHAUSTED: 503,
    PROVIDER_MODEL_INVALID: 503,
    PROVIDER_MODEL_UNAVAILABLE: 503,
    PROVIDER_ROUTE_UNAVAILABLE: 503,
    PROVIDER_UNAVAILABLE: 503,
    AI_TIMEOUT: 504,
  };
  return statuses[code] ?? 500;
}

function retryableCode(code: ErrorCode): boolean {
  return [
    "ALREADY_PROCESSING",
    "LEASE_EXPIRED",
    "CANDIDATE_NOT_PERSISTED",
    "RATE_LIMITED",
    "AI_KILL_SWITCH_ACTIVE",
    "PROJECT_BUDGET_EXCEEDED",
    "MODEL_POLICY_UNAVAILABLE",
    "USER_COST_LIMIT_EXCEEDED",
    "RATE_LIMIT_EXCEEDED",
    "QUEUE_LIMIT_EXCEEDED",
    "TICKET_POLICY_MISMATCH",
    "PROVIDER_RATE_LIMITED",
    "PROVIDER_MODEL_UNAVAILABLE",
    "PROVIDER_ROUTE_UNAVAILABLE",
    "PROVIDER_UNAVAILABLE",
    "AI_TIMEOUT",
    "INTERNAL_ERROR",
  ].includes(code);
}

function failureClassForCode(code: ErrorCode): FailureClass {
  if (code === "AUTH_REQUIRED") return "authentication";
  if (code === "ORIGIN_NOT_ALLOWED") return "authorization";
  if (
    [
      "INVALID_REQUEST",
      "EXPERIENCE_NOT_FOUND",
      "ALREADY_PROCESSING",
      "INVALID_STATE",
      "IDEMPOTENCY_KEY_REUSED",
      "INSUFFICIENT_TICKETS",
      "JOB_NOT_FOUND",
      "INVALID_LEASE",
      "LEASE_EXPIRED",
      "CANDIDATE_NOT_PERSISTED",
      "ATTACHMENT_NOT_FOUND",
      "EMPTY_EVIDENCE",
      "FILE_TOO_LARGE",
      "UNSUPPORTED_FILE",
      "RATE_LIMITED",
      "USER_COST_LIMIT_EXCEEDED",
      "RATE_LIMIT_EXCEEDED",
      "QUEUE_LIMIT_EXCEEDED",
    ].includes(code)
  ) return "request";
  if (
    [
      "PROVIDER_NOT_CONFIGURED",
      "PROVIDER_KEY_INVALID",
      "PROVIDER_CREDIT_EXHAUSTED",
      "PROVIDER_MODEL_INVALID",
      "AI_KILL_SWITCH_ACTIVE",
      "PROJECT_BUDGET_EXCEEDED",
      "MODEL_POLICY_UNAVAILABLE",
      "TICKET_POLICY_MISMATCH",
    ].includes(code)
  ) return "provider_configuration";
  if (
    [
      "PROVIDER_RATE_LIMITED",
      "PROVIDER_MODEL_UNAVAILABLE",
      "PROVIDER_ROUTE_UNAVAILABLE",
      "PROVIDER_UNAVAILABLE",
      "AI_TIMEOUT",
    ].includes(code)
  ) return "provider_temporary";
  if (code === "PROMPT_INJECTION_DETECTED") return "security";
  return "technical";
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function nestedRecord(
  record: Record<string, unknown>,
  keys: string[],
): Record<string, unknown> | null {
  for (const key of keys) {
    const nested = recordOf(record[key]);
    if (nested) return nested;
  }
  return null;
}

function stringField(
  records: Array<Record<string, unknown> | null>,
  keys: string[],
): string | null {
  for (const record of records) {
    if (!record) continue;
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  return null;
}

function numberField(
  records: Array<Record<string, unknown> | null>,
  keys: string[],
): number | null {
  for (const record of records) {
    if (!record) continue;
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "number" && Number.isFinite(value)) return value;
    }
  }
  return null;
}

function codeFromUnknown(value: unknown, fallback: ErrorCode): ErrorCode {
  return typeof value === "string" && value in ERROR_MESSAGES
    ? value as ErrorCode
    : fallback;
}

function appErrorFromRpc(value: unknown, fallback: ErrorCode): AppError | null {
  const record = recordOf(value);
  if (!record || record.ok !== false) return null;
  const error = recordOf(record.error);
  const job = nestedRecord(record, ["job", "analysis_job"]);
  const code = codeFromUnknown(error?.code, fallback);
  return new AppError(
    code,
    ERROR_MESSAGES[code],
    statusForCode(code),
    retryableCode(code),
    stringField([error, record], ["failure_class"]) as FailureClass ||
      failureClassForCode(code),
    stringField([job, record, error], ["job_id", "id"]),
    stringField([job, record], ["status"]) ?? "failed",
    stringField([record, job, error], ["ticket_action"]),
  );
}

function appErrorFromRpcFailure(
  error: { message?: string; details?: string; hint?: string },
  fallback: ErrorCode,
  jobId: string | null = null,
): AppError {
  const combined = `${error.message ?? ""} ${error.details ?? ""} ${
    error.hint ?? ""
  }`.toUpperCase();
  const aliases: Array<[string, ErrorCode]> = [
    ["EXPERIENCE_NOT_FOUND", "EXPERIENCE_NOT_FOUND"],
    ["ALREADY_PROCESSING", "ALREADY_PROCESSING"],
    ["IDEMPOTENCY_KEY_REUSED", "IDEMPOTENCY_KEY_REUSED"],
    ["INSUFFICIENT_TICKETS", "INSUFFICIENT_TICKETS"],
    ["JOB_NOT_FOUND", "JOB_NOT_FOUND"],
    ["INVALID_LEASE", "INVALID_LEASE"],
    ["LEASE_EXPIRED", "LEASE_EXPIRED"],
    ["CANDIDATE_NOT_PERSISTED", "CANDIDATE_NOT_PERSISTED"],
    ["RATE_LIMITED", "RATE_LIMITED"],
    ["AI_INVALID_OUTPUT", "AI_INVALID_OUTPUT"],
    ["PROMPT_INJECTION_DETECTED", "PROMPT_INJECTION_DETECTED"],
    ["ATTACHMENT_SET_MISMATCH", "ATTACHMENT_NOT_FOUND"],
    ["ATTACHMENT_METADATA_MISMATCH", "UNSUPPORTED_FILE"],
    ["INVALID_ATTACHMENT", "UNSUPPORTED_FILE"],
    ["INVALID_STATE", "INVALID_STATE"],
    ["INVALID_PROCESSING_CLAIM", "INVALID_STATE"],
    ["PROVIDER_NOT_CONFIGURED", "PROVIDER_NOT_CONFIGURED"],
  ];
  const code = aliases.find(([needle]) => combined.includes(needle))?.[1] ??
    fallback;
  return new AppError(
    code,
    ERROR_MESSAGES[code],
    statusForCode(code),
    retryableCode(code),
    failureClassForCode(code),
    jobId,
  );
}

function isMissingRpc(
  error: { code?: string; message?: string; details?: string; hint?: string },
): boolean {
  const combined = `${error.message ?? ""} ${error.details ?? ""} ${
    error.hint ?? ""
  }`.toLowerCase();
  return error.code === "PGRST202" || error.code === "42883" ||
    combined.includes("could not find the function") ||
    combined.includes("function public.enqueue_analysis_job") &&
      combined.includes("does not exist");
}

function providerAppError(error: ProviderError, jobId: string): AppError {
  return new AppError(
    error.code,
    ERROR_MESSAGES[error.code],
    statusForCode(error.code),
    error.retryable,
    error.failureClass,
    jobId,
  );
}

function detectedMime(
  bytes: Uint8Array,
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) return "image/jpeg";
  if (
    bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 &&
    bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d &&
    bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "image/png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) return "image/webp";
  return null;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return [...new Uint8Array(digest)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function parseEnqueuedJob(value: unknown): {
  jobId: string;
  status: string;
  ticketAction: string | null;
  tierKey: "free" | "pro";
  ticketCost: number;
  attemptCount: number;
} {
  const record = recordOf(value);
  if (!record) {
    throw new AppError(
      "INTERNAL_ERROR",
      "enqueue 응답 누락",
      500,
      true,
    );
  }
  const job = nestedRecord(record, ["job", "analysis_job"]);
  const jobId = stringField([job, record], ["job_id", "id"]);
  if (!jobId || !UUID_PATTERN.test(jobId)) {
    throw new AppError(
      "INTERNAL_ERROR",
      "enqueue job 식별자 누락",
      500,
      true,
    );
  }
  return {
    jobId,
    status: stringField([job, record], ["status"]) ?? "queued",
    ticketAction: stringField([record, job], ["ticket_action"]),
    tierKey: stringField([job, record], ["plan_tier"]) === "pro"
      ? "pro"
      : "free",
    ticketCost: numberField([job, record], ["ticket_cost"]) ?? 0,
    attemptCount: numberField([job, record], ["attempt_count"]) ?? 0,
  };
}

function parseLeasedJob(value: unknown, workerId: string): LeasedJob | null {
  const record = recordOf(value);
  if (!record || record.ok === false) return null;
  const job = nestedRecord(record, ["job", "analysis_job", "lease"]) ?? record;
  const sources = [job, record];
  const jobId = stringField(sources, ["job_id", "id"]);
  const experienceId = stringField(sources, ["experience_id"]);
  const userId = stringField(sources, ["user_id"]);
  const clientRequestId = stringField(sources, ["client_request_id"]);
  const leaseToken = stringField(sources, ["lease_token"]);
  const processingRequestId = stringField(
    sources,
    ["processing_request_id", "request_id"],
  );
  const ticketCost = numberField(sources, ["ticket_cost"]);
  const attemptNumber = numberField(sources, ["attempt_count"]);
  if (
    !jobId || !experienceId || !userId || !clientRequestId || !leaseToken ||
    !processingRequestId || !ticketCost || !attemptNumber ||
    !UUID_PATTERN.test(jobId) || !UUID_PATTERN.test(experienceId) ||
    !UUID_PATTERN.test(userId) || !UUID_PATTERN.test(clientRequestId) ||
    !UUID_PATTERN.test(processingRequestId) || !UUID_PATTERN.test(workerId)
  ) return null;

  return {
    jobId,
    experienceId,
    userId,
    clientRequestId,
    leaseToken,
    processingRequestId,
    productKey: stringField(sources, ["product_key"]) === "precision"
      ? "precision"
      : "basic",
    tierKey: stringField(sources, ["plan_tier"]) === "pro" ? "pro" : "free",
    ticketCost,
    attemptNumber,
    workerId,
  };
}

type OpsEventType =
  | "job_enqueued"
  | "job_started"
  | "provider_call"
  | "job_succeeded"
  | "job_failed";

type OpsEventInput = {
  eventType: OpsEventType;
  requestId: string;
  clientRequestId: string;
  jobId: string;
  experienceId: string;
  userId: string;
  workerId?: string | null;
  tierKey: "free" | "pro";
  productKey: "basic" | "precision";
  attemptNumber?: number | null;
  providerGenerationId?: string | null;
  providerKey?: string | null;
  modelPolicyVersion?: string | null;
  errorCode?: ErrorCode | null;
  providerLatencyMs?: number | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  estimatedCostUsd?: number | null;
  ticketsReserved?: number | null;
  ticketsSettled?: number | null;
  ticketsRefunded?: number | null;
};

async function deterministicEventKey(
  jobId: string,
  eventType: OpsEventType,
  attemptNumber: number | null,
): Promise<string> {
  const digest = await sha256(
    new TextEncoder().encode(`${jobId}:${eventType}:${attemptNumber ?? 0}`),
  );
  const variant = ((Number.parseInt(digest[16], 16) & 0x3) | 0x8).toString(16);
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-5${
    digest.slice(13, 16)
  }-${variant}${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
}

async function recordAiOpsEvent(
  adminClient: SupabaseClient,
  event: OpsEventInput,
): Promise<void> {
  const args = {
    p_event_key: await deterministicEventKey(
      event.jobId,
      event.eventType,
      event.attemptNumber ?? null,
    ),
    p_event_type: event.eventType,
    p_request_id: event.requestId,
    p_client_request_id: event.clientRequestId,
    p_job_id: event.jobId,
    p_experience_id: event.experienceId,
    p_user_id: event.userId,
    p_worker_id: event.workerId ?? null,
    p_provider_generation_id: event.providerGenerationId ?? null,
    p_tier_key: event.tierKey,
    p_product_key: event.productKey,
    p_provider_key: event.providerKey ?? null,
    p_model_policy_version: event.modelPolicyVersion ?? null,
    p_prompt_version: EXPERIENCE_PROMPT_VERSION,
    p_tool_version: EXPERIENCE_TOOL_VERSION,
    p_attempt_number: event.attemptNumber ?? null,
    p_error_code: event.errorCode ?? null,
    p_provider_http_status: null,
    p_queue_latency_ms: null,
    p_provider_latency_ms: event.providerLatencyMs ?? null,
    p_total_latency_ms: null,
    p_input_tokens: event.inputTokens ?? null,
    p_output_tokens: event.outputTokens ?? null,
    p_reasoning_tokens: null,
    p_estimated_cost_usd: event.estimatedCostUsd ?? null,
    p_tickets_reserved: event.ticketsReserved ?? null,
    p_tickets_settled: event.ticketsSettled ?? null,
    p_tickets_refunded: event.ticketsRefunded ?? null,
    p_occurred_at: new Date().toISOString(),
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await adminClient.rpc("record_ai_ops_event", args);
    if (!error) return;
  }
  console.error("AI ops event 기록 실패", {
    job_id: event.jobId,
    event_type: event.eventType,
  });
}

async function findOwnedJob(
  adminClient: SupabaseClient,
  userId: string,
  clientRequestId: string,
): Promise<AnalysisJobRow | null> {
  const { data, error } = await adminClient
    .from("analysis_jobs")
    .select(
      "id,experience_id,user_id,client_request_id,product_key,plan_tier,ticket_cost,status,attempt_count,processing_request_id,failure_code,failure_class",
    )
    .eq("user_id", userId)
    .eq("client_request_id", clientRequestId)
    .maybeSingle();
  if (error) {
    throw new AppError("INTERNAL_ERROR", "분석 상태 조회 실패", 500, true);
  }
  return data as AnalysisJobRow | null;
}

async function ownedExperienceHasAttachments(
  adminClient: SupabaseClient,
  userId: string,
  experienceId: string,
): Promise<boolean> {
  const { data: experience, error: experienceError } = await adminClient
    .from("experiences")
    .select("id")
    .eq("id", experienceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (experienceError || !experience) {
    throw new AppError(
      "EXPERIENCE_NOT_FOUND",
      "본인 소유 경험을 찾을 수 없음",
      404,
      false,
      "authorization",
    );
  }
  const { count, error } = await adminClient
    .from("experience_attachments")
    .select("id", { count: "exact", head: true })
    .eq("experience_id", experienceId);
  if (error) {
    throw new AppError("INTERNAL_ERROR", "첨부 상태 조회 실패", 500, true);
  }
  return (count ?? 0) > 0;
}

async function checkAiAdmission(
  adminClient: SupabaseClient,
  userId: string,
  productKey: "basic" | "precision",
  providerConfig: ProviderConfig,
  hasAttachments: boolean,
): Promise<{ startImmediately: boolean; tierKey: "free" | "pro" }> {
  const { data, error } = await adminClient.rpc("check_ai_admission", {
    p_user_id: userId,
    p_product_key: productKey,
    p_as_of: new Date().toISOString(),
  });
  if (error) {
    throw appErrorFromRpcFailure(error, "INTERNAL_ERROR");
  }
  const admission = recordOf(data);
  if (!admission || typeof admission.accepted !== "boolean") {
    throw new AppError("INTERNAL_ERROR", "AI 접수 정책 응답 누락", 500, true);
  }
  if (!admission.accepted) {
    const code = codeFromUnknown(
      admission.reason_code,
      "MODEL_POLICY_UNAVAILABLE",
    );
    throw new AppError(
      code,
      ERROR_MESSAGES[code],
      statusForCode(code),
      retryableCode(code),
      failureClassForCode(code),
      null,
      "rejected",
      "not_reserved",
    );
  }

  const policy = recordOf(admission.model_policy);
  const expectedTicketCost = productKey === "precision" ? 3 : 1;
  const baseTicketCost = numberField([policy], ["base_ticket_cost"]);
  const imageSurcharge = numberField([policy], ["image_ticket_surcharge"]) ?? 0;
  const maxInputTokens = numberField([policy], ["max_input_tokens"]);
  const maxOutputTokens = numberField([policy], ["max_output_tokens"]);
  if (
    !policy ||
    stringField([policy], ["policy_version"]) !==
      providerConfig.modelPolicyVersion ||
    stringField([policy], ["provider_key"]) !== "openai" ||
    stringField([policy], ["model_identifier"]) !== providerConfig.model ||
    baseTicketCost !== expectedTicketCost ||
    hasAttachments && imageSurcharge > 0 ||
    maxInputTokens === null ||
    maxInputTokens < providerConfig.maxInputTextTokens ||
    maxOutputTokens === null ||
    maxOutputTokens < providerConfig.maxOutputTokens
  ) {
    throw new AppError(
      "TICKET_POLICY_MISMATCH",
      ERROR_MESSAGES.TICKET_POLICY_MISMATCH,
      503,
      true,
      "provider_configuration",
      null,
      "rejected",
      "not_reserved",
    );
  }
  return {
    startImmediately: admission.start_immediately === true,
    tierKey: admission.tier_key === "pro" ? "pro" : "free",
  };
}

async function heartbeatJob(
  adminClient: SupabaseClient,
  lease: LeasedJob,
): Promise<void> {
  const { data, error } = await adminClient.rpc("heartbeat_analysis_job", {
    job_id: lease.jobId,
    lease_token: lease.leaseToken,
  });
  if (error) {
    throw appErrorFromRpcFailure(error, "INVALID_STATE", lease.jobId);
  }
  const appError = appErrorFromRpc(data, "INVALID_STATE");
  if (appError) throw appError;
}

async function failLegacyProcessing(
  adminClient: SupabaseClient,
  lease: Pick<
    LeasedJob,
    "jobId" | "experienceId" | "processingRequestId"
  >,
  code: ErrorCode,
): Promise<void> {
  const { data, error } = await adminClient.rpc(
    "fail_experience_processing",
    {
      p_experience_id: lease.experienceId,
      p_request_id: lease.processingRequestId,
      p_error_code: code,
    },
  );
  const appError = appErrorFromRpc(data, "INTERNAL_ERROR");
  if (error || appError) {
    console.error("legacy processing fail RPC 실패", {
      job_id: lease.jobId,
      code: error ? "RPC_ERROR" : appError?.code,
    });
  }
}

async function failAnalysisJob(
  adminClient: SupabaseClient,
  lease: LeasedJob,
  error: AppError,
): Promise<JobProcessResult> {
  await failLegacyProcessing(adminClient, lease, error.code);
  const { data, error: failError } = await adminClient.rpc(
    "fail_analysis_job",
    {
      job_id: lease.jobId,
      lease_token: lease.leaseToken,
      error_code: error.code,
    },
  );
  if (failError) {
    console.error("analysis job fail RPC 실패", {
      job_id: lease.jobId,
      code: "RPC_ERROR",
    });
    return {
      ok: false,
      job_id: lease.jobId,
      status: "failure_pending",
      ticket_action: null,
      failure_class: error.failureClass,
      error_code: error.code,
    };
  }

  const record = recordOf(data);
  const job = record ? nestedRecord(record, ["job", "analysis_job"]) : null;
  const result: JobProcessResult = {
    ok: false,
    job_id: lease.jobId,
    status: stringField([job, record], ["status"]) ?? "failed",
    ticket_action: stringField([record, job], ["ticket_action"]),
    failure_class: (stringField(
      [record, job],
      ["failure_class"],
    ) as FailureClass | null) ?? error.failureClass,
    error_code: error.code,
  };
  if (result.status === "failed") {
    await recordAiOpsEvent(adminClient, {
      eventType: "job_failed",
      requestId: lease.processingRequestId,
      clientRequestId: lease.clientRequestId,
      jobId: lease.jobId,
      experienceId: lease.experienceId,
      userId: lease.userId,
      workerId: lease.workerId,
      tierKey: lease.tierKey,
      productKey: lease.productKey,
      attemptNumber: lease.attemptNumber,
      errorCode: error.code,
      ticketsRefunded: result.ticket_action === "refunded"
        ? lease.ticketCost
        : null,
    });
  }
  return result;
}

async function verifiedEvidence(
  adminClient: SupabaseClient,
  experience: ExperienceRow,
): Promise<{
  files: VerifiedAttachment[];
  metadata: Array<Record<string, Json>>;
}> {
  const { data, error } = await adminClient
    .from("experience_attachments")
    .select(
      "id,experience_id,storage_key,original_name,declared_mime,declared_size,status,sort_order",
    )
    .eq("experience_id", experience.id)
    .order("sort_order", { ascending: true });
  if (error) {
    throw new AppError("INTERNAL_ERROR", "첨부 조회 실패", 500, true);
  }
  const attachments = (data ?? []) as AttachmentRow[];
  if (attachments.length > MAX_ATTACHMENTS) {
    throw new AppError("INVALID_STATE", "첨부 개수 초과", 409);
  }
  if (experience.source_text.length > MAX_SOURCE_TEXT_CHARS) {
    throw new AppError("INVALID_STATE", "원문 길이 초과", 409);
  }
  if (!experience.source_text.trim() && attachments.length === 0) {
    throw new AppError("EMPTY_EVIDENCE", "증거 누락", 422);
  }

  const files: VerifiedAttachment[] = [];
  const metadata: Array<Record<string, Json>> = [];
  let totalBytes = 0;
  for (const attachment of attachments) {
    if (
      attachment.status !== "reserved" &&
      attachment.status !== "verified"
    ) {
      throw new AppError("INVALID_STATE", "첨부 상태 불일치", 409);
    }
    const expectedPrefix =
      `${experience.user_id}/${experience.id}/${attachment.id}.`;
    if (!attachment.storage_key.startsWith(expectedPrefix)) {
      throw new AppError("UNSUPPORTED_FILE", "첨부 경로 불일치", 415);
    }
    const { data: blob, error: downloadError } = await adminClient.storage
      .from("experience-files")
      .download(attachment.storage_key);
    if (downloadError || !blob) {
      throw new AppError("ATTACHMENT_NOT_FOUND", "첨부 다운로드 실패", 422);
    }
    if (blob.size < 1 || blob.size > MAX_ATTACHMENT_BYTES) {
      throw new AppError("FILE_TOO_LARGE", "첨부 크기 초과", 413);
    }
    totalBytes += blob.size;
    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new AppError("FILE_TOO_LARGE", "첨부 총량 초과", 413);
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const mime = detectedMime(bytes);
    if (
      !mime || mime !== attachment.declared_mime ||
      bytes.length !== attachment.declared_size
    ) {
      throw new AppError("UNSUPPORTED_FILE", "첨부 형식 불일치", 415);
    }
    files.push({
      name: attachment.original_name,
      mime,
      bytes,
    });
    metadata.push({
      id: attachment.id,
      verified_mime: mime,
      verified_size: bytes.length,
      sha256: await sha256(bytes),
    });
  }
  return { files, metadata };
}

function completedExperience(
  value: unknown,
  experienceId: string,
): { candidate: Record<string, unknown>; version: number } {
  const record = recordOf(value);
  const experience = recordOf(record?.experience);
  const version = record?.version;
  if (
    !record || !experience || experience.id !== experienceId ||
    experience.status !== "candidate" || typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version !== experience.version
  ) {
    throw new AppError(
      "INTERNAL_ERROR",
      "완료된 경험 검증 실패",
      500,
      true,
    );
  }
  return { candidate: experience, version };
}

async function settleJob(
  adminClient: SupabaseClient,
  lease: LeasedJob,
): Promise<JobProcessResult> {
  const attemptSettle = () =>
    adminClient.rpc("settle_analysis_job", {
      job_id: lease.jobId,
      lease_token: lease.leaseToken,
    });

  let { data, error } = await attemptSettle();
  if (error) {
    // The settlement RPC is required to be idempotent. One retry covers a lost
    // response without risking a double ticket charge.
    ({ data, error } = await attemptSettle());
  }
  if (error) {
    console.error("analysis job settle RPC 실패", {
      job_id: lease.jobId,
      code: "RPC_ERROR",
    });
    return {
      ok: false,
      job_id: lease.jobId,
      status: "settlement_pending",
      ticket_action: null,
      failure_class: "technical",
    };
  }
  const appError = appErrorFromRpc(data, "INTERNAL_ERROR");
  if (appError) {
    console.error("analysis job settle RPC 거부", {
      job_id: lease.jobId,
      code: appError.code,
    });
    return {
      ok: false,
      job_id: lease.jobId,
      status: "settlement_pending",
      ticket_action: appError.ticketAction,
      failure_class: appError.failureClass,
    };
  }
  const record = recordOf(data);
  const job = record ? nestedRecord(record, ["job", "analysis_job"]) : null;
  const result: JobProcessResult = {
    ok: true,
    job_id: lease.jobId,
    status: stringField([job, record], ["status"]) ?? "succeeded",
    ticket_action: stringField([record, job], ["ticket_action"]),
    failure_class: null,
  };
  await recordAiOpsEvent(adminClient, {
    eventType: "job_succeeded",
    requestId: lease.processingRequestId,
    clientRequestId: lease.clientRequestId,
    jobId: lease.jobId,
    experienceId: lease.experienceId,
    userId: lease.userId,
    workerId: lease.workerId,
    tierKey: lease.tierKey,
    productKey: lease.productKey,
    attemptNumber: lease.attemptNumber,
    ticketsSettled: result.ticket_action === "settled"
      ? lease.ticketCost
      : null,
  });
  return result;
}

async function storeAnalysisResult(
  adminClient: SupabaseClient,
  lease: LeasedJob,
  result: ProviderResult,
): Promise<"stored" | "unsupported" | "pending"> {
  const request = () =>
    adminClient.rpc("store_analysis_result", {
      p_experience_id: lease.experienceId,
      p_analysis_job_id: lease.jobId,
      p_analysis_product: lease.productKey,
      p_payload: result.value,
      p_internal_metadata: {
        model_identifier: result.model,
        model_policy_version: result.modelPolicyVersion,
        prompt_version: EXPERIENCE_PROMPT_VERSION,
        tool_version: EXPERIENCE_TOOL_VERSION,
        provider_request_id: result.providerRequestId,
        input_tokens: result.usage.inputTokens,
        output_tokens: result.usage.outputTokens,
        estimated_cost_usd: result.usage.estimatedCostUsd,
      },
    });

  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await request();
    if (!error) {
      const appError = appErrorFromRpc(data, "INTERNAL_ERROR");
      if (appError) throw appError;
      return "stored";
    }
    if (isMissingRpc(error)) return "unsupported";
    const deterministic = `${error.message ?? ""} ${error.details ?? ""}`
      .toUpperCase();
    if (
      deterministic.includes("INVALID_ANALYSIS") ||
      deterministic.includes("INVALID_INTERNAL_METADATA") ||
      deterministic.includes("ANALYSIS_JOB_RESULT_CONFLICT")
    ) {
      throw appErrorFromRpcFailure(error, "INTERNAL_ERROR", lease.jobId);
    }
  }
  console.error("analysis result 저장 응답 확인 실패", {
    job_id: lease.jobId,
    code: "RPC_ERROR",
  });
  return "pending";
}

async function completedLegacyRunExists(
  adminClient: SupabaseClient,
  lease: LeasedJob,
): Promise<boolean> {
  const { data: run, error: runError } = await adminClient
    .from("processing_runs")
    .select("request_id")
    .eq("experience_id", lease.experienceId)
    .eq("request_id", lease.processingRequestId)
    .eq("status", "succeeded")
    .maybeSingle();
  if (runError || !run) return false;

  const { data: experience, error: experienceError } = await adminClient
    .from("experiences")
    .select("id")
    .eq("id", lease.experienceId)
    .eq("status", "candidate")
    .maybeSingle();
  return !experienceError && Boolean(experience);
}

async function restoreLegacyAttempt(
  adminClient: SupabaseClient,
  experience: ExperienceRow,
  requestId: string,
): Promise<void> {
  if (
    !Number.isSafeInteger(experience.processing_attempts) ||
    experience.processing_attempts < 1
  ) return;

  // ponytail: 002 compatibility only; 003 ticket/job settlement replaces this
  // optimistic rollback once every deployed environment has the new RPCs.
  const { data, error } = await adminClient
    .from("experiences")
    .update({ processing_attempts: experience.processing_attempts - 1 })
    .eq("id", experience.id)
    .eq("status", "processing")
    .eq("processing_request_id", requestId)
    .eq("processing_attempts", experience.processing_attempts)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    console.error("legacy processing attempt 복구 실패", {
      experience_id: experience.id,
      code: error ? "UPDATE_ERROR" : "STATE_CHANGED",
    });
  }
}

async function processLegacyRequest(
  adminClient: SupabaseClient,
  providerConfig: ProviderConfig,
  userId: string,
  experienceId: string,
  requestId: string,
  productKey: "basic" | "precision",
): Promise<{ candidate: Record<string, unknown>; version: number }> {
  const publicModelPolicy = `product/${productKey}`;
  const { data: claimed, error: claimError } = await adminClient.rpc(
    "claim_experience_processing",
    {
      p_experience_id: experienceId,
      p_request_id: requestId,
      p_model: publicModelPolicy,
    },
  );
  if (claimError) {
    throw appErrorFromRpcFailure(claimError, "INTERNAL_ERROR");
  }
  const claimAppError = appErrorFromRpc(claimed, "INVALID_STATE");
  if (claimAppError) throw claimAppError;

  const claim = recordOf(claimed);
  const value = recordOf(claim?.experience);
  if (
    !value || value.id !== experienceId || value.user_id !== userId ||
    value.status !== "processing" ||
    value.processing_request_id !== requestId ||
    typeof value.source_text !== "string" ||
    !Number.isSafeInteger(value.version) ||
    !Number.isSafeInteger(value.processing_attempts)
  ) {
    throw new AppError(
      "INTERNAL_ERROR",
      "legacy claim 응답 검증 실패",
      500,
      true,
    );
  }
  const experience = value as unknown as ExperienceRow;

  try {
    const evidence = await verifiedEvidence(adminClient, experience);
    const result = await organizeWithProvider(
      providerConfig,
      experience.source_text,
      evidence.files,
    );
    const { data: completed, error: completeError } = await adminClient.rpc(
      "complete_experience_processing",
      {
        p_experience_id: experienceId,
        p_request_id: requestId,
        p_candidate: toLegacyCandidate(result.value),
        p_attachments: evidence.metadata,
        p_mode: "ai",
        // 002-only deployments may still expose processing_runs. Persist only
        // the product policy and never the actual provider model name.
        p_model: publicModelPolicy,
        p_input_tokens: result.usage.inputTokens,
        p_output_tokens: result.usage.outputTokens,
        p_estimated_cost_usd: result.usage.estimatedCostUsd,
      },
    );
    if (completeError) {
      throw appErrorFromRpcFailure(completeError, "INTERNAL_ERROR");
    }
    const completeAppError = appErrorFromRpc(completed, "INVALID_STATE");
    if (completeAppError) throw completeAppError;
    console.info("legacy analysis provider completed", {
      request_id: requestId,
      provider_attempts: result.providerAttempts,
      input_tokens: result.usage.inputTokens,
      output_tokens: result.usage.outputTokens,
    });
    return completedExperience(completed, experienceId);
  } catch (error) {
    const appError = error instanceof AppError
      ? error
      : error instanceof ProviderError
      ? providerAppError(error, requestId)
      : new AppError(
        "INTERNAL_ERROR",
        "예기치 않은 오류",
        500,
        true,
        "technical",
      );
    await restoreLegacyAttempt(adminClient, experience, requestId);
    await failLegacyProcessing(
      adminClient,
      {
        jobId: requestId,
        experienceId,
        processingRequestId: requestId,
      },
      appError.code,
    );
    throw appError;
  }
}

async function processLeasedJob(
  adminClient: SupabaseClient,
  lease: LeasedJob,
): Promise<JobProcessResult> {
  let analysisStored = false;
  let claimedExperience: ExperienceRow | null = null;
  let providerConfig: ProviderConfig | null = null;
  let providerStartedAt: number | null = null;
  let providerCallRecorded = false;
  try {
    await recordAiOpsEvent(adminClient, {
      eventType: "job_started",
      requestId: lease.processingRequestId,
      clientRequestId: lease.clientRequestId,
      jobId: lease.jobId,
      experienceId: lease.experienceId,
      userId: lease.userId,
      workerId: lease.workerId,
      tierKey: lease.tierKey,
      productKey: lease.productKey,
      attemptNumber: lease.attemptNumber,
    });
    await heartbeatJob(adminClient, lease);

    const { data, error } = await adminClient
      .from("experiences")
      .select(
        "id,user_id,source_text,status,version,processing_attempts,processing_request_id",
      )
      .eq("id", lease.experienceId)
      .single();
    if (error || !data) {
      throw new AppError(
        "INVALID_STATE",
        "점유 상태 조회 실패",
        409,
        false,
        "technical",
        lease.jobId,
      );
    }
    const experience = data as ExperienceRow;
    claimedExperience = experience;
    if (lease.userId && experience.user_id !== lease.userId) {
      throw new AppError(
        "INVALID_STATE",
        "점유 소유권 불일치",
        409,
        false,
        "technical",
        lease.jobId,
      );
    }
    if (
      experience.status === "candidate" &&
      await completedLegacyRunExists(adminClient, lease)
    ) {
      return await settleJob(adminClient, lease);
    }
    if (
      experience.status !== "processing" ||
      experience.processing_request_id !== lease.processingRequestId
    ) {
      throw new AppError(
        "INVALID_STATE",
        "점유 상태 불일치",
        409,
        false,
        "technical",
        lease.jobId,
      );
    }

    providerConfig = getProviderConfig(undefined, lease.productKey);
    if (!providerConfig) {
      throw new ProviderError(
        "PROVIDER_NOT_CONFIGURED",
        "AI provider 설정 누락",
        false,
        "provider_configuration",
      );
    }

    const evidence = await verifiedEvidence(adminClient, experience);
    await heartbeatJob(adminClient, lease);
    providerStartedAt = performance.now();
    const result = await organizeWithProvider(
      providerConfig,
      experience.source_text,
      evidence.files,
    );
    await recordAiOpsEvent(adminClient, {
      eventType: "provider_call",
      requestId: lease.processingRequestId,
      clientRequestId: lease.clientRequestId,
      jobId: lease.jobId,
      experienceId: lease.experienceId,
      userId: lease.userId,
      workerId: lease.workerId,
      tierKey: lease.tierKey,
      productKey: lease.productKey,
      attemptNumber: lease.attemptNumber,
      providerGenerationId: result.providerRequestId,
      providerKey: "openai",
      modelPolicyVersion: result.modelPolicyVersion,
      providerLatencyMs: Math.max(
        0,
        Math.round(performance.now() - providerStartedAt),
      ),
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      estimatedCostUsd: result.usage.estimatedCostUsd,
    });
    providerCallRecorded = true;
    await heartbeatJob(adminClient, lease);
    const storeStatus = await storeAnalysisResult(adminClient, lease, result);
    if (storeStatus === "pending") {
      return {
        ok: false,
        job_id: lease.jobId,
        status: "result_persistence_pending",
        ticket_action: "reserved",
        failure_class: "technical",
      };
    }
    analysisStored = storeStatus === "stored";

    const { data: completed, error: completeError } = await adminClient.rpc(
      "complete_experience_processing",
      {
        p_experience_id: lease.experienceId,
        p_request_id: lease.processingRequestId,
        p_candidate: toLegacyCandidate(result.value),
        p_attachments: evidence.metadata,
        p_mode: "ai",
        p_model: `product/${lease.productKey}`,
        p_input_tokens: result.usage.inputTokens,
        p_output_tokens: result.usage.outputTokens,
        p_estimated_cost_usd: result.usage.estimatedCostUsd,
      },
    );
    if (completeError) {
      throw appErrorFromRpcFailure(
        completeError,
        "INTERNAL_ERROR",
        lease.jobId,
      );
    }
    const completeAppError = appErrorFromRpc(completed, "INVALID_STATE");
    if (completeAppError) throw completeAppError;
    completedExperience(completed, lease.experienceId);

    console.info("analysis provider completed", {
      job_id: lease.jobId,
      provider_attempts: result.providerAttempts,
      input_tokens: result.usage.inputTokens,
      output_tokens: result.usage.outputTokens,
    });
  } catch (error) {
    const appError = error instanceof AppError
      ? error
      : error instanceof ProviderError
      ? providerAppError(error, lease.jobId)
      : new AppError(
        "INTERNAL_ERROR",
        "예기치 않은 오류",
        500,
        true,
        "technical",
        lease.jobId,
      );
    if (providerStartedAt !== null && !providerCallRecorded) {
      const providerError = error instanceof ProviderError ? error : null;
      await recordAiOpsEvent(adminClient, {
        eventType: "provider_call",
        requestId: lease.processingRequestId,
        clientRequestId: lease.clientRequestId,
        jobId: lease.jobId,
        experienceId: lease.experienceId,
        userId: lease.userId,
        workerId: lease.workerId,
        tierKey: lease.tierKey,
        productKey: lease.productKey,
        attemptNumber: lease.attemptNumber,
        providerKey: "openai",
        modelPolicyVersion: providerConfig?.modelPolicyVersion ?? null,
        errorCode: appError.code,
        providerLatencyMs: Math.max(
          0,
          Math.round(performance.now() - providerStartedAt),
        ),
        inputTokens: providerError?.usage.inputTokens ?? null,
        outputTokens: providerError?.usage.outputTokens ?? null,
        estimatedCostUsd: providerError?.usage.estimatedCostUsd ?? null,
      });
    }
    if (await completedLegacyRunExists(adminClient, lease)) {
      return await settleJob(adminClient, lease);
    }
    if (analysisStored) {
      return {
        ok: false,
        job_id: lease.jobId,
        status: "candidate_persistence_pending",
        ticket_action: "reserved",
        failure_class: appError.failureClass,
      };
    }
    if (
      appError.failureClass === "provider_configuration" &&
      claimedExperience
    ) {
      await restoreLegacyAttempt(
        adminClient,
        claimedExperience,
        lease.processingRequestId,
      );
    }
    return await failAnalysisJob(adminClient, lease, appError);
  }

  // Candidate persistence succeeded. A settlement transport failure must not
  // convert that candidate into a failed/refunded job.
  return await settleJob(adminClient, lease);
}

async function leaseSpecificJob(
  adminClient: SupabaseClient,
  jobId: string,
  workerId: string,
): Promise<LeasedJob | null> {
  const { data, error } = await adminClient.rpc("lease_analysis_job", {
    job_id: jobId,
    worker_id: workerId,
  });
  if (error) {
    console.error("analysis job fast-path lease 실패", {
      job_id: jobId,
      code: "RPC_ERROR",
    });
    return null;
  }
  return parseLeasedJob(data, workerId);
}

async function drainJobs(
  adminClient: SupabaseClient,
  workerId: string,
  maxJobs: number,
): Promise<JobProcessResult[]> {
  const results: JobProcessResult[] = [];
  for (let index = 0; index < maxJobs; index++) {
    const { data, error } = await adminClient.rpc(
      "lease_next_analysis_job",
      { worker_id: workerId },
    );
    if (error) {
      throw appErrorFromRpcFailure(error, "INTERNAL_ERROR");
    }
    const appError = appErrorFromRpc(data, "INTERNAL_ERROR");
    if (appError) throw appError;
    const lease = parseLeasedJob(data, workerId);
    if (!lease) break;
    results.push(await processLeasedJob(adminClient, lease));
  }
  return results;
}

async function candidateResponse(
  req: Request,
  userClient: SupabaseClient,
  clientRequestId: string,
  jobId: string,
  experienceId: string,
  ticketAction: string | null = "settled",
): Promise<Response> {
  const { data: candidate, error } = await userClient
    .from("experiences")
    .select(
      "id,title,category,activity_type,activity_date,organization,description,evidence_type,confidence,needs_confirmation,status,version",
    )
    .eq("id", experienceId)
    .eq("status", "candidate")
    .single();
  if (
    error || !candidate || !Number.isSafeInteger(candidate.version) ||
    candidate.version < 1
  ) {
    throw new AppError(
      "CANDIDATE_NOT_PERSISTED",
      "완료된 후보 조회 실패",
      409,
      true,
      "technical",
      jobId,
      "succeeded",
      ticketAction,
    );
  }
  return json(req, {
    ok: true,
    request_id: clientRequestId,
    job_id: jobId,
    mode: "ai",
    experience_id: experienceId,
    version: candidate.version,
    status: "candidate",
    candidate,
    ticket_action: ticketAction,
  });
}

function terminalJobError(job: AnalysisJobRow): AppError | null {
  if (!["failed", "cancelled", "expired"].includes(job.status)) return null;
  const code = codeFromUnknown(job.failure_code, "INTERNAL_ERROR");
  return new AppError(
    code,
    ERROR_MESSAGES[code],
    statusForCode(code),
    retryableCode(code),
    job.failure_class ?? failureClassForCode(code),
    job.id,
    job.status,
    "refunded",
  );
}

Deno.serve(async (req) => {
  const requestId = crypto.randomUUID();
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new AppError("INTERNAL_ERROR", "Supabase 설정 누락", 500, true);
    }

    const authorization = req.headers.get("authorization");
    const serviceRequest = authorization === `Bearer ${serviceRoleKey}`;
    if (!isOriginAllowed(req, serviceRequest)) {
      throw new AppError(
        "ORIGIN_NOT_ALLOWED",
        "허용되지 않은 요청 출처",
        403,
        false,
        "authorization",
      );
    }
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders(req) });
    }
    if (req.method !== "POST") {
      throw new AppError("INVALID_REQUEST", "POST 필요", 405);
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json() as Record<string, unknown>;
    } catch {
      throw new AppError("INVALID_REQUEST", "JSON 필요", 400);
    }

    const adminClient: SupabaseClient = createClient(
      supabaseUrl,
      serviceRoleKey,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    if (body.action === "drain") {
      if (!serviceRequest) {
        throw new AppError(
          "AUTH_REQUIRED",
          "service role 필요",
          401,
          false,
          "authentication",
        );
      }
      const requestedMax = typeof body.max_jobs === "number"
        ? Math.floor(body.max_jobs)
        : 1;
      const maxJobs = Math.min(
        MAX_DRAIN_JOBS,
        Math.max(1, requestedMax),
      );
      const results = await drainJobs(
        adminClient,
        crypto.randomUUID(),
        maxJobs,
      );
      return json(req, {
        ok: true,
        request_id: requestId,
        status: "drained",
        processed: results.length,
        results,
      });
    }

    if (!authorization?.toLowerCase().startsWith("bearer ")) {
      throw new AppError(
        "AUTH_REQUIRED",
        "Bearer token 필요",
        401,
        false,
        "authentication",
      );
    }
    const userClient: SupabaseClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth
      .getUser();
    if (authError || !authData.user) {
      throw new AppError(
        "AUTH_REQUIRED",
        "인증 실패",
        401,
        false,
        "authentication",
      );
    }

    const experienceId = typeof body.experience_id === "string"
      ? body.experience_id
      : "";
    const clientRequestId = body.client_request_id === undefined
      ? crypto.randomUUID()
      : typeof body.client_request_id === "string"
      ? body.client_request_id
      : "";
    const productKey = body.product_key === undefined
      ? "basic"
      : body.product_key;
    if (
      !UUID_PATTERN.test(experienceId) ||
      !UUID_PATTERN.test(clientRequestId) ||
      productKey !== "basic" && productKey !== "precision"
    ) {
      throw new AppError("INVALID_REQUEST", "입력 검증 실패", 400);
    }

    let job = await findOwnedJob(
      adminClient,
      authData.user.id,
      clientRequestId,
    );
    if (
      job &&
      (job.experience_id !== experienceId || job.product_key !== productKey)
    ) {
      throw new AppError(
        "IDEMPOTENCY_KEY_REUSED",
        "요청 식별자 재사용",
        409,
      );
    }
    if (job?.status === "succeeded") {
      return await candidateResponse(
        req,
        userClient,
        clientRequestId,
        job.id,
        experienceId,
      );
    }
    const existingTerminalError = job ? terminalJobError(job) : null;
    if (existingTerminalError) throw existingTerminalError;

    let startImmediately = true;
    if (!job) {
      // Admission applies only before the first ticket reservation. Replays
      // must still be able to observe their already accepted durable job.
      const providerConfig = getProviderConfig(undefined, productKey);
      if (!providerConfig) {
        throw new AppError(
          "PROVIDER_NOT_CONFIGURED",
          "AI provider 설정 누락",
          503,
          false,
          "provider_configuration",
          null,
          "rejected",
          "not_reserved",
        );
      }
      const hasAttachments = await ownedExperienceHasAttachments(
        adminClient,
        authData.user.id,
        experienceId,
      );
      const admission = await checkAiAdmission(
        adminClient,
        authData.user.id,
        productKey,
        providerConfig,
        hasAttachments,
      );
      startImmediately = admission.startImmediately;

      const { data: enqueued, error: enqueueError } = await userClient.rpc(
        "enqueue_analysis_job",
        {
          experience_id: experienceId,
          client_request_id: clientRequestId,
          product_key: productKey,
        },
      );
      if (enqueueError) {
        if (isMissingRpc(enqueueError)) {
          const legacy = await processLegacyRequest(
            adminClient,
            providerConfig,
            authData.user.id,
            experienceId,
            clientRequestId,
            productKey,
          );
          return json(req, {
            ok: true,
            request_id: clientRequestId,
            mode: "ai",
            experience_id: experienceId,
            version: legacy.version,
            status: "candidate",
            candidate: legacy.candidate,
          });
        }
        throw appErrorFromRpcFailure(enqueueError, "INTERNAL_ERROR");
      }
      const enqueueAppError = appErrorFromRpc(enqueued, "INVALID_STATE");
      if (enqueueAppError) throw enqueueAppError;
      const enqueuedJob = parseEnqueuedJob(enqueued);
      job = await findOwnedJob(
        adminClient,
        authData.user.id,
        clientRequestId,
      );
      if (!job || job.id !== enqueuedJob.jobId) {
        throw new AppError(
          "INTERNAL_ERROR",
          "접수된 분석 상태 조회 실패",
          500,
          true,
        );
      }
      await recordAiOpsEvent(adminClient, {
        eventType: "job_enqueued",
        requestId: job.processing_request_id,
        clientRequestId,
        jobId: job.id,
        experienceId,
        userId: authData.user.id,
        tierKey: job.plan_tier,
        productKey,
        ticketsReserved: enqueuedJob.ticketAction === "reserved"
          ? job.ticket_cost
          : null,
      });
    }

    if (job.status === "succeeded") {
      return await candidateResponse(
        req,
        userClient,
        clientRequestId,
        job.id,
        experienceId,
      );
    }
    const terminalError = terminalJobError(job);
    if (terminalError) throw terminalError;
    if (!startImmediately) {
      return json(req, {
        ok: true,
        request_id: clientRequestId,
        job_id: job.id,
        experience_id: experienceId,
        mode: "ai",
        status: job.status,
        product_key: productKey,
        ticket_action: "reserved",
        failure_class: null,
        retry_after_ms: 750,
      }, 202);
    }

    const lease = await leaseSpecificJob(
      adminClient,
      job.id,
      crypto.randomUUID(),
    );
    if (lease) {
      const processed = await processLeasedJob(adminClient, lease);
      if (processed.ok) {
        return await candidateResponse(
          req,
          userClient,
          clientRequestId,
          job.id,
          experienceId,
          processed.ticket_action,
        );
      }
      if (processed.status === "failed" && processed.error_code) {
        throw new AppError(
          processed.error_code,
          ERROR_MESSAGES[processed.error_code],
          statusForCode(processed.error_code),
          retryableCode(processed.error_code),
          processed.failure_class ??
            failureClassForCode(processed.error_code),
          job.id,
          processed.status,
          processed.ticket_action,
        );
      }
      return json(req, {
        ok: true,
        request_id: clientRequestId,
        job_id: job.id,
        experience_id: experienceId,
        mode: "ai",
        status: processed.status,
        product_key: productKey,
        ticket_action: processed.ticket_action,
        failure_class: processed.failure_class,
        retry_after_ms: 750,
      }, 202);
    }

    job = await findOwnedJob(
      adminClient,
      authData.user.id,
      clientRequestId,
    );
    if (!job) {
      throw new AppError("JOB_NOT_FOUND", "분석 작업 누락", 404, true);
    }
    if (job.status === "succeeded") {
      return await candidateResponse(
        req,
        userClient,
        clientRequestId,
        job.id,
        experienceId,
      );
    }
    const refreshedTerminalError = terminalJobError(job);
    if (refreshedTerminalError) throw refreshedTerminalError;
    return json(req, {
      ok: true,
      request_id: clientRequestId,
      job_id: job.id,
      experience_id: experienceId,
      mode: "ai",
      status: job.status,
      product_key: productKey,
      ticket_action: "reserved",
      failure_class: null,
      retry_after_ms: 750,
    }, 202);
  } catch (error) {
    const appError = error instanceof AppError
      ? error
      : error instanceof ProviderError
      ? providerAppError(error, "")
      : new AppError("INTERNAL_ERROR", "예기치 않은 오류", 500, true);
    return errorResponse(req, appError, requestId);
  }
});
