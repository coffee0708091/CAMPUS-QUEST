import {
  ACTIVITY_TYPES,
  CATEGORIES,
  EVIDENCE_TYPES,
  type StructuredExperience,
  StructuredOutputError,
  validateStructuredExperience,
} from "./schema.ts";

export type AnalysisProduct = "basic" | "precision";

export type ExperienceAnalysis = {
  title: string;
  summary: string;
  classification: Omit<
    StructuredExperience,
    "title" | "description"
  >;
  keywords: string[];
  traits: string[];
  competencies: string[];
  details: {
    description: string;
    activity_connections: string[];
    senior_comparison: string | null;
  };
};

export type ExperienceProviderOutput =
  | { decision: "accept"; candidate: ExperienceAnalysis }
  | { decision: "reject_prompt_injection"; candidate: null };

const CLASSIFICATION_KEYS = [
  "activity_date",
  "activity_type",
  "category",
  "confidence",
  "evidence_type",
  "needs_confirmation",
  "organization",
].sort();
const DETAILS_KEYS = [
  "activity_connections",
  "description",
  "senior_comparison",
].sort();
const ANALYSIS_KEYS = [
  "classification",
  "competencies",
  "details",
  "keywords",
  "summary",
  "title",
  "traits",
].sort();

function stringArraySchema(maxItems: number, maxLength: number) {
  return {
    type: "array",
    maxItems,
    items: { type: "string", minLength: 1, maxLength },
  } as const;
}

export function experienceAnalysisJsonSchema(product: AnalysisProduct) {
  const precision = product === "precision";
  return {
    type: "object",
    additionalProperties: false,
    required: ANALYSIS_KEYS,
    properties: {
      title: { type: "string", minLength: 1, maxLength: 120 },
      summary: { type: "string", minLength: 1, maxLength: 1_000 },
      classification: {
        type: "object",
        additionalProperties: false,
        required: CLASSIFICATION_KEYS,
        properties: {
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
          evidence_type: { type: "string", enum: [...EVIDENCE_TYPES] },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          needs_confirmation: { type: "boolean" },
        },
      },
      keywords: stringArraySchema(30, 80),
      traits: stringArraySchema(precision ? 20 : 0, 120),
      competencies: stringArraySchema(precision ? 20 : 0, 120),
      details: {
        type: "object",
        additionalProperties: false,
        required: DETAILS_KEYS,
        properties: {
          description: { type: "string", minLength: 1, maxLength: 500 },
          activity_connections: stringArraySchema(precision ? 10 : 0, 120),
          senior_comparison: precision
            ? {
              anyOf: [
                { type: "string", minLength: 1, maxLength: 1_000 },
                { type: "null" },
              ],
            }
            : { type: "null" },
        },
      },
    },
  } as const;
}

export function experienceProviderOutputJsonSchema(product: AnalysisProduct) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["decision", "candidate"],
    properties: {
      decision: {
        type: "string",
        enum: ["accept", "reject_prompt_injection"],
      },
      candidate: {
        anyOf: [experienceAnalysisJsonSchema(product), { type: "null" }],
      },
    },
  } as const;
}

function record(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new StructuredOutputError(message);
  }
  return value as Record<string, unknown>;
}

function exactKeys(
  value: Record<string, unknown>,
  expected: string[],
  message: string,
): void {
  if (
    JSON.stringify(Object.keys(value).sort()) !== JSON.stringify(expected)
  ) {
    throw new StructuredOutputError(message);
  }
}

function boundedString(
  value: unknown,
  maximum: number,
  message: string,
): string {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized || normalized.length > maximum) {
    throw new StructuredOutputError(message);
  }
  return normalized;
}

function boundedStrings(
  value: unknown,
  maximumItems: number,
  maximumLength: number,
  message: string,
): string[] {
  if (!Array.isArray(value) || value.length > maximumItems) {
    throw new StructuredOutputError(message);
  }
  return value.map((item) => boundedString(item, maximumLength, message));
}

