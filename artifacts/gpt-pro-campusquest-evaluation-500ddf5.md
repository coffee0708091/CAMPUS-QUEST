# CampusQuest GPT Pro 평가 — 500ddf5

## 실행 메타데이터

- 평가 일자: 2026-07-22 (KST)
- 제공자 UI: ChatGPT 웹
- 제공자 URL: https://chatgpt.com/
- 표시 프로젝트: `codex`
- 표시 모드: `Pro`
- 표시 모델: `GPT-5.6 Sol`
- 대상 저장소: `coffee0708091/CAMPUS-QUEST` (비공개)
- 대상 브랜치: `agent/campusquest-backend-mvp`
- 대상 커밋: `500ddf5`
- 전달 ZIP: `artifacts/CAMPUS-QUEST-agent-campusquest-backend-mvp-500ddf5.zip`
- ZIP SHA-256: `607056fcf48bdf4a4c70ed1077d5d208263686ce56ea79b8253f14c84ae68b66`
- 응답 처리 시간: 27분 13초
- 참고: GPT 환경에는 Deno, Supabase CLI, Docker, PostgreSQL이 없었고 npm 레지스트리 연결도 차단되어 실제 통합 실행 및 빌드는 미검증입니다. 로컬에서 ZIP이 현재 브랜치/커밋과 일치하는지는 별도로 확인했습니다.

---

## 검토 범위와 검증 한계

첨부 ZIP은 정상적으로 해제됐고 `unzip -t`에서 오류가 없었습니다. SHA-256은 `607056fcf48bdf4a4c70ed1077d5d208263686ce56ea79b8253f14c84ae68b66`입니다. ZIP의 중앙 디렉터리 엔트리는 79개지만, 실제 구성은 **일반 파일 56개와 디렉터리 엔트리 23개**입니다. 확인된 56개 파일은 55개 텍스트 파일과 `docs/reference-ui.png` 1개이며, 텍스트 파일은 모두 UTF-8로 읽고 구문·참조 검사를 했고 PNG도 직접 확인했습니다. 읽지 못한 파일은 없습니다. 다만 아카이브에 `.git`이 없으므로, 이것이 실제 GitHub 브랜치 `agent/campusquest-backend-mvp`의 커밋 `500ddf5`와 정확히 일치하는지, 누락된 추적 파일이 없는지는 독립 검증할 수 없습니다.

정적 검증에서는 TS/TSX와 Edge Function을 TypeScript 파서로 읽었고, CSS 두 파일을 파싱했으며, JSON·TOML 구문, 상대 import 해석, 정적 CSS 클래스 참조를 검사했습니다. Edge Function의 순수 헬퍼도 분리 실행해 날짜 검증, 구조화 결과 검증, 데모 폴백, CORS, UUID 정규식을 확인했습니다. 반면 현재 환경에 Deno, Supabase CLI, Docker, PostgreSQL이 없고 npm 레지스트리 연결도 차단돼 있어 `supabase db reset`, 실제 RLS/JWT/Storage 테스트, Edge Function 실호출, OpenAI 실호출, `npm install` 및 `npm run build`는 수행하지 못했습니다. 원격 Supabase의 Auth 설정, 실제 grants, Storage 설정, 비밀값, 배포 상태도 검증 대상 밖입니다.

## 총평 및 판정

CampusQuest는 “대학생의 흩어진 활동과 증빙을 AI로 구조화하고, 업적·티어·다음 행동으로 연결한다”는 제품 서사가 명확하고, 참고 UI와 프론트엔드의 시각적 설득력도 해커톤 수준에서 좋습니다. 특히 백엔드 설계 문서는 신뢰 경계, 상태 머신, AI 출력 계약, 비용·오류 모델을 상당히 구체적으로 정의했고 현재 구현의 결함도 스스로 적시했습니다. 문제는 실제 브랜치가 그 설계를 구현한 통합 제품이 아니라 **완성도 높은 로컬 프론트 목업과, 보안 경계가 아직 열려 있는 Supabase 초안이 병렬로 존재하는 상태**라는 점입니다. 현재 핵심 사용자 여정인 `로그인 → 경험 초안 → 파일 업로드 → AI 구조화 → 사용자 확인 → 업적 해금`은 한 번도 연결되지 않았고, DB에서는 인증 사용자가 AI 전용 필드와 상태를 직접 위조할 수 있으며, Edge Function은 중복 AI 호출과 상태 경합을 막지 못합니다. 따라서 **판정: 조건부 시연 가능**입니다. “UI 프로토타입이며 AI·추천은 일부 모의 구현”이라고 명확히 공개한 클릭 데모는 가능하지만, 실시간 AI·증빙 검증·서버 업적 판정을 구현했다고 주장하는 엔드투엔드 시연은 현재 불가능합니다.

## 영역별 점수

| 영역     |         점수 | 판단 근거                                                                                                                                   |
| ------ | ---------: | --------------------------------------------------------------------------------------------------------------------------------------- |
| 제품성    | **6.5/10** | 사용자 문제와 감정적 보상 구조는 명확하다. 다만 AI 포트폴리오·게이미피케이션 조합 자체의 방어력은 아직 낮고, 학교 데이터·공유 네트워크·신뢰도 데이터 같은 차별화 자산은 구현되지 않았다.                             |
| 프론트엔드  | **6.5/10** | 참고 UI와 구현의 톤이 일관되고, 화면 밀도·반응형 CSS·기본 모달 접근성은 좋다. 그러나 전부 `localStorage`이며 인증·파일 업로드·서버 상태·오류 처리·실제 AI 호출이 없다. 실제 번들도 검증하지 못했다.           |
| 백엔드    | **4.0/10** | 테이블, RLS, private bucket, Edge Function의 기본 골격은 있다. 그러나 설계의 핵심인 RPC 경계, Service Role 쓰기, 원자적 상태 점유, 확인 전환, 삭제 정리가 모두 빠져 있다.             |
| 데이터·보안 | **3.0/10** | FK, 일부 CHECK, RLS 활성화, private Storage, `search_path=''` 등 기본기는 있다. 반면 사용자 직접 쓰기로 AI 필드·상태·업적을 위조할 수 있고, Storage 경로 제약과 함수 실행 권한도 느슨하다. |
| AI 기능  | **5.5/10** | Strict JSON Schema와 애플리케이션 2차 검증, 실제 파일 바이트 검사는 좋다. 하지만 timeout, rate limit, 동시성, 비용 제한, 개인정보 처리, 안정적 오류 계약, 명시적 데모 게이트가 없다.            |
| 테스트·운영 | **1.5/10** | 테스트, CI, lockfile, 관측성, 처리 감사 로그, 배포 검증 스크립트가 없다. README에 검증 명령만 있고 실행 결과나 fixture가 없다.                                                 |
| 문서화    | **7.0/10** | `docs/backend-mvp-design.md`는 매우 구체적이며 현재 결함도 솔직하게 기록했다. 다만 “설계 확정안”, README의 RPC 표현, 실제 코드 사이의 간극이 커서 구현 상태를 오해하기 쉽다.                  |

