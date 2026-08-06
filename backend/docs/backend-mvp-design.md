# CampusQuest 백엔드 MVP 설계

> 이 문서는 초기 `001` 설계 기록입니다. 현재 구현 계약과 배포 절차는 `golden-path.md`를 기준으로 합니다.

상태: 설계 확정안 v1.0
범위: Supabase Auth, PostgreSQL, Storage, Edge Function, 외부 AI API
제외: 프런트엔드, OAuth, 학교 SSO, 대용량 업로드, 작업 큐, 자체 OCR·모델 서버

## 1. 목표

CampusQuest 백엔드 MVP는 사용자가 짧은 활동 설명 또는 5MB 이하의 증빙 파일을 남기면, 이를 검증된 경험 카드 후보로 구조화해 저장하는 데 집중한다.

완료 기준은 다음과 같다.

1. 이메일과 비밀번호로 가입하고 프로필을 저장할 수 있다.
2. 본인만 경험 초안과 비공개 증빙 파일에 접근할 수 있다.
3. 파일은 확장자뿐 아니라 실제 바이트 형식까지 서버에서 다시 검사한다.
4. AI 출력은 고정 JSON 스키마와 서버 검증을 모두 통과해야 저장된다.
5. 사용자는 AI 전용 필드, 처리 상태, 업적을 직접 위조할 수 없다.
6. 같은 경험을 중복 처리해도 AI 호출이 겹치지 않는다.
7. UI 구현과 무관한 안정적인 RPC·Edge Function 계약을 제공한다.

## 2. 전체 구조

```mermaid
flowchart LR
    UI["임의의 프런트엔드"] --> AUTH["Supabase Auth"]
    UI --> RPC["PostgreSQL RPC"]
    UI --> STORAGE["Private Storage"]
    UI --> EDGE["organize-experience Edge Function"]
    EDGE --> AUTH
    EDGE --> DB["PostgreSQL"]
    EDGE --> STORAGE
    EDGE --> AI["외부 AI Responses API"]
    DB --> ACH["업적 판정"]
```

브라우저에는 `SUPABASE_ANON_KEY`만 둔다. `SUPABASE_SERVICE_ROLE_KEY`와 `OPENAI_API_KEY`는 Edge Function 비밀값으로만 사용한다.

## 3. 신뢰 경계

### 브라우저를 신뢰하지 않는 값

- `user_id`
- 파일 크기, MIME, 확장자
- 경험 카드의 AI 생성 필드
- `status`, `processing_mode`, `confidence`
- 업적 해금 여부
- CREW 소유자·역할

사용자 ID는 항상 검증된 JWT의 `auth.uid()`에서 가져온다. 클라이언트가 요청 본문에 보낸 `user_id`는 받지 않는다.

### Edge Function의 권한

Edge Function은 두 개의 Supabase 클라이언트를 분리해서 쓴다.

| 클라이언트 | 용도 | 권한 |
|---|---|---|
| 사용자 클라이언트 | JWT 검증, 본인 소유 확인 | 사용자 RLS 적용 |
| 서버 클라이언트 | 처리 상태·AI 결과·업적 관련 쓰기 | Service Role, 함수 내부에서만 사용 |

서버 클라이언트는 JWT 검증과 경험 소유권 확인이 끝나기 전에는 어떤 사용자 데이터도 변경하지 않는다.

## 4. 인증과 프로필

### 가입 흐름

```text
signUp(email, password, nickname, department, grade, play_ratio)
→ auth.users 생성
→ DB trigger로 profiles 기본 행 생성
→ RPC update_my_profile 호출
→ 온보딩 완료
```

해커톤 환경에서는 이메일 확인을 끈다. 원격 Supabase 프로젝트의 Auth 설정도 별도로 확인해야 하며, `supabase/config.toml`은 로컬 설정만 담당한다.

### `profiles`

