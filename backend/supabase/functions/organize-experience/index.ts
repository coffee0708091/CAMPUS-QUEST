import { createClient } from "npm:@supabase/supabase-js@2";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const CATEGORIES = new Set([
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
]);
const EVIDENCE_TYPES = new Set([
  "participation_document",
  "result_document",
  "certificate",
  "photo",
  "presentation",
  "link",
  "text_only",
  "other",
]);
const RESULT_KEYS = [
  "activity_date",
  "category",
  "confidence",
  "description",
  "evidence_type",
  "needs_confirmation",
  "organization",
  "study_play",
  "title",
].sort();

type ExperienceRow = {
  id: string;
  user_id: string;
  source_text: string;
  file_path: string | null;
  file_name: string | null;
};

type StructuredExperience = {
  title: string;
  category: string;
  study_play: "study" | "play";
  activity_date: string | null;
  organization: string | null;
  description: string;
  evidence_type: string;
  confidence: number;
  needs_confirmation: boolean;
};

const resultSchema = {
  type: "object",
  additionalProperties: false,
  required: RESULT_KEYS,
  properties: {
    title: { type: "string", minLength: 1, maxLength: 120 },
    category: { type: "string", enum: [...CATEGORIES] },
    study_play: { type: "string", enum: ["study", "play"] },
    activity_date: {
      anyOf: [{ type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, {
        type: "null",
      }],
    },
    organization: {
      anyOf: [{ type: "string", maxLength: 120 }, { type: "null" }],
    },
    description: { type: "string", minLength: 1, maxLength: 320 },
    evidence_type: { type: "string", enum: [...EVIDENCE_TYPES] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    needs_confirmation: { type: "boolean" },
  },
};

function corsHeaders(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  const allowed = (Deno.env.get("APP_ORIGINS") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const allowOrigin = allowed.length === 0
    ? "*"
    : allowed.includes(origin)
    ? origin
    : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function detectedMime(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 &&
    bytes[2] === 0x44 && bytes[3] === 0x46
  ) {
    return "application/pdf";
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)),
    );
  }
  return btoa(binary);
}

function validDate(value: string | null) {
  if (value === null) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === value;
}

function validateStructured(value: unknown): StructuredExperience {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("AI 결과가 객체가 아닙니다.");
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (JSON.stringify(keys) !== JSON.stringify(RESULT_KEYS)) {
    throw new Error("AI 결과 필드가 정확하지 않습니다.");
  }
  if (
    typeof record.title !== "string" || record.title.trim().length < 1 ||
    record.title.trim().length > 120
  ) {
    throw new Error("AI 제목이 올바르지 않습니다.");
  }
  if (typeof record.category !== "string" || !CATEGORIES.has(record.category)) {
    throw new Error("AI 카테고리가 올바르지 않습니다.");
  }
  if (record.study_play !== "study" && record.study_play !== "play") {
    throw new Error("AI PLAY-STUDY 값이 올바르지 않습니다.");
  }
  if (
    (record.activity_date !== null &&
      typeof record.activity_date !== "string") ||
    !validDate(record.activity_date as string | null)
  ) {
    throw new Error("AI 날짜가 올바르지 않습니다.");
  }
  if (
    record.organization !== null &&
    (typeof record.organization !== "string" ||
      record.organization.trim().length > 120)
  ) {
    throw new Error("AI 기관명이 올바르지 않습니다.");
  }
  if (
    typeof record.description !== "string" ||
    record.description.trim().length < 1 ||
    record.description.trim().length > 320
  ) {
    throw new Error("AI 설명이 올바르지 않습니다.");
  }
  if (
    typeof record.evidence_type !== "string" ||
    !EVIDENCE_TYPES.has(record.evidence_type)
  ) {
    throw new Error("AI 증거 유형이 올바르지 않습니다.");
  }
  if (
    typeof record.confidence !== "number" || record.confidence < 0 ||
    record.confidence > 1
  ) {
    throw new Error("AI 신뢰도가 올바르지 않습니다.");
  }
  if (typeof record.needs_confirmation !== "boolean") {
    throw new Error("AI 확인 여부가 올바르지 않습니다.");
  }
  return {
    title: record.title.trim(),
    category: record.category,
    study_play: record.study_play,
    activity_date: record.activity_date as string | null,
    organization: typeof record.organization === "string"
      ? record.organization.trim() || null
      : null,
    description: record.description.trim(),
    evidence_type: record.evidence_type,
    confidence: record.confidence,
    needs_confirmation: record.needs_confirmation,
  };
}