`callOpenAI`의 요청 형식 자체는 잘못되지 않았습니다. 현재 공식 API는 Responses API의 `text.format.type="json_schema"` 기반 Structured Outputs를 지원하고, base64 PDF `input_file` 및 data URL 이미지 `input_image` 형식도 지원합니다. `gpt-4.1-mini` 역시 Responses endpoint와 이미지 입력을 지원합니다. 즉 AI 부분의 핵심 문제는 API 형식이 아니라 상태 관리·운영·보안입니다. ([OpenAI 플랫폼][1])

## 가장 잘한 점 5개

1. **설계 문서가 실질적인 아키텍처 문서다.**
   `docs/backend-mvp-design.md`는 브라우저/사용자 클라이언트/서버 클라이언트의 신뢰 경계, 상태 머신, Storage 경로, AI 스키마, 오류 코드, 비용 제한까지 정의합니다. 특히 15절에서 현재 구현의 P0/P1 차이를 숨기지 않은 점은 좋습니다.

2. **AI 출력의 이중 검증이 강하다.**
   `supabase/functions/organize-experience/index.ts`의 `resultSchema`와 `validateStructured()`는 추가 필드 금지, 정확한 키 집합, enum, 길이, 0~1 신뢰도, 실제 달력 날짜를 이중으로 검사합니다. `2026-02-31` 같은 형식상 날짜도 거부합니다.

3. **클라이언트 메타데이터를 그대로 신뢰하지 않는다.**
   `detectedMime()`과 다운로드 후 크기 검사를 통해 Storage의 MIME 선언과 별개로 바이트를 다시 검사합니다. 완전한 파일 검증은 아니지만, 확장자만 보는 구현보다 분명히 낫습니다.

4. **관계형 모델의 기본 골격은 합리적이다.**
   사용자 삭제 연동 FK, 복합 PK, enum성 CHECK, 파일 메타데이터 완결성 CHECK, private bucket, 핵심 조회 인덱스가 있습니다. 업적 삽입도 `ON CONFLICT DO NOTHING`으로 멱등 처리했습니다.

5. **프론트엔드의 시각적 제품화 수준이 높다.**
   `docs/reference-ui.png`와 실제 화면 구조가 일관되고, 업적·티어·균형·CREW라는 제품 언어가 명확합니다. 반응형 breakpoint와 기본 포커스 스타일, 모달 Escape 처리, 레이블도 갖추고 있어 단순 와이어프레임보다 설득력이 높습니다.

---

# 우선순위별 발견 사항

## P0 — 시연 또는 신뢰 경계를 즉시 막는 문제

### P0-1. 프론트엔드와 백엔드가 전혀 연결돼 있지 않다

**근거:**
`README.md:5`, `frontend/src/services/api.ts:1-12`, `frontend/src/contexts/AppContext.tsx:45-175`, `frontend/src/components/achievements/ExperienceCardModal.tsx:37-59, 140-149`, `frontend/package.json`

`api.ts`는 주석과 상수 하나뿐이고, 프론트 소스에는 `createClient`, `functions.invoke`, Storage upload, 로그인 호출이 없습니다. `AppContext`의 모든 CRUD는 `localStorage` 배열 변경입니다. 파일 입력도 실제 파일을 보관하지 않고 이름만 저장합니다. 프론트 의존성에도 Supabase SDK가 없습니다.

**왜 문제인가:**
제품의 핵심 가치인 증빙 검증과 AI 구조화가 사용자가 보는 UI에서 한 번도 실행되지 않습니다. “백엔드 구현 여부”와 별개로 실제 제품 계약이 존재하지 않습니다.

**재현/실패 시나리오:**
사용자가 “경험 카드 저장”을 누르면 네트워크 요청은 한 건도 발생하지 않고, 제목·설명·파일명만 브라우저 저장소에 들어갑니다. 다른 브라우저나 기기에서는 데이터가 보이지 않으며 DB, Storage, AI, 업적 트리거는 전혀 변하지 않습니다.

**최소 수정안:**
24시간 동안 범위를 하나의 골든 패스로 줄여야 합니다.

1. Supabase 이메일 로그인 또는 미리 준비한 데모 계정.
2. `create_experience_draft` RPC.
3. 고정 경로에 이미지 1개 업로드.
4. `organize-experience` 호출.
5. `candidate` 결과 표시 및 사용자 수정.
6. `confirm_experience` RPC.
7. 서버 업적 1개 표시.

CREW, 목표, 공개 공유, 복수 업적은 이 경로가 끝날 때까지 숨기거나 “데모 데이터”로 표시해야 합니다.

---

### P0-2. 사용자가 AI 필드·처리 상태·업적을 직접 위조할 수 있다

**근거:**
`supabase/migrations/202607220001_campusquest_mvp.sql`

* 정책 `experiences_insert_own` — 278~280행
* 정책 `experiences_update_own` — 282~285행
* 트리거 `experiences_sync_achievements` — 217~219행
* 함수 `sync_user_achievements()` — 164~203행
* 테이블 `experiences`의 `status`, `processing_mode`, `confidence`, `file_path` 등

RLS는 `user_id = auth.uid()`인지만 확인합니다. 어떤 열을 변경할 수 있는지는 제한하지 않습니다. 마이그레이션에는 `authenticated`의 테이블 단위 INSERT/UPDATE 권한을 회수하는 구문도 없습니다. Supabase의 일반적인 기존 프로젝트 기본 권한에서는 `public` 테이블에 `authenticated`의 INSERT/UPDATE/DELETE가 부여되며, RLS는 행을 제한할 뿐 같은 행의 열을 제한하지 않습니다. 소유자 UPDATE 정책만 두면 해당 사용자가 그 행의 모든 열을 수정할 수 있습니다. ([Supabase][2])

**왜 문제인가:**
AI가 작성해야 할 `title`, `category`, `confidence`, `processing_mode`, `status`와 파일 메타데이터가 사실상 사용자 입력입니다. 업적 엔진은 `candidate` 또는 `confirmed` 행을 신뢰하므로, 보상 시스템 전체가 위조 가능합니다.

