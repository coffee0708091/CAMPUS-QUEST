import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  StructuredOutputError,
  validateStructuredExperience,
  validateStructuredProviderOutput,
} from "./schema.ts";

const validCandidate = {
  title: "교내 해커톤 참가",
  category: "project",
  activity_type: "competition",
  activity_date: "2026-07-22",
  organization: "고려대학교",
  description: "팀과 함께 캠퍼스 생활 기록 서비스를 만들었다.",
  evidence_type: "photo",
  confidence: 0.88,
  needs_confirmation: true,
} as const;

Deno.test("AI 후보의 허용 필드를 정규화한다", () => {
  const value = validateStructuredExperience({
    ...validCandidate,
    title: `  ${validCandidate.title}  `,
  });
  assertEquals(value.title, validCandidate.title);
  assertEquals(value.category, "project");
});

Deno.test("AI 후보에 알 수 없는 필드가 있으면 거부한다", () => {
  assertThrows(
    () => validateStructuredExperience({ ...validCandidate, invented: true }),
    StructuredOutputError,
  );
});

Deno.test("존재하지 않는 날짜는 거부한다", () => {
  assertThrows(
    () =>
      validateStructuredExperience({
        ...validCandidate,
        activity_date: "2026-02-31",
      }),
    StructuredOutputError,
  );
});

Deno.test("enum 밖의 분류는 거부한다", () => {
  assertThrows(
    () =>
      validateStructuredExperience({ ...validCandidate, category: "private" }),
    StructuredOutputError,
  );
});

Deno.test("provider accept envelope에서 기존 9필드 후보만 반환한다", () => {
  const output = validateStructuredProviderOutput({
    decision: "accept",
    candidate: validCandidate,
  });
  assertEquals(output, {
    decision: "accept",
    candidate: validCandidate,
  });
});

Deno.test("provider 인젝션 거부 envelope는 candidate null만 허용한다", () => {
  assertEquals(
    validateStructuredProviderOutput({
      decision: "reject_prompt_injection",
      candidate: null,
    }),
    {
      decision: "reject_prompt_injection",
      candidate: null,
    },
  );

  assertThrows(
    () =>
      validateStructuredProviderOutput({
        decision: "reject_prompt_injection",
        candidate: validCandidate,
      }),
    StructuredOutputError,
  );
});

Deno.test("provider accept envelope에는 유효한 candidate가 필요하다", () => {
  assertThrows(
    () =>
      validateStructuredProviderOutput({
        decision: "accept",
        candidate: null,
      }),
    StructuredOutputError,
  );
});