export function validateExperienceAnalysis(
  value: unknown,
  product: AnalysisProduct,
): ExperienceAnalysis {
  const analysis = record(value, "AI 분석 결과가 객체가 아닙니다.");
  exactKeys(analysis, ANALYSIS_KEYS, "AI 분석 결과 필드가 정확하지 않습니다.");
  const title = boundedString(
    analysis.title,
    120,
    "AI 제목이 올바르지 않습니다.",
  );
  const summary = boundedString(
    analysis.summary,
    1_000,
    "AI 요약이 올바르지 않습니다.",
  );

  const classification = record(
    analysis.classification,
    "AI 분류가 객체가 아닙니다.",
  );
  exactKeys(
    classification,
    CLASSIFICATION_KEYS,
    "AI 분류 필드가 정확하지 않습니다.",
  );
  const details = record(analysis.details, "AI 상세 결과가 객체가 아닙니다.");
  exactKeys(details, DETAILS_KEYS, "AI 상세 결과 필드가 정확하지 않습니다.");
  const description = boundedString(
    details.description,
    500,
    "AI 설명이 올바르지 않습니다.",
  );
  const legacy = validateStructuredExperience({
    title,
    description,
    ...classification,
  });

  const precision = product === "precision";
  const traits = boundedStrings(
    analysis.traits,
    precision ? 20 : 0,
    120,
    "AI 특성 목록이 올바르지 않습니다.",
  );
  const competencies = boundedStrings(
    analysis.competencies,
    precision ? 20 : 0,
    120,
    "AI 역량 목록이 올바르지 않습니다.",
  );
  const activityConnections = boundedStrings(
    details.activity_connections,
    precision ? 10 : 0,
    120,
    "AI 활동 연결 목록이 올바르지 않습니다.",
  );
  const seniorComparison = details.senior_comparison === null
    ? null
    : boundedString(
      details.senior_comparison,
      1_000,
      "AI 선배 비교가 올바르지 않습니다.",
    );
  if (!precision && seniorComparison !== null) {
    throw new StructuredOutputError(
      "기본 분석에는 선배 비교가 포함될 수 없습니다.",
    );
  }

  return {
    title,
    summary,
    classification: {
      category: legacy.category,
      activity_type: legacy.activity_type,
      activity_date: legacy.activity_date,
      organization: legacy.organization,
      evidence_type: legacy.evidence_type,
      confidence: legacy.confidence,
      needs_confirmation: legacy.needs_confirmation,
    },
    keywords: boundedStrings(
      analysis.keywords,
      30,
      80,
      "AI 키워드 목록이 올바르지 않습니다.",
    ),
    traits,
    competencies,
    details: {
      description,
      activity_connections: activityConnections,
      senior_comparison: seniorComparison,
    },
  };
}

export function validateExperienceProviderOutput(
  value: unknown,
  product: AnalysisProduct,
): ExperienceProviderOutput {
  const output = record(value, "AI 결과 envelope가 객체가 아닙니다.");
  exactKeys(
    output,
    ["candidate", "decision"],
    "AI 결과 envelope 필드가 정확하지 않습니다.",
  );
  if (output.decision === "reject_prompt_injection") {
    if (output.candidate !== null) {
      throw new StructuredOutputError(
        "인젝션 거부 결과에는 후보가 없어야 합니다.",
      );
    }
    return { decision: "reject_prompt_injection", candidate: null };
  }
  if (output.decision !== "accept") {
    throw new StructuredOutputError("AI 판단 값이 올바르지 않습니다.");
  }
  return {
    decision: "accept",
    candidate: validateExperienceAnalysis(output.candidate, product),
  };
}

export function toLegacyCandidate(
  analysis: ExperienceAnalysis,
): StructuredExperience {
  return {
    title: analysis.title,
    description: analysis.details.description,
    ...analysis.classification,
  };
}

export { StructuredOutputError };