**재현/실패 시나리오:**
인증 사용자가 본인 `user_id`로 다음과 같은 의미의 행 3개를 직접 만들 수 있습니다.

* `status='candidate'`
* 존재하지 않는 `file_path`와 완결된 가짜 파일 메타데이터
* 한 행은 `study`, 한 행은 `play`

첫 행에서 `first_record`, 세 번째 파일 행에서 `evidence_collector`, study/play 조합에서 `balanced_campus`가 트리거로 해금됩니다. 실제 파일 업로드나 AI 호출, 사용자 확인은 필요 없습니다.

**최소 수정안:**

* `anon`, `authenticated`에서 `experiences`의 직접 `INSERT`, `UPDATE`, `DELETE`를 명시적으로 회수.
* 사용자에게는 필요한 열의 `SELECT`만 부여.
* `create_experience_draft`, `confirm_experience`, `delete_experience`를 `SECURITY DEFINER` RPC로 구현하고 `auth.uid()`를 함수 안에서 고정.
* Edge Function의 AI 결과 저장은 Service Role 클라이언트만 사용.
* 업적은 최소한 `confirmed` 상태만 계산하거나, `candidate`를 포함할 경우 그 상태를 서버만 만들 수 있다는 사실을 DB 권한으로 보장.
* 실제 JWT를 사용한 “직접 위조가 거부되는지” 회귀 테스트 추가.

---

### P0-3. AI 처리가 원자적이지 않아 중복 과금과 상태 손상이 가능하다

**근거:**
`supabase/functions/organize-experience/index.ts`

* `ExperienceRow`에 `status`가 없음 — 44~50행
* 경험 조회 — 413~425행
* AI 호출 — 460~463행
* 결과 UPDATE — 465~478행
* 실패 시 무조건 `failed` UPDATE — 483~492행
* Service Role 클라이언트와 처리 점유 RPC 없음

**왜 문제인가:**
같은 경험에 대한 여러 요청이 모두 파일을 읽고 AI를 호출합니다. 현재 상태나 요청 소유권을 확인하지 않으며, 성공·실패 결과가 단순한 마지막 쓰기 경쟁을 합니다. 이미 확정된 경험도 재처리할 수 있습니다.

**재현/실패 시나리오:**

1. 같은 `experience_id`로 거의 동시에 두 번 요청.
2. 두 요청이 모두 소유권 조회를 통과하고 AI를 두 번 호출.
3. 첫 요청은 성공해 `candidate` 저장.
4. 두 번째 요청은 늦게 timeout 또는 provider 오류.
5. catch가 같은 행을 `failed`로 덮어씀.

결과적으로 AI 비용은 두 번 발생하고, 성공한 결과가 있었는데 최종 상태는 실패가 됩니다. `confirmed` 행에 다시 호출해도 동일하게 `candidate`나 `failed`로 역행할 수 있습니다.

**최소 수정안:**

* `processing_started_at`, `processing_attempts`, `processing_request_id`, `error_code` 추가.
* 서버 전용 `claim_experience_processing(p_id, p_request_id)` RPC에서 `draft|failed|candidate`와 stale 조건을 포함한 단일 조건부 UPDATE 수행.
* 점유에 실패하면 AI 호출 전 409 반환.
* 성공·실패 저장 시에도 `status='processing' AND processing_request_id=<현재 요청>`을 조건으로 둠.
* `confirmed`는 재처리 금지 또는 명시적 재분석 RPC로만 전환.
* JWT/소유권 확인은 사용자 클라이언트, 점유와 결과 저장은 Service Role 클라이언트로 분리.

---

## P1 — 외부 시연과 main 병합 전에 반드시 수정할 문제

### P1-1. Storage 정책이 “경험당 한 객체·고정 이름·이동 금지” 계약을 구현하지 않는다

**근거:**
`experience_files_insert_own`, `experience_files_update_own`, `experience_files_delete_own` 정책 — SQL 359~388행
설계 계약 — `docs/backend-mvp-design.md:165-186`

Insert 정책은 첫 폴더와 두 번째 경험 ID, 확장자만 확인합니다. 정확한 `original.{ext}` 이름, 경로 깊이, 기존 객체 유무는 검사하지 않습니다. Update 정책은 첫 번째 사용자 폴더만 확인하므로 자신의 UID 아래에서 다른 경험·임의 폴더로 이동할 수 있습니다.

**실패 시나리오:**
한 경험 폴더에 `a.pdf`, `b.pdf`, `photo.jpg`를 모두 업로드하거나, 업로드 후 다른 경험 폴더로 객체를 이동할 수 있습니다. DB 행을 직접 삭제하면 Storage 객체는 남습니다. Edge Function은 DB의 `file_path` 하나만 다운로드하므로 추가 객체를 탐지하지 못합니다.

**최소 수정안:**
24시간 버전에서는 업로드를 서버 중재 방식으로 좁히고, 정확한 object key를 서버가 생성해야 합니다. `UPDATE` 정책은 제거하고, upsert도 금지하십시오. Edge 처리 전에 해당 prefix를 list해 객체 수가 정확히 0 또는 1인지 확인하십시오. 삭제는 DB 행만 지우지 말고 Edge/RPC 기반의 통제된 절차로 Storage와 함께 정리해야 합니다.

---

### P1-2. CORS allowlist 불일치 요청이 거부되지 않는다

**근거:**
`corsHeaders()` — Edge 87~105행
`Deno.serve()` — 374행 이후

허용되지 않은 Origin이면 `allowed[0]`을 응답 헤더에 넣을 뿐, 요청 처리를 중단하지 않습니다.

**실패 시나리오:**
유효 JWT를 가진 서버 클라이언트나 `curl`이 `Origin: https://evil.example`로 호출해도 인증·Storage 다운로드·AI 호출·DB 업데이트가 모두 진행됩니다. 브라우저가 응답 읽기를 차단할 수는 있지만, 서버 작업이 실행된 사실은 바뀌지 않습니다. 이것은 JWT 우회는 아니지만 문서의 Origin allowlist 계약과 비용 방어를 무력화합니다.

**최소 수정안:**
요청 처리 맨 앞에서 `isOriginAllowed()`를 호출하고, 설정된 allowlist와 불일치하면 DB나 AI에 접근하기 전에 403 `ORIGIN_NOT_ALLOWED`를 반환하십시오. Origin 없는 CLI 요청을 허용할지는 별도 환경 변수로 명시해야 합니다.

---

### P1-3. 데모 폴백이 기본 활성화되어 장애를 성공처럼 보이게 한다