function demoStructure(
  sourceText: string,
  hasFile: boolean,
): StructuredExperience {
  const text = sourceText.replace(/\s+/g, " ").trim();
  const category = text.includes("해커톤") || text.includes("공모전")
    ? "competition"
    : text.includes("프로젝트")
    ? "project"
    : "other";
  const dateMatch = text.match(/(20\d{2})[./-](\d{1,2})[./-](\d{1,2})/);
  const activityDate = dateMatch
    ? `${dateMatch[1]}-${dateMatch[2].padStart(2, "0")}-${
      dateMatch[3].padStart(2, "0")
    }`
    : null;
  const fallback = text || "첨부한 증빙을 확인해주세요.";
  return {
    title: fallback.length > 54 ? `${fallback.slice(0, 53)}…` : fallback,
    category,
    study_play: /축제|여행|친목|공연|체육/.test(text) ? "play" : "study",
    activity_date: activityDate,
    organization: null,
    description: fallback.length > 220
      ? `${fallback.slice(0, 219)}…`
      : fallback,
    evidence_type: hasFile ? "other" : "text_only",
    confidence: 0.5,
    needs_confirmation: true,
  };
}

function extractOutputText(payload: Record<string, unknown>) {
  if (typeof payload.output_text === "string") return payload.output_text;
  const output = Array.isArray(payload.output) ? payload.output : [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = Array.isArray((item as Record<string, unknown>).content)
      ? ((item as Record<string, unknown>).content as unknown[])
      : [];
    for (const part of content) {
      if (
        part && typeof part === "object" &&
        typeof (part as Record<string, unknown>).text === "string"
      ) {
        return (part as Record<string, unknown>).text as string;
      }
    }
  }
  throw new Error("AI 응답에 출력 텍스트가 없습니다.");
}