| 필드 | 형식 | 제약 |
|---|---|---|
| `user_id` | `uuid` | PK, `auth.users.id`, 삭제 연동 |
| `nickname` | `text` | 1~24자 |
| `department` | `text` | 1~60자 |
| `grade` | `smallint` | 1~6 |
| `play_ratio` | `smallint` | 0~100, STUDY 비율은 `100 - play_ratio` |
| `onboarding_completed_at` | `timestamptz` | 필수 프로필 입력이 끝난 시점 |
| `created_at`, `updated_at` | `timestamptz` | 서버 생성 |

프로필은 본인만 조회·수정한다. `user_id`, 생성 시각은 수정할 수 없다.

## 5. 경험 데이터 모델

### `experiences`

| 구분 | 필드 |
|---|---|
| 식별 | `id`, `user_id` |
| 사용자 입력 | `source_text` |
| AI 결과 | `title`, `category`, `study_play`, `activity_date`, `organization`, `description`, `evidence_type`, `confidence`, `needs_confirmation` |
| 파일 | `file_path`, `file_name`, `file_mime`, `file_size` |
| 처리 제어 | `status`, `processing_mode`, `processing_started_at`, `processing_attempts`, `processing_request_id`, `error_code` |
| 감사 | `created_at`, `updated_at`, `confirmed_at` |

### 상태 머신

```mermaid
stateDiagram-v2
    [*] --> draft: create_experience_draft
    draft --> processing: Edge가 원자적으로 점유
    failed --> processing: 재시도
    processing --> candidate: 검증된 AI 결과 저장
    processing --> failed: 파일·AI·검증 오류
    candidate --> confirmed: confirm_experience
    candidate --> processing: 사용자가 재분석 요청
    draft --> deleted: delete_experience
    failed --> deleted: delete_experience
    candidate --> deleted: delete_experience
    confirmed --> deleted: delete_experience
```

`processing` 점유는 조건부 업데이트 한 번으로 처리한다. 상태가 `draft`, `failed`, `candidate` 중 하나이고 최근 처리 중이 아닐 때만 성공한다. 점유에 실패하면 AI API를 호출하지 않고 `INVALID_STATE` 또는 `ALREADY_PROCESSING`을 반환한다.

### 필드 쓰기 권한

| 주체 | 허용 |
|---|---|
| 사용자 | 본인 행 조회 |
| `create_experience_draft` RPC | `source_text`와 소유자만 생성 |
| Storage | 본인 경험 경로에 파일 1개 업로드 |
| Edge Function | 파일 메타데이터, AI 결과, 처리 상태 |
| `confirm_experience` RPC | 허용된 교정 필드와 `confirmed` 전환 |
| `delete_experience` RPC | 본인 경험과 연결된 Storage 객체 삭제 절차 시작 |

클라이언트에 `experiences` 직접 `INSERT`, `UPDATE` 권한을 주지 않는다. RLS만으로는 같은 행 안의 AI 전용 열까지 보호할 수 없으므로 열 권한과 RPC 경계를 함께 사용한다.

## 6. 외부 계약

### 6.1 `create_experience_draft`

PostgreSQL RPC다.

요청:

```json
{
  "p_source_text": "교내 AI 해커톤에서 데이터베이스 설계를 담당함"
}
```

응답:

```json
{
  "id": "uuid",
  "status": "draft",
  "upload_prefix": "{auth.uid()}/{experience_id}/"
}
```

규칙:

- `source_text`는 공백 정리 후 최대 3,000자다.
- 텍스트가 비어 있어도 파일 업로드를 위해 초안은 만들 수 있다.
- `user_id`는 RPC 내부의 `auth.uid()`로 고정한다.

### 6.2 Storage 업로드

버킷: `experience-files`
공개 여부: 비공개
경로: `{user_id}/{experience_id}/original.{ext}`

허용 범위:

- JPG, PNG, WEBP, PDF
- 파일 1개
- 1바이트 이상 5MiB 이하
- 경험 하나에 객체 하나
- 객체 이름 변경과 경로 이동 금지