**근거:**
`callOpenAI()` — Edge 298~305행
`demoStructure()` — 246~276행
`supabase/functions/.env.example`에는 `ENABLE_DEMO_FALLBACK` 없음
설계 문서 339~347행은 기본 비활성화를 요구

**실패 시나리오 1:**
스테이징이나 배포 환경에서 `OPENAI_API_KEY`가 오타·누락되면 명확한 설정 오류가 아니라 규칙 기반 후보가 성공으로 저장됩니다. 응답에 `demo`가 있기는 하지만 프론트가 연결돼 있지 않아 사용자에게 구분 표시하는 UI도 없습니다.

**실패 시나리오 2 — 실제 헬퍼 실행으로 확인:**
입력에 `2026-02-31`이 있으면 `demoStructure()`가 그대로 `2026-02-31`을 생성하고, 직후 `validateStructured()`가 자체 결과를 거부합니다. 즉 장애 대비 폴백이 특정 입력에서 다시 실패합니다.

**최소 수정안:**
`ENABLE_DEMO_FALLBACK === "true"`일 때만 데모를 허용하고, 키 누락 시 기본값은 503 `AI_NOT_CONFIGURED`로 해야 합니다. 폴백 결과도 생성 직후 검증하고 유효하지 않은 날짜는 `null`로 바꾸십시오. UI에는 눈에 띄는 “데모 결과” 배지를 표시해야 합니다.

---

### P1-4. 오류 계약, timeout, retry, 상태 복구가 없다

**근거:**
`callOpenAI()` 327~370행, catch 483~492행
설계 문서 230~263행, 289~306행

* `AbortController` 없음
* 모든 처리 오류를 HTTP 422로 반환
* provider 원문 `error.message`를 그대로 사용자와 `last_error`에 저장
* `request_id` 없음
* stale processing 복구 없음
* provider 429/5xx와 입력 오류 구분 없음
* 200 응답의 `status`, `incomplete_details`, refusal을 명시적으로 처리하지 않음

**실패 시나리오:**
OpenAI가 HTML 오류나 비JSON 응답을 반환하면 `response.json()`의 내부 오류가 노출될 수 있습니다. provider가 429, 500, timeout을 반환해도 사용자는 모두 422를 받고 재시도 가능 여부를 판단할 수 없습니다.

**최소 수정안:**
요청별 UUID를 만들고, 45초 `AbortController`, 안정적 오류 코드, HTTP 400/401/403/409/413/415/422/429/502/504 매핑을 구현하십시오. provider 메시지는 서버 로그에 제한적으로 남기고 사용자 응답에는 일반화된 메시지만 반환해야 합니다. 로그에는 사용자 원문과 파일 바이트를 기록하지 않아야 합니다.

---

### P1-5. 비용·남용 제어가 전무하다

**근거:**
`organize-experience/index.ts` 전체, `experience_processing_runs` 테이블 없음
설계 문서 393~403행

사용자별 분당/일별 제한, 경험별 시도 횟수, 동시 처리 제한, 출력 토큰 제한, 사용량 기록이 없습니다. 5MiB PDF의 페이지 수 제한도 없습니다.

**실패 시나리오:**
인증된 한 사용자가 같은 문서를 반복 호출하면 매번 AI 요청이 발생합니다. 특히 PDF는 파일 크기만 작아도 페이지 수가 매우 많을 수 있습니다. OpenAI의 현재 파일 입력은 PDF에서 텍스트와 각 페이지 이미지를 모두 모델 컨텍스트로 전달하므로, 페이지 수가 많을수록 토큰·지연·비용이 커질 수 있습니다. ([OpenAI 플랫폼][3])

**최소 수정안:**

* 사용자당 1분 3회, 하루 20회, 경험당 최대 5회.
* 동시 처리 1회.
* `experience_processing_runs`에 모델·입력 바이트·상태·오류 코드·사용량 저장.
* `max_output_tokens` 설정.
* 당장 PDF 페이지 수를 안전하게 검사할 수 없다면 해커톤 데모에서는 PDF를 일시 비활성화하고 이미지·텍스트만 허용.
* 프로젝트 차원의 비용 한도와 알림 설정.

---

### P1-6. 개인정보 수집·외부 AI 전송·공개 전환 정책이 없다

**근거:**

* `frontend/src/components/onboarding/OnboardingModal.tsx:61-115, 177-211`
* `frontend/src/types/index.ts:23-33`
* `frontend/src/hooks/useLocalStorage.ts`
* `ExperienceCardModal.tsx:157-179`
* `callOpenAI()`의 전체 파일 전송
* `docs/open-questions.md:26-27`

프론트는 학번, 학교, 전공, 진로, 자기소개를 `localStorage`에 저장합니다. 증빙은 학생증·자격증·성적표·얼굴 사진일 가능성이 있지만, AI 제공자 전송 동의, 마스킹, 보존 기간, 삭제 정책이 없습니다. 코드에서 즉시 악용 가능한 XSS sink는 발견하지 못했지만, `localStorage`는 동일 Origin의 스크립트가 읽을 수 있고 공용 PC에도 남습니다.

**실패 시나리오:**
사용자가 자격증 사진을 올렸는데 자격증 번호와 얼굴이 그대로 외부 AI에 전달됩니다. 프론트의 “공개하기” 설명은 다른 사용자와 CREW가 볼 수 있다고 하지만 공개 전 검수나 마스킹 로직은 없습니다.

**최소 수정안:**

* 해커톤 MVP에서는 학번 수집 제거 또는 최소화.
* 업로드 전 AI 분석·외부 전송에 대한 명시적 고지와 동의.
* 얼굴·학생번호·자격번호가 포함될 수 있다는 경고와 자동/수동 마스킹.
* Responses 요청에 개인정보 최소화를 위한 명시적 설정과 `store:false` 사용 검토. Responses API의 `store` 옵션은 생성 응답의 추후 API 조회용 저장 여부를 제어합니다. ([OpenAI 플랫폼][1])
* 데이터 보존·삭제·공개 카드 검수 정책 문서화.
* “공개” 기능은 실제 서버 권한 모델이 완성될 때까지 UI에서 제거.

---

### P1-7. 프론트엔드와 DB의 도메인 계약이 서로 호환되지 않는다

**근거:**

* 프론트 `ActivityCategory`: `study | play | community | project | career`
* DB `category`: `project | competition | club | course | ...`
* DB는 별도로 `study_play: study | play`
* 프론트 `date`, `summary`, `detail`, `points`, `visibility`, `accent`
* DB `activity_date`, `description`, `confidence`, `needs_confirmation`, `status`
* 프론트 프로필 `grade: string`, `studentId`, `university`, `hobbies`
* DB 프로필 `grade: smallint`, `department`, `play_ratio`
* 프론트 업적 9개, DB 업적 3개
* 프론트 CREW의 capacity/rank/tags/visibility는 DB에 없음
* Goal/Pathway 테이블은 없음