async function callOpenAI(
  sourceText: string,
  file: { bytes: Uint8Array; mime: string; name: string } | null,
) {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    return { value: demoStructure(sourceText, Boolean(file)), demo: true };
  }

  const userContent: Array<Record<string, unknown>> = [
    {
      type: "input_text",
      text: sourceText.trim() ||
        "사용자가 증빙 파일만 제출했습니다. 파일에서 확인 가능한 정보만 추출하세요.",
    },
  ];
  if (file) {
    const dataUrl = `data:${file.mime};base64,${bytesToBase64(file.bytes)}`;
    userContent.push(
      file.mime.startsWith("image/")
        ? { type: "input_image", image_url: dataUrl, detail: "auto" }
        : {
          type: "input_file",
          filename: file.name || "evidence.pdf",
          file_data: dataUrl,
        },
    );
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: Deno.env.get("OPENAI_MODEL") ?? "gpt-4.1-mini",
      input: [
        {
          role: "system",
          content: [
            {
              type: "input_text",
              text:
                "대학생 활동 기록을 한국어 경험 카드 후보로 구조화하세요. 입력에서 확인되지 않은 사실을 만들지 말고, 불확실하면 null과 needs_confirmation=true를 사용하세요.",
            },
          ],
        },
        { role: "user", content: userContent },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "campusquest_experience",
          strict: true,
          schema: resultSchema,
        },
      },
    }),
  });

  const payload = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    const apiMessage = typeof payload.error === "object" && payload.error
      ? String(
        (payload.error as Record<string, unknown>).message ?? "AI API 오류",
      )
      : "AI API 오류";
    throw new Error(apiMessage);
  }
  return {
    value: validateStructured(JSON.parse(extractOutputText(payload))),
    demo: false,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(req) });
  }
  if (req.method !== "POST") {
    return json(req, { error: "POST 요청만 지원합니다." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("authorization");
  if (!supabaseUrl || !anonKey) {
    return json(req, { error: "Supabase 환경 변수가 없습니다." }, 500);
  }
  if (!authorization) return json(req, { error: "로그인이 필요합니다." }, 401);

  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError || !authData.user) {
    return json(req, { error: "유효한 로그인 세션이 아닙니다." }, 401);
  }

  let experienceId = "";
  try {
    const body = (await req.json()) as Record<string, unknown>;
    experienceId = typeof body.experience_id === "string"
      ? body.experience_id
      : "";
  } catch {
    return json(req, { error: "요청 JSON이 올바르지 않습니다." }, 400);
  }
  if (!/^[0-9a-f-]{36}$/i.test(experienceId)) {
    return json(req, { error: "experience_id가 올바르지 않습니다." }, 400);
  }

  const { data, error: readError } = await client
    .from("experiences")
    .select("id,user_id,source_text,file_path,file_name")
    .eq("id", experienceId)
    .eq("user_id", authData.user.id)
    .single();
  if (readError || !data) {
    return json(
      req,
      { error: "본인 소유의 경험 초안을 찾을 수 없습니다." },
      404,
    );
  }
  const experience = data as ExperienceRow;

  let verifiedFile: { bytes: Uint8Array; mime: string; name: string } | null =
    null;
  try {
    if (!experience.source_text.trim() && !experience.file_path) {
      throw new Error("활동 설명이나 증빙 파일이 필요합니다.");
    }
    if (experience.file_path) {
      const expectedPrefix = `${authData.user.id}/${experience.id}/`;
      if (!experience.file_path.startsWith(expectedPrefix)) {
        throw new Error("Storage 경로 소유권이 올바르지 않습니다.");
      }
      const { data: blob, error: downloadError } = await client.storage
        .from("experience-files")
        .download(experience.file_path);
      if (downloadError || !blob) {
        throw new Error("증빙 파일을 읽을 수 없습니다.");
      }
      if (blob.size < 1 || blob.size > MAX_FILE_BYTES) {
        throw new Error("증빙 파일은 5MB 이하만 지원합니다.");
      }
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const mime = detectedMime(bytes);
      if (!mime || !ALLOWED_MIME.has(mime)) {
        throw new Error("파일 내용이 JPG, PNG, WEBP 또는 PDF가 아닙니다.");
      }
      verifiedFile = {
        bytes,
        mime,
        name: experience.file_name ?? `evidence.${mime.split("/")[1]}`,
      };
    }

    const { value, demo } = await callOpenAI(
      experience.source_text,
      verifiedFile,
    );
    const structured = validateStructured(value);
    const { data: updated, error: updateError } = await client
      .from("experiences")
      .update({
        ...structured,
        file_mime: verifiedFile?.mime ?? null,
        file_size: verifiedFile?.bytes.length ?? null,
        status: "candidate",
        processing_mode: demo ? "demo" : "ai",
        last_error: null,
      })
      .eq("id", experience.id)
      .eq("user_id", authData.user.id)
      .select("*")
      .single();
    if (updateError || !updated) {
      throw new Error("구조화 결과를 저장하지 못했습니다.");
    }
    return json(req, { experience: updated, demo });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "경험 구조화에 실패했습니다.";
    await client
      .from("experiences")
      .update({ status: "failed", last_error: message.slice(0, 500) })
      .eq("id", experience.id)
      .eq("user_id", authData.user.id);
    return json(req, { error: message }, 422);
  }
});