Storage 정책은 다음을 모두 확인한다.

1. 첫 번째 폴더가 `auth.uid()`와 같다.
2. 두 번째 폴더가 실제 본인 소유 경험 ID다.
3. 파일명이 `original`이고 확장자가 허용 목록에 있다.
4. 같은 경험 경로에 기존 파일이 없다.

Edge Function은 업로드 선언값을 신뢰하지 않고 객체를 내려받아 크기와 매직 바이트를 다시 검사한다.

PDF 최대 10페이지는 이번 MVP의 강제 조건에서 제외한다. 별도 PDF 파서 없이 페이지 수를 확실히 검증할 수 없기 때문이다. 현재 서버의 실제 계약은 `PDF 1개, 5MiB 이하`다.

### 6.3 `POST /functions/v1/organize-experience`

요청 헤더:

```text
Authorization: Bearer <Supabase access token>
Content-Type: application/json
```

요청 본문:

```json
{
  "experience_id": "uuid"
}
```

성공 응답:

```json
{
  "ok": true,
  "request_id": "uuid",
  "mode": "ai",
  "experience": {
    "id": "uuid",
    "status": "candidate",
    "title": "교내 AI 해커톤 참가",
    "category": "project",
    "study_play": "study",
    "activity_date": "2026-07-21",
    "organization": "고려대학교 세종캠퍼스",
    "description": "4인 팀으로 해커톤에 참가해 데이터베이스 설계를 담당했습니다.",
    "evidence_type": "participation_document",
    "confidence": 0.91,
    "needs_confirmation": false
  }
}
```

실패 응답:

```json
{
  "ok": false,
  "request_id": "uuid",
  "error": {
    "code": "AI_TIMEOUT",
    "message": "분석 시간이 초과됐습니다. 잠시 후 다시 시도해주세요.",
    "retryable": true
  }
}
```

HTTP 상태와 오류 코드는 다음과 같이 고정한다.

| HTTP | 코드 | 의미 | 재시도 |
|---:|---|---|---|
| 400 | `INVALID_REQUEST` | JSON·UUID·입력 형식 오류 | 아니오 |
| 401 | `AUTH_REQUIRED` | 토큰 없음·만료 | 로그인 후 |
| 403 | `ORIGIN_NOT_ALLOWED` | 허용하지 않은 Origin | 아니오 |
| 404 | `EXPERIENCE_NOT_FOUND` | 본인 소유 경험 없음 | 아니오 |
| 409 | `ALREADY_PROCESSING` | 이미 처리 중 | 나중에 |
| 409 | `INVALID_STATE` | 처리할 수 없는 상태 | 아니오 |
| 413 | `FILE_TOO_LARGE` | 5MiB 초과 | 파일 교체 |
| 415 | `UNSUPPORTED_FILE` | 허용하지 않은 실제 형식 | 파일 교체 |
| 422 | `EMPTY_EVIDENCE` | 텍스트와 파일 모두 없음 | 입력 보완 |
| 422 | `AI_INVALID_OUTPUT` | AI JSON 검증 실패 | 가능 |
| 429 | `RATE_LIMITED` | 사용자 처리 한도 초과 | 나중에 |
| 502 | `AI_UNAVAILABLE` | AI 제공자 오류 | 가능 |
| 504 | `AI_TIMEOUT` | AI 요청 시간 초과 | 가능 |
| 500 | `INTERNAL_ERROR` | 내부 오류 | 가능 |

내부 예외 메시지와 AI 제공자의 원문 오류는 응답에 노출하지 않는다. DB에는 `error_code`와 `request_id`만 저장하고, 비밀값·파일 바이트·사용자 원문은 로그에 남기지 않는다.

### 6.4 `confirm_experience`

사용자가 카드 후보를 검토한 뒤 호출하는 PostgreSQL RPC다.

수정 허용 필드:

