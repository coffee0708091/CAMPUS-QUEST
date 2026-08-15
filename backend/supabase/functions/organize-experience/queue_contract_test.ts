function assertIncludes(source: string, expected: string, message: string) {
  if (!source.includes(expected)) throw new Error(message);
}

const edge = await Deno.readTextFile(
  new URL("./index.ts", import.meta.url),
);
const ticketMigration = await Deno.readTextFile(
  new URL(
    "../../migrations/202607230003_ticket_jobs.sql",
    import.meta.url,
  ),
);
const opsMigration = await Deno.readTextFile(
  new URL(
    "../../migrations/202607230006_ops_cost_controls.sql",
    import.meta.url,
  ),
);

Deno.test("idempotent terminal 재호출은 candidate 또는 명시적 실패로 수렴한다", () => {
  const lookup = edge.indexOf("let job = await findOwnedJob");
  const admission = edge.indexOf("const admission = await checkAiAdmission");
  if (lookup < 0 || admission < 0 || lookup >= admission) {
    throw new Error("기존 job 확인이 신규 admission보다 먼저 실행되지 않는다");
  }
  assertIncludes(
    edge,
    'job?.status === "succeeded"',
    "성공 job candidate 복구 경로가 없다",
  );
  assertIncludes(
    edge,
    '["failed", "cancelled", "expired"]',
    "terminal 실패 상태가 명시적으로 처리되지 않는다",
  );
});

Deno.test("ops admission/event는 006 시그니처와 003 티켓 계약을 따른다", () => {
  assertIncludes(
    opsMigration,
    "create or replace function public.check_ai_admission(\n  p_user_id uuid,\n  p_product_key text,\n  p_as_of timestamptz default now()",
    "check_ai_admission 시그니처가 바뀌었다",
  );
  assertIncludes(
    opsMigration,
    "create or replace function public.record_ai_ops_event(",
    "record_ai_ops_event가 없다",
  );
  assertIncludes(
    edge,
    'const expectedTicketCost = productKey === "precision" ? 3 : 1;',
    "Edge의 1/3 티켓 검증이 없다",
  );
  assertIncludes(
    edge,
    'stringField([policy], ["provider_key"]) !== "openai"',
    "Edge의 OpenAI provider 정책 검증이 없다",
  );
  assertIncludes(
    edge,
    'stringField([policy], ["model_identifier"]) !== providerConfig.model',
    "Edge의 고정 모델 정책 검증이 없다",
  );
  assertIncludes(
    ticketMigration,
    "v_ticket_cost := case v_product_key when 'precision' then 3 else 1 end;",
    "003의 1/3 티켓 계약이 바뀌었다",
  );
  assertIncludes(
    edge,
    'eventType: "provider_call"',
    "provider 실행 관측이 없다",
  );
});

Deno.test("OpenAI 키 누락은 외부 호출 전에 AI_NOT_CONFIGURED로 종료한다", () => {
  assertIncludes(
    edge,
    'AI_NOT_CONFIGURED: "AI 설정이 없어 분석 요청을 시작하지 않았습니다."',
    "키 누락 오류가 명시적이지 않다",
  );
  const admissionLookup = edge.indexOf(
    "const providerConfig = getProviderConfig(undefined, productKey)",
  );
  const admissionMissing = edge.indexOf(
    '"AI_NOT_CONFIGURED"',
    admissionLookup,
  );
  const enqueue = edge.indexOf('"enqueue_analysis_job"', admissionLookup);
  const workerLookup = edge.indexOf(
    "providerConfig = getProviderConfig(undefined, lease.productKey)",
  );
  const workerMissing = edge.indexOf('"AI_NOT_CONFIGURED"', workerLookup);
  const providerCall = edge.indexOf("organizeWithProvider(", workerLookup);
  if (
    admissionLookup < 0 || admissionMissing < 0 || enqueue < 0 ||
    admissionMissing >= enqueue || workerLookup < 0 || workerMissing < 0 ||
    providerCall < 0 || workerMissing >= providerCall
  ) {
    throw new Error(
      "키 누락 검사가 작업 생성과 provider 호출보다 먼저 실행되지 않는다",
    );
  }
});

Deno.test("lease/drain은 service role 경계를 유지한다", () => {
  assertIncludes(
    edge,
    'if (body.action === "drain")',
    "bounded drain 경로가 없다",
  );
  assertIncludes(
    edge,
    "if (!serviceRequest)",
    "drain의 service role 검사가 없다",
  );
  assertIncludes(
    ticketMigration,
    "grant execute on function public.lease_analysis_job(uuid, uuid)\n  to service_role;",
    "lease RPC가 service role 전용이 아니다",
  );
});

Deno.test("완료 RPC 응답 유실은 저장 대기보다 먼저 정산 복구한다", () => {
  const processor = edge.indexOf("async function processLeasedJob");
  const catchStart = edge.indexOf(
    "const appError = error instanceof AppError",
    processor,
  );
  const completed = edge.indexOf(
    "if (await completedLegacyRunExists(adminClient, lease))",
    catchStart,
  );
  const stored = edge.indexOf("if (analysisStored)", catchStart);
  if (catchStart < 0 || completed < 0 || stored < 0 || completed >= stored) {
    throw new Error("완료 상태 재조회가 candidate 저장 대기보다 늦다");
  }
});