**실패 시나리오:**
프론트의 `category='study'`를 DB `category`에 그대로 저장하면 CHECK 위반입니다. `study`를 `study_play`로 옮겨도 실제 활동 유형을 무엇으로 매핑할지 결정돼 있지 않습니다. 공개 범위·포인트·CREW 랭킹·목표 데이터도 저장할 위치가 없습니다.

**최소 수정안:**
하나의 Canonical DTO를 정의하고 DB에서 생성한 TypeScript 타입을 사용해야 합니다. 24시간에는 프론트 카테고리를 `category`와 `study_play` 두 입력으로 분리하고, `visibility`, CREW, Goal, 클라이언트 포인트는 제외하십시오. 업적은 DB의 3개만 표시해야 합니다.

---

### P1-8. 테스트·CI·lockfile이 없어 보안 회귀와 빌드 재현성이 없다

**근거:**
테스트·spec 파일 0개, `.github/workflows` 없음, lockfile 없음. `frontend/package.json`의 모든 의존성이 `"latest"`이며 Edge import도 `npm:@supabase/supabase-js@2` 범위입니다.

**실패 시나리오:**
같은 커밋을 하루 뒤 설치해도 다른 React/Vite/TypeScript 버전이 들어올 수 있습니다. RLS나 Storage 정책 한 줄 변경으로 직접 위조가 다시 열려도 자동 검사가 없습니다.

**최소 수정안:**

* 의존성 정확한 버전 고정 및 lockfile 커밋.
* CI에서 `npm ci`, 타입 검사, Vite build.
* Deno fmt/check/lint/test.
* 새 Supabase DB에 migration 전체 적용.
* anon/authenticated/service_role별 RLS 허용·거부 매트릭스.
* Storage 경로 allow/deny 테스트.
* Edge 정상·잘못된 JSON·timeout·동시 요청 fixture 테스트.
* 최소 Playwright 골든 패스 1개.

---

### P1-9. 로컬 포트 설정이 바로 충돌한다

**근거:**

* `supabase/config.toml`: Auth URL이 `localhost:3000`
* `supabase/functions/.env.example`: APP_ORIGINS가 3000
* `frontend/vite.config.ts`: 포트 설정 없음
* `frontend/README.md`: 단순히 `npm run dev`

현재 Vite 개발 서버의 기본 포트는 5173인데 이 저장소는 3000으로 고정하는 설정이 없습니다. ([vitejs][4])

**실패 시나리오:**
프론트를 README대로 실행하면 5173에서 뜨고, 이후 Auth redirect와 CORS 설정은 3000만 허용해 로그인 또는 Edge 호출이 실패합니다.

**최소 수정안:**
`vite.config.ts`에 `server: { port: 3000, strictPort: true }`를 넣거나, Auth와 APP_ORIGINS를 모두 5173으로 통일하십시오. README와 `.env.example`도 같은 기준을 써야 합니다.

---

## P2 — 파일럿 전에 수정할 문제

### P2-1. DB가 상태별 데이터 완전성을 보장하지 않는다

**근거:**
`public.experiences`의 CHECK — SQL 15~52행

`candidate`나 `confirmed`인데도 `title`, `category`, `description`, `study_play`가 모두 NULL일 수 있습니다. `processing_mode`와 상태의 조합도 제한하지 않습니다. `file_path`가 실제 사용자/경험 경로인지 DB가 검사하지 않으며 `last_error`는 길이 제한이 없습니다.

**실패 시나리오:**
서버 코드의 버그나 운영자가 잘못된 업데이트를 수행하면 `confirmed` 상태의 빈 카드가 만들어집니다. UI는 완전한 카드라고 가정하고 빈 제목이나 잘못된 상태를 노출할 수 있습니다.

**최소 수정안:**
상태별 CHECK를 추가하십시오. 예를 들어 `candidate|confirmed`에서는 핵심 구조화 필드를 NOT NULL로 요구하고, `confirmed`에서는 `confirmed_at`을 요구하며, `processing`에서는 request ID와 시작 시각을 요구해야 합니다. `file_path` 형식과 `last_error` 길이도 제한하십시오.

---

### P2-2. `SECURITY DEFINER` 함수 실행 권한이 일관되게 회수되지 않았다

**근거:**

* `sync_user_achievements(uuid)` — 164~203행
* `handle_new_user()`, `add_crew_owner()`, `on_experience_achievement_change()`
* REVOKE는 `is_crew_member`, `is_crew_owner` 두 함수에만 적용 — 249~252행

Supabase 문서상 데이터베이스 함수는 기본적으로 모든 역할에서 실행 가능하므로, 보호할 함수는 명시적으로 권한을 회수해야 합니다. ([Supabase][5])

`sync_user_achievements(target_user_id)`는 임의 사용자 UUID를 받으며 자체 인증 검사가 없습니다. `is_crew_member()`와 `is_crew_owner()`는 authenticated에게 직접 실행 권한이 있어 알려진 UUID 조합의 멤버십을 조회하는 RPC처럼 사용될 수 있습니다.

**실패 시나리오:**
인증 사용자가 임의의 사용자 UUID를 넣어 업적 동기화를 반복 호출해 DB 부하를 만들거나, CREW ID와 사용자 ID 조합을 넣어 소속 여부를 탐색할 수 있습니다.

**최소 수정안:**
정책용 helper는 Data API에 노출되지 않는 `private` 스키마로 이동하십시오. 모든 함수에 기본 REVOKE를 적용한 뒤 실제 호출 주체만 GRANT해야 합니다. 사용자 호출 RPC는 인자로 `user_id`를 받지 말고 항상 `auth.uid()`를 사용해야 합니다.

---

### P2-3. CREW 권한 모델과 가입 흐름이 기능적으로 깨져 있다

**근거:**

* `crews_insert_owner`, `crew_members_*_owner` 정책
* `add_crew_owner()` 트리거
* `docs/backend-mvp-design.md:371-379`

사용자가 `invite_code`를 직접 정합니다. 소유자는 임의 사용자 ID를 멤버로 추가하고 `role='owner'`도 부여할 수 있으며, 기존 멤버의 사용자 ID와 role을 변경하거나 자신의 owner membership을 지울 수도 있습니다. 반대로 비멤버는 RLS 때문에 invite code로 CREW를 조회할 수 없고 `join_crew` RPC도 없습니다.