- `title`
- `category`
- `study_play`
- `activity_date`
- `organization`
- `description`
- `evidence_type`

수정 금지 필드:

- `user_id`
- `confidence`
- `processing_mode`
- 파일 메타데이터
- 처리 횟수와 오류 정보

`candidate` 상태에서만 호출할 수 있고, 성공하면 `status=confirmed`, `needs_confirmation=false`, `confirmed_at=now()`로 바뀐다.

## 7. Edge Function 처리 순서

1. `OPTIONS` 요청은 허용 Origin에 대해서만 응답한다.
2. Origin이 설정된 환경에서는 불일치 요청을 작업 전에 거부한다.
3. Bearer 토큰을 검증하고 사용자 ID를 얻는다.
4. 엄격한 UUID 형식의 `experience_id`를 읽는다.
5. 사용자 권한으로 경험 소유권을 확인한다.
6. 서버 권한의 조건부 업데이트로 처리 상태를 원자적으로 점유한다.
7. Storage 경로에서 객체가 0개 또는 1개인지 확인한다.
8. 텍스트와 파일이 모두 없으면 실패 처리한다.
9. 파일을 읽어 5MiB 제한과 매직 바이트를 검사한다.
10. AI 요청에 45초 제한 시간을 적용한다.
11. AI의 Strict JSON Schema 출력을 다시 애플리케이션 코드로 검증한다.
12. 서버 권한으로 결과와 실제 파일 메타데이터를 한 번에 저장한다.
13. 경험 상태 변경 트리거가 업적을 멱등적으로 판정한다.
14. 안정적인 응답 형식과 `request_id`를 반환한다.

요청 도중 실패하면 처리 상태를 `failed`로 바꾼다. 예기치 않게 함수 실행이 끊겨 `processing`에 남은 행은 `processing_started_at`이 2분 이상 지난 경우 다음 요청이 회수할 수 있게 한다. 별도 Cron이나 Worker는 두지 않는다.

## 8. AI 계약

AI에는 사용자 설명과 검증된 파일만 전달한다. 다른 사용자 데이터, 전체 프로필, CREW 데이터는 보내지 않는다.

출력 JSON은 정확히 아래 아홉 필드만 허용한다.

```json
{
  "title": "교내 AI 해커톤 참가",
  "category": "project",
  "study_play": "study",
  "activity_date": "2026-07-21",
  "organization": "고려대학교 세종캠퍼스",
  "description": "4인 팀으로 해커톤에 참가해 데이터베이스 설계를 담당했습니다.",
  "evidence_type": "participation_document",
  "confidence": 0.91,
  "needs_confirmation": false
}
```

규칙:

- 추가 필드는 거부한다.
- 날짜는 `YYYY-MM-DD` 또는 `null`만 허용한다.
- 근거 없는 기관명·역할·인원·성과는 생성하지 않는다.
- 불확실하면 `needs_confirmation=true`로 둔다.
- `confidence`는 화면 장식이 아니라 사용자 확인을 요구할지 판단하는 보조값이다.
- JSON Schema 검증 후에도 길이, enum, 실제 날짜, 정확한 키 집합을 서버 코드에서 재검사한다.

OpenAI Responses API는 이미지·PDF 입력과 JSON Schema 기반 구조화 출력을 지원하므로 이 계약에 맞는다. 공급자 교체가 필요하면 Edge Function 내부 어댑터만 바꾸고 DB·RPC 응답은 유지한다.

### 데모 모드

자동 데모 대체는 기본적으로 끈다.

```text
ENABLE_DEMO_FALLBACK=false
```

해커톤 시연 환경에서 명시적으로 `true`로 설정했을 때만 규칙 기반 후보를 만들고 `processing_mode=demo`, `needs_confirmation=true`로 저장한다. 운영 환경에서 API 키 누락을 성공처럼 숨기지 않는다.

## 9. RLS와 권한표

