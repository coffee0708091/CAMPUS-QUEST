export const CATEGORIES = [
  "study",
  "play",
  "community",
  "project",
  "career",
] as const;

export const ACTIVITY_TYPES = [
  "project",
  "competition",
  "club",
  "course",
  "volunteer",
  "internship",
  "part_time",
  "research",
  "certificate",
  "other",
] as const;

export const EVIDENCE_TYPES = [
  "participation_document",
  "result_document",
  "certificate",
  "photo",
  "presentation",
  "link",
  "text_only",
  "other",
] as const;

export type ExperienceCategory = (typeof CATEGORIES)[number];
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export type StructuredExperience = {
  title: string;
  category: ExperienceCategory;
  activity_type: ActivityType;
  activity_date: string | null;
  organization: string | null;
  description: string;
  evidence_type: EvidenceType;
  confidence: number;
  needs_confirmation: boolean;
};

export type StructuredProviderOutput =
  | {
    decision: "accept";
    candidate: StructuredExperience;
  }
  | {
    decision: "reject_prompt_injection";
    candidate: null;
  };

const RESULT_KEYS = [
  "activity_date",
  "activity_type",
  "category",
  "confidence",
  "description",
  "evidence_type",
  "needs_confirmation",
  "organization",
  "title",
].sort();

export const structuredExperienceJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: RESULT_KEYS,
  properties: {
    title: { type: "string", minLength: 1, maxLength: 120 },
    category: { type: "string", enum: [...CATEGORIES] },
    activity_type: { type: "string", enum: [...ACTIVITY_TYPES] },
    activity_date: {
      anyOf: [
        { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        { type: "null" },
      ],
    },
    organization: {
      anyOf: [{ type: "string", maxLength: 120 }, { type: "null" }],
    },
    description: { type: "string", minLength: 1, maxLength: 500 },
    evidence_type: { type: "string", enum: [...EVIDENCE_TYPES] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    needs_confirmation: { type: "boolean" },
  },
} as const;

export const structuredProviderOutputJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["decision", "candidate"],
  properties: {
    decision: {
      type: "string",
      enum: ["accept", "reject_prompt_injection"],
    },
    candidate: {
      anyOf: [
        structuredExperienceJsonSchema,
        { type: "null" },
      ],
    },
  },
} as const;

export class StructuredOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StructuredOutputError";
  }
}

function isValidDate(value: string | null): boolean {
  if (value === null) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === value;
}

function isMember<T extends readonly string[]>(
  values: T,
  value: unknown,
): value is T[number] {
  return typeof value === "string" && values.includes(value);
}

export function validateStructuredExperience(
  value: unknown,
): StructuredExperience {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new StructuredOutputError("AI 결과가 객체가 아닙니다.");
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (JSON.stringify(keys) !== JSON.stringify(RESULT_KEYS)) {
    throw new StructuredOutputError("AI 결과 필드가 정확하지 않습니다.");
  }

  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (title.length < 1 || title.length > 120) {
    throw new StructuredOutputError("AI 제목이 올바르지 않습니다.");
  }
  if (!isMember(CATEGORIES, record.category)) {
    throw new StructuredOutputError("AI 카테고리가 올바르지 않습니다.");
  }
  if (!isMember(ACTIVITY_TYPES, record.activity_type)) {
    throw new StructuredOutputError("AI 활동 유형이 올바르지 않습니다.");
  }
  if (
    (record.activity_date !== null &&
      typeof record.activity_date !== "string") ||
    !isValidDate(record.activity_date as string | null)
  ) {
    throw new StructuredOutputError("AI 날짜가 올바르지 않습니다.");
  }
  if (
    record.organization !== null &&
    (typeof record.organization !== "string" ||
      record.organization.trim().length > 120)
  ) {
    throw new StructuredOutputError("AI 기관명이 올바르지 않습니다.");
  }
  const description = typeof record.description === "string"
    ? record.description.trim()
    : "";
  if (description.length < 1 || description.length > 500) {
    throw new StructuredOutputError("AI 설명이 올바르지 않습니다.");
  }
  if (!isMember(EVIDENCE_TYPES, record.evidence_type)) {
    throw new StructuredOutputError("AI 증빙 유형이 올바르지 않습니다.");
  }
  if (
    typeof record.confidence !== "number" ||
    !Number.isFinite(record.confidence) ||
    record.confidence < 0 ||
    record.confidence > 1
  ) {
    throw new StructuredOutputError("AI 신뢰도가 올바르지 않습니다.");
  }
  if (typeof record.needs_confirmation !== "boolean") {
    throw new StructuredOutputError("AI 확인 여부가 올바르지 않습니다.");
  }

  return {
    title,
    category: record.category,
    activity_type: record.activity_type,
    activity_date: record.activity_date as string | null,
    organization: typeof record.organization === "string"
      ? record.organization.trim() || null
      : null,
    description,
    evidence_type: record.evidence_type,
    confidence: record.confidence,
    needs_confirmation: record.needs_confirmation,
  };
}

export function validateStructuredProviderOutput(
  value: unknown,
): StructuredProviderOutput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new StructuredOutputError("AI 결과 envelope가 객체가 아닙니다.");
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (JSON.stringify(keys) !== JSON.stringify(["candidate", "decision"])) {
    throw new StructuredOutputError(
      "AI 결과 envelope 필드가 정확하지 않습니다.",
    );
  }

  if (record.decision === "reject_prompt_injection") {
    if (record.candidate !== null) {
      throw new StructuredOutputError(
        "인젝션 거부 결과에는 후보가 없어야 합니다.",
      );
    }
    return {
      decision: "reject_prompt_injection",
      candidate: null,
    };
  }

  if (record.decision !== "accept") {
    throw new StructuredOutputError("AI 판단 값이 올바르지 않습니다.");
  }

  return {
    decision: "accept",
    candidate: validateStructuredExperience(record.candidate),
  };
}