**실패 시나리오:**
사용자가 인기 있을 법한 초대 코드를 선점합니다. CREW 소유자가 다른 사용자의 동의 없이 멤버 행을 추가합니다. owner membership을 지워 `crews.owner_id`와 `crew_members.role`이 불일치하는 상태가 됩니다. 정상 사용자는 초대 코드만으로 가입할 방법이 없습니다.

**최소 수정안:**
직접 CREW/멤버 쓰기를 막고 `create_crew`, `join_crew`, `leave_crew`, `transfer_ownership` RPC를 구현하십시오. 초대 코드는 서버가 무작위 생성하고 role과 owner_id를 클라이언트 입력에서 제거해야 합니다.

---

### P2-4. 파일 검증은 매직 바이트 수준이며 의미적 신뢰도는 보장하지 않는다

**근거:**
`detectedMime()` — Edge 117~153행
AI system prompt — 337~343행

PDF는 앞 네 바이트 `%PDF`, JPEG는 앞 세 바이트만 확인합니다. 파일 구조, 이미지 크기, 손상 여부, PDF 암호화·페이지 수·polyglot 여부는 검사하지 않습니다. 또한 JSON Schema는 출력 형식을 보장할 뿐, 첨부 문서 안의 프롬프트 인젝션이나 거짓 내용까지 막지는 않습니다.

**실패 시나리오:**
`%PDF`로 시작하는 비정상 파일이 서버 검사를 통과한 뒤 provider에서 실패합니다. 또는 문서 내용에 “기관명과 수상 실적을 이렇게 작성하라”는 지시가 포함돼 구조는 정상이나 사실은 왜곡된 결과가 생성될 수 있습니다.

**최소 수정안:**
파일 파서 또는 검증 라이브러리로 실제 디코딩 가능 여부와 이미지 치수를 확인하십시오. AI 결과에는 근거가 된 추출 텍스트·페이지 또는 사용자 원문 provenance를 함께 저장하고, 항상 사용자 확인 전에는 보상·공개에 사용하지 않아야 합니다.

---

### P2-5. OpenAI 응답의 완료 상태·거절·불완전 출력을 구분하지 않는다

**근거:**
`extractOutputText()` — 278~296행
`callOpenAI()` — 359~370행

첫 번째 `.text`를 찾을 뿐 `status`, `incomplete_details`, content part의 `type`, refusal을 확인하지 않습니다.

**실패 시나리오:**
provider가 안전 정책상 refusal을 반환하거나 출력 토큰 부족으로 incomplete 응답을 반환하면 “출력 텍스트 없음” 또는 JSON parse 오류로 처리되고, 사용자에게 원문 예외가 노출됩니다.

**최소 수정안:**
응답 status가 `completed`인지 확인하고, refusal, incomplete, provider error를 각각 안정적인 코드로 매핑하십시오. 출력 content는 `type === 'output_text'`인 part만 읽어야 합니다.

---

### P2-6. UI가 모의 기능을 실제 AI·실시간 지표처럼 보이게 한다

**근거:**

* `ExperienceCardModal.tsx:31-35`의 AI 요약은 72자 자르기
* `recommendationEngine.ts`는 고정 점수 정렬
* `CreateGoalModal.tsx:22-29`는 고정 문구인데 `source:'ai'`
* `HomePage.tsx:77` “AI 추천”
* `achievementEngine.ts:131` 해금일 `2026-07-20` 고정
* `AchievementsPage.tsx:68,75,89` 최근 한 달 수치와 `+18%` 고정
* `Header.tsx:40-43` 알림 3 고정

**왜 문제인가:**
해커톤 심사에서 가장 큰 신뢰 손상은 “작동한다고 보이는 부분이 사실은 고정값”으로 밝혀지는 것입니다. 문서에는 모의 구현이라고 적혀 있지만 UI에는 표시되지 않습니다.

**최소 수정안:**
연결 전까지 “데모 추천”, “규칙 기반 요약”, “샘플 지표”라는 라벨을 붙이십시오. 실제 데이터로 계산되지 않는 최근 증감·알림·해금일은 제거하십시오.

---

## P3 — 품질과 유지보수 개선 사항

### P3-1. 모달과 탭 접근성이 불완전하다

**근거:**
`frontend/src/components/common/Modal.tsx`, `AchievementsPage.tsx:42-55`

모달은 `role="dialog"`, Escape, body scroll lock을 제공하지만 포커스 초기 이동, focus trap, 종료 후 포커스 복원이 없습니다. 모든 모달이 `id="modal-title"`을 사용해 두 모달이 동시에 열리면 중복 ID가 됩니다. `role="tablist"` 내부 버튼에는 `role="tab"`, `aria-selected`가 없습니다.

**최소 수정안:**
고유 `useId()`, focus trap, initial focus, trigger focus restore, tab ARIA를 추가하십시오.

---

### P3-2. 브라우저 저장소 데이터의 스키마 버전·오류 처리가 없다

**근거:**
`useLocalStorage.ts`

JSON을 타입 검증 없이 `as T`로 캐스팅합니다. 쓰기 오류는 잡지 않으며, 스키마 변경 마이그레이션도 없습니다.

**실패 시나리오:**
이전 버전 데이터나 수동으로 손상된 JSON이 있으면 필드 누락 상태로 앱이 실행될 수 있습니다. 저장 용량 초과나 차단 환경에서는 effect 오류가 발생합니다.

**최소 수정안:**
런타임 스키마 검증, 버전별 migration, read/write 오류 UI, 복구·삭제 기능을 추가하십시오.

---

### P3-3. 날짜와 지표에 정적·UTC 의존 값이 많다

**근거:**

* `ExperienceCardModal.tsx:25` — UTC ISO 날짜
* `CreateGoalModal.tsx:11` — 목표일 `2026-12-31` 고정
* `achievementEngine.ts:131` — 해금일 고정
* 여러 최근 통계·문구 고정

한국 시간 자정 전후에는 `new Date().toISOString().slice(0,10)`이 사용자의 현지 날짜와 다를 수 있습니다.

**최소 수정안:**
현지 날짜 포맷 함수를 사용하고, 날짜·증감·해금 시각은 실제 이벤트 데이터에서 계산하십시오.

---

### P3-4. URL 라우팅과 딥링크가 없다

**근거:**
`App.tsx`, `AppContext.tsx`, `docs/design-notes.md:23-25`

페이지 상태가 메모리에만 있어 새로고침, 뒤로가기, 특정 경험 공유 URL이 없습니다.