| 리소스 | 조회 | 생성·수정·삭제 |
|---|---|---|
| `profiles` | 본인 | 제한된 본인 프로필 필드 |
| `experiences` | 본인 | 직접 쓰기 금지, RPC·Edge만 |
| `achievements` | 로그인 사용자 | 서버 전용 |
| `user_achievements` | 본인 | 서버 전용 |
| `crews` | 멤버 | RPC 전용 |
| `crew_members` | 같은 CREW 멤버 | RPC 전용 |
| `storage.objects` | 본인 경로 | 본인 경험 경로에 1회 업로드·삭제 |

모든 `SECURITY DEFINER` 함수는 다음 기준을 지킨다.

- `set search_path = ''`
- 테이블과 함수 이름을 스키마까지 완전히 명시
- `PUBLIC` 실행 권한 회수
- 필요한 `authenticated` 또는 서버 역할에만 실행 권한 부여
- 함수 내부에서 `auth.uid()`가 비어 있으면 즉시 실패

업적 판정 함수는 클라이언트가 직접 호출할 수 없고, 서버가 확정한 상태만 기준으로 계산한다.

## 10. CREW 최소 설계

CREW는 경험 구조화와 분리한다. MVP에서 필요한 계약은 세 개뿐이다.

- `create_crew(name, description)`
- `join_crew(invite_code)`
- `leave_crew(crew_id)`

초대 코드는 서버에서 8자리 대문자·숫자로 생성한다. 사용자가 `owner_id`나 `role`을 보낼 수 없게 한다. 소유자는 나갈 수 없으며, CREW 삭제 또는 소유권 이전을 먼저 해야 한다. 다른 사용자의 개인 경험 카드는 CREW에 자동 공개하지 않는다.

## 11. 업적 판정

MVP 업적은 세 가지다.

| ID | 조건 |
|---|---|
| `first_record` | `candidate` 또는 `confirmed` 경험 1개 |
| `evidence_collector` | 파일이 있는 `candidate` 또는 `confirmed` 경험 3개 |
| `balanced_campus` | STUDY와 PLAY 경험이 각각 1개 이상 |

해금은 `INSERT ... ON CONFLICT DO NOTHING`으로 멱등 처리한다. 경험 삭제로 조건을 잃어도 이미 해금한 업적은 회수하지 않는다.

## 12. 비용·남용 제어

해커톤 기본값:

- 사용자당 1분에 3회
- 사용자당 하루 20회
- 경험 하나당 실패 포함 최대 5회
- AI 요청 제한 시간 45초
- 동시 처리 1개

최소 구현은 `experience_processing_runs` 테이블에 `user_id`, `experience_id`, `request_id`, `status`, `error_code`, `started_at`, `completed_at`, `input_bytes`, `model`을 기록한다. 사용자는 본인 실행 기록의 상태만 볼 수 있고, 삽입·수정은 서버 전용이다. 요청 원문이나 파일 내용은 기록하지 않는다.

## 13. 배포 설정

필수 비밀값:

```text
OPENAI_API_KEY
OPENAI_MODEL
APP_ORIGINS
ENABLE_DEMO_FALLBACK
```

Supabase Edge Function이 제공하는 `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`를 사용한다. Service Role 키는 프런트 `.env`나 응답, 로그에 절대 포함하지 않는다.

원격 배포 전 확인:

1. Confirm Email 비활성화 여부
2. `experience-files`가 private인지
3. 버킷 파일 제한이 5MiB인지
4. MIME allow list가 네 종류인지
5. RLS가 모든 사용자 데이터 테이블에 켜져 있는지
6. `authenticated`가 경험·업적 보호 열을 직접 쓸 수 없는지
7. 허용 Origin 외 요청이 실제로 403인지
8. API 키가 없고 데모 모드도 꺼졌을 때 명확히 실패하는지

## 14. 구현 순서

