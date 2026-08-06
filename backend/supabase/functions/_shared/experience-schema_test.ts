import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  type ExperienceAnalysis,
  experienceProviderOutputJsonSchema,
  StructuredOutputError,
  toLegacyCandidate,
  validateExperienceProviderOutput,
} from "./experience-schema.ts";

const classification = {
  category: "project",
  activity_type: "competition",
  activity_date: "2026-07-22",
  organization: "고려대학교",
  evidence_type: "photo",
  confidence: 0.88,
  needs_confirmation: true,
} as const;

const basicCandidate: ExperienceAnalysis = {
  title: "교내 해커톤 참가",
  summary: "팀과 캠퍼스 생활 기록 서비스를 만들었다.",
  classification,
  keywords: ["해커톤", "팀 프로젝트"],
  traits: [],
  competencies: [],
  details: {
    description: "팀과 함께 캠퍼스 생활 기록 서비스를 만들었다.",
    activity_connections: [],
    senior_comparison: null,
  },
};

Deno.test("basic strict schema는 정밀 분석 필드를 빈 값으로 제한한다", () => {
  const schema = experienceProviderOutputJsonSchema("basic");
  const candidate = schema.properties.candidate.anyOf[0];
  assertEquals(candidate.properties.traits.maxItems, 0);
  assertEquals(
    candidate.properties.details.properties.activity_connections.maxItems,
    0,
  );
  assertEquals(
    validateExperienceProviderOutput({
      decision: "accept",
      candidate: basicCandidate,
    }, "basic"),
    { decision: "accept", candidate: basicCandidate },
  );
});

Deno.test("precision 결과만 역량·활동 연결·선배 비교를 허용한다", () => {
  const precision: ExperienceAnalysis = {
    ...basicCandidate,
    traits: ["끈기"],
    competencies: ["협업"],
    details: {
      ...basicCandidate.details,
      activity_connections: ["기존 웹 프로젝트"],
      senior_comparison: "유사 진로 선배보다 배포 경험을 더 쌓을 필요가 있다.",
    },
  };
  assertEquals(
    validateExperienceProviderOutput({
      decision: "accept",
      candidate: precision,
    }, "precision"),
    { decision: "accept", candidate: precision },
  );
  assertThrows(
    () =>
      validateExperienceProviderOutput({
        decision: "accept",
        candidate: precision,
      }, "basic"),
    StructuredOutputError,
  );
});

Deno.test("strict 분석 결과에서 기존 9필드 후보를 손실 없이 파생한다", () => {
  const output = validateExperienceProviderOutput({
    decision: "accept",
    candidate: basicCandidate,
  }, "basic");
  if (output.decision !== "accept") throw new Error("accept 결과 필요");
  assertEquals(toLegacyCandidate(output.candidate), {
    title: basicCandidate.title,
    description: basicCandidate.details.description,
    ...classification,
  });
});

Deno.test("알 수 없는 분석 필드와 잘못된 인젝션 envelope를 거부한다", () => {
  assertThrows(
    () =>
      validateExperienceProviderOutput({
        decision: "accept",
        candidate: { ...basicCandidate, invented: true },
      }, "basic"),
    StructuredOutputError,
  );
  assertThrows(
    () =>
      validateExperienceProviderOutput({
        decision: "reject_prompt_injection",
        candidate: basicCandidate,
      }, "basic"),
    StructuredOutputError,
  );
});