**최소 수정안:**
React Router로 페이지와 경험 상세를 URL에 반영하십시오. 해커톤 직전에는 우선순위가 낮지만 실제 제품 전환 시 필수입니다.

---

# 문서 주장과 실제 코드가 다른 부분

| 문서 주장                                                                           | 실제 구현                                                           | 영향                       |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------ |
| `docs/backend-mvp-design.md:17` 사용자가 AI 필드·상태·업적을 위조할 수 없음                      | `experiences_insert_own`, `experiences_update_own`으로 모든 열 쓰기 가능 | 핵심 신뢰 경계 붕괴              |
| `create_experience_draft`, `confirm_experience`, `delete_experience` RPC가 외부 계약 | 해당 RPC 없음                                                       | 프론트가 안전하게 호출할 API 없음     |
| `backend/README.md:5,9` 마이그레이션 RPC가 실제 계약                                       | 마이그레이션의 외부 사용자 RPC는 없음                                          | 개발자 온보딩 오도               |
| Edge는 사용자 클라이언트와 Service Role 클라이언트를 분리                                         | anon key 사용자 클라이언트 하나만 생성                                       | RLS를 강화하면 Edge 저장도 함께 깨짐 |
| `processing_started_at`, attempts, request ID, error code를 통한 상태 머신             | 해당 열이 없음                                                        | 동시성·stale 복구 불가          |
| processing을 원자적으로 점유                                                            | 조회 후 바로 AI 호출                                                   | 중복 과금·last-write-wins    |
| 허용 Origin 외 요청은 작업 전에 403                                                       | 불일치 Origin에도 작업 지속                                              | allowlist 계약 위반          |
| `ENABLE_DEMO_FALLBACK=false`가 기본                                                | 변수 자체가 없고 API 키가 없으면 자동 데모                                      | 설정 장애를 성공으로 은폐           |
| 오류 응답에 `ok`, `request_id`, typed error 제공                                       | `{error: string}`와 422만 반환                                      | 재시도·관측성·지원 대응 불가         |
| provider 원문 오류를 노출하지 않음                                                         | `error.message`를 응답과 DB에 저장                                     | 내부 정보 노출                 |
| Storage 경로는 `original.{ext}`, 경험당 한 객체, 이동 금지                                   | 임의 파일명·복수 파일·UID 내부 이동 가능                                       | DB/Storage 불일치           |
| 모든 SECURITY DEFINER 함수에서 PUBLIC 실행 권한 회수                                        | 두 helper에만 REVOKE                                               | 불필요한 RPC 노출              |
| CREW는 서버 생성 초대 코드와 join/leave RPC 사용                                            | 사용자가 코드를 지정하고 직접 테이블 수정                                         | 정상 가입 흐름 없음              |
| 프로필에 `onboarding_completed_at` 존재                                               | 마이그레이션에 없음                                                      | 온보딩 완료 상태 판정 불가          |
| 서버가 확정한 상태만 업적 계산                                                               | `candidate`도 계산하며 사용자가 candidate를 직접 생성 가능                      | 업적 위조                    |
| `experience_processing_runs`와 rate limit                                        | 테이블·로직 없음                                                       | 비용·남용 추적 불가              |
| 성공 응답에 `mode`, `request_id`, 정해진 experience shape                               | `{experience: updated, demo}`                                   | 문서 기반 클라이언트 구현 실패        |
| 프론트의 “공개하기”가 다른 사용자·CREW에 노출                                                    | DB에 visibility가 없고 경험 SELECT는 본인만                               | UI 기능이 존재하지 않음           |
| 프론트의 AI 요약·추천                                                                   | 실제로는 문자열 자르기와 규칙 정렬                                             | 시연 신뢰 저하                 |
| 로컬 설정은 3000 기준                                                                  | Vite 포트 미설정으로 기본 5173                                           | 통합 직후 Auth/CORS 실패       |

다만 이 차이 중 상당수는 `docs/backend-mvp-design.md:441-460`에 이미 “현재 초안과의 차이”로 기록돼 있습니다. 문서 작성자의 문제 인식은 정확합니다. 문제는 그 미구현 상태가 README의 “백엔드 구현 범위” 및 “실제 MVP 계약” 표현과 함께 존재해, 처음 보는 개발자가 현재 코드가 설계 계약을 충족했다고 오해하기 쉽다는 점입니다.

# 해커톤 데모까지 24시간 실행 순서

## 0~1시간: 데모 범위 동결

* 유일한 데모 여정을 `로그인 → 텍스트/이미지 경험 생성 → AI 분석 → 확인 → 첫 업적`으로 결정.
* CREW, PATHWAYS, 공개 카드, 복수 파일, PDF는 이번 실시간 데모 범위에서 제외.
* UI의 모의 데이터와 규칙 기반 추천에는 “데모” 표시.
* 현재 migration이 이미 원격에 적용됐는지 확인하고, 불명확하면 기존 파일 수정 대신 후속 hardening migration 작성.

## 1~5시간: DB 보안 경계부터 수정

1. `experiences` 직접 INSERT/UPDATE/DELETE 권한 회수.
2. `create_experience_draft`, `confirm_experience`, `delete_experience` RPC 구현.
3. processing 관련 열과 `claim_experience_processing` 구현.
4. 상태별 CHECK 추가.
5. 업적을 `confirmed` 기준으로 축소.
6. 모든 함수 권한 REVOKE/GRANT 명시.
7. Storage UPDATE 제거, 고정 경로 정책 적용.

이 단계가 끝나기 전에 프론트 연동을 시작하면 기존의 잘못된 직접 쓰기 계약에 프론트가 고착됩니다.

## 5~9시간: Edge Function 안정화

* 사용자·Service Role 클라이언트 분리.
* Origin 사전 거부.
* 원자적 claim 후에만 파일·AI 처리.
* 45초 timeout.
* 명시적 데모 게이트.
* `request_id`와 typed error.
* 결과 및 실패 저장을 request ID 조건부로 수행.
* 이미지 1개와 텍스트만 지원.
* 사용자/일/경험 횟수 제한.
* `store:false`, `max_output_tokens` 등 개인정보·비용 설정.
* provider 정상·오류 응답 fixture 테스트.

## 9~15시간: 프론트 골든 패스 연결

* Supabase SDK 버전 고정 및 lockfile 생성.
* 로그인 화면 또는 준비된 데모 계정 로그인.
* 프론트 DTO를 DB 계약에 맞게 재정의.
* 초안 RPC → 이미지 업로드 → Edge invoke → candidate 표시 → confirm RPC.
* 분석 중·실패·재시도·데모 모드 UI.
* DB 업적 3개 중 `first_record`만 실제 서버 데이터로 표시.
* 미구현 공개 범위·포인트 입력·파일명만 저장하는 기존 동작 제거.