1. 기존 마이그레이션을 이 설계의 열·권한·RPC 기준으로 수정한다.
2. SQL lint와 임시 PostgreSQL에서 마이그레이션 전체 적용·롤백을 검증한다.
3. Auth 트리거와 각 RPC에 대한 SQL 테스트를 작성한다.
4. Storage의 허용·차단 경로를 각각 테스트한다.
5. Edge Function을 사용자 클라이언트와 서버 클라이언트로 분리한다.
6. 중복 호출, CORS, 시간 초과, 오류 코드, 데모 모드 게이트를 구현한다.
7. AI 정상·잘못된 JSON·제공자 장애를 fixture로 테스트한다.
8. 원격 Supabase 스테이징 프로젝트에 적용하고 RLS를 실제 JWT로 검증한다.
9. 이 계약이 고정된 뒤 프런트엔드를 맞춘다.

## 15. 현재 백엔드 초안과의 차이

현재 `supabase/` 초안은 기본 테이블, 본인 소유 RLS, 비공개 5MiB 버킷, 파일 매직 바이트 검사, AI JSON 이중 검증까지 갖추고 있다. 다만 이 설계 기준으로 아래 수정이 먼저 필요하다.

| 우선순위 | 차이 | 조치 |
|---:|---|---|
| P0 | 사용자가 본인 경험 행의 AI 필드와 `status`를 직접 수정할 수 있음 | 직접 쓰기 권한 회수, RPC·Service Role 경계 적용 |
| P0 | 사용자 권한 클라이언트가 Edge 결과까지 저장함 | JWT 확인용·서버 저장용 클라이언트 분리 |
| P0 | 중복 요청을 막는 원자적 상태 점유가 없음 | 상태 전이 RPC 또는 조건부 서버 업데이트 추가 |
| P0 | Origin 불일치 요청도 서버 작업을 계속할 수 있음 | 처리 시작 전 403 반환 |
| P1 | API 키가 없으면 자동으로 데모 성공 처리 | 명시적 `ENABLE_DEMO_FALLBACK` 게이트 추가 |
| P1 | 제공자·내부 오류 원문을 사용자에게 노출 | 안정적인 오류 코드와 `request_id`로 치환 |
| P1 | AI 호출 제한 시간과 처리 고착 회수가 없음 | 45초 timeout, 2분 stale claim 추가 |
| P1 | Storage 객체의 업데이트·경로 이동 정책이 느슨함 | rename/update 금지, 고정 파일명·한 객체 제한 |
| P1 | `SECURITY DEFINER` 함수 일부가 실행 권한을 명시적으로 회수하지 않음 | 모든 함수 `REVOKE`·필요 역할 `GRANT` 적용 |
| P2 | 엄격하지 않은 UUID 정규식 | 표준 UUID 검증 적용 |
| P2 | 처리 횟수·요청 감사 기록이 없음 | `experience_processing_runs` 추가 |
| P2 | CREW 초대 코드 가입 RPC가 없음 | 서버 생성·가입 RPC 추가 |

이 차이를 반영하기 전의 `supabase/` 코드는 실행 가능한 초안이지, 최종 권한 모델은 아니다.

## 16. 이번 MVP에서 하지 않는 것

- 소셜 로그인과 학교 SSO
- 이메일 찾기·비밀번호 복구 화면
- 5MiB 초과 파일과 resumable upload
- 여러 파일, 다중 PDF, ZIP, 영상, 음성
- 서버 OCR, PDF 페이지 수 파싱
- 비동기 큐, Cron Worker, 별도 VM
- 자체 모델 호스팅, 모델 자동 라우팅
- 이력서 생성, 합격 확률, 장기 커리어 분석
- CREW 안에서 개인 경험 원문 자동 공유

## 17. 참고 문서

- [Supabase Password-based Auth](https://supabase.com/docs/guides/auth/passwords)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Supabase Storage upload limits](https://supabase.com/docs/guides/storage/uploads/file-limits)
- [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses/create)