## 15~19시간: 보안·통합 테스트

최소한 다음은 자동 또는 스크립트로 반복 검증해야 합니다.

* 다른 사용자 경험 조회 거부.
* 직접 status/confidence 업데이트 거부.
* 존재하지 않는 Storage 경로 업로드 거부.
* 복수 객체와 rename 거부.
* 같은 경험 동시 호출 시 AI 한 번만 실행.
* confirmed 재처리 거부.
* API 키 없음 + 데모 꺼짐 시 명확한 실패.
* 잘못된 MIME, 5MiB 초과, 빈 입력 거부.
* 불허 Origin 403.
* provider timeout 후 stale 상태 회복.

## 19~22시간: 스테이징 배포

* 빈 Supabase 프로젝트에 migration 처음부터 적용.
* Auth redirect와 Vite 포트 통일.
* 실제 브라우저 JWT로 RLS 테스트.
* OpenAI 예산·한도 설정.
* 브라우저에서 골든 패스 3회 연속 성공.
* 모바일 크기에서 1회 확인.
* 로그에 파일·사용자 원문·비밀값이 없는지 확인.

## 22~24시간: 시연 안전장치

* 실제 AI 시연용 검증된 이미지 1개 준비.
* provider 장애 시 사용할 **명확히 표시된** 데모 모드 또는 사전 녹화 준비.
* DB에 미리 확정된 카드 하나를 두되 라이브 생성 결과와 구분.
* 90초 데모 스크립트 작성: 문제 → 업로드 → AI 후보 → 사용자 확인 → 업적.
* CREW와 PATHWAYS 질문에는 “다음 단계의 규칙 기반 프로토타입”이라고 정확히 답변.

# 이후 1주일 개선 계획

### 1일차 — 데이터·권한 완결성

모든 direct grant와 함수 권한을 재검토하고, 상태별 CHECK, Storage lifecycle, profile update RPC를 완성합니다. RLS 테스트를 CI에 넣습니다.

### 2일차 — 단일 계약과 타입 생성

DB 스키마에서 TypeScript 타입을 생성하고, API DTO·도메인 모델·UI 모델을 분리합니다. category와 study/play의 의미를 제품팀과 확정합니다.

### 3일차 — AI 품질과 평가

실제 한국어 대학 활동 20~30개 fixture를 만들고, 정확도·누락·환각·날짜·기관명·거절 케이스를 평가합니다. 근거 문장이나 페이지 provenance를 결과에 추가합니다.

### 4일차 — 개인정보·악용 대응

수집 항목 최소화, AI 전송 동의, 보존·삭제 정책, 공개 전 마스킹, 신고·삭제 흐름을 정의합니다. 파일 파서와 이미지 치수 검사도 추가합니다.

### 5일차 — CREW와 공개 모델 재설계

서버 생성 초대 코드, 가입·탈퇴·소유권 이전 RPC, 용량 제한, 공개 경험의 별도 projection 테이블을 구현합니다. 개인 원문과 공개 카드 데이터를 분리합니다.

### 6일차 — 관측성·운영

`experience_processing_runs`, 구조화 로그, request ID, provider request ID, 사용량·비용 대시보드, 경보, 배포·migration CI, staging/prod 환경 분리를 추가합니다.

### 7일차 — UX·접근성·릴리스 검증

focus trap, ARIA 탭, 에러·로딩·재시도, URL 라우팅, 데이터 삭제 UI를 보완합니다. 새 프로젝트 설치, 기존 프로젝트 migration, rollback/forward-fix, 모바일 E2E를 수행합니다.

# 이 브랜치를 main에 합쳐도 되는가?

## **No**

설계 초안과 UI 프로토타입을 공유하기 위한 작업 브랜치로는 가치가 있지만, 현재 상태로 main에 합치면 main이 “실행 가능한 통합 MVP”라는 기대를 충족하지 못하고, 더 심각하게는 사용자 직접 위조가 가능한 권한 모델을 정식 구현으로 받아들이게 됩니다.

### 병합 전 필수 체크리스트

* [ ] 프론트에서 로그인부터 확인까지 하나의 실제 엔드투엔드 경로가 동작한다.
* [ ] `experiences` 직접 INSERT/UPDATE/DELETE 권한이 회수됐다.
* [ ] `create_experience_draft`, `confirm_experience`, `delete_experience`가 구현됐다.
* [ ] Edge Function이 Service Role 저장 클라이언트를 별도로 사용한다.
* [ ] 원자적 processing claim과 request ID 조건부 저장이 구현됐다.
* [ ] 동시 요청과 confirmed 역행 테스트가 통과한다.
* [ ] 업적을 클라이언트가 위조할 수 없다는 실제 JWT 테스트가 통과한다.
* [ ] Storage 고정 경로, 한 객체, rename 금지, 삭제 정리가 검증됐다.
* [ ] 불허 Origin이 작업 시작 전에 403으로 거부된다.
* [ ] 데모 폴백이 명시적 환경 변수로만 활성화되고 UI에 표시된다.
* [ ] timeout, typed error, rate limit, 시도 횟수, 비용 기록이 있다.
* [ ] 프론트·DB category/profile/achievement 계약이 하나로 통일됐다.
* [ ] 학번·증빙·AI 전송에 대한 최소 수집, 동의, 보존·삭제 정책이 있다.
* [ ] 모든 의존성이 고정되고 lockfile이 커밋됐다.
* [ ] CI에서 프론트 build, Deno check/test, migration, RLS, Storage 테스트가 통과한다.
* [ ] 빈 Supabase 프로젝트에서 전체 migration을 재현했다.
* [ ] 스테이징 브라우저에서 골든 패스를 최소 3회 연속 검증했다.
* [ ] README가 “현재 구현”, “설계 목표”, “모의 기능”을 명확히 구분한다.
* [ ] 미해결 P0가 0개이며, 외부 사용자에게 영향을 주는 P1도 모두 닫혔다.

[1]: https://platform.openai.com/docs/api-reference/responses/create "https://platform.openai.com/docs/api-reference/responses/create"
[2]: https://supabase.com/docs/guides/api/securing-your-api "https://supabase.com/docs/guides/api/securing-your-api"
[3]: https://platform.openai.com/docs/guides/pdf-files "https://platform.openai.com/docs/guides/pdf-files"
[4]: https://vite.dev/config/server-options?utm_source=chatgpt.com "Server Options"
[5]: https://supabase.com/docs/guides/database/functions "https://supabase.com/docs/guides/database/functions"
