# Campus Quest

Figma와 사이트맵의 데모 동선인 `홈 기록 → AI 정리 → 아카이브 확인·확정 → 업적 반영`을 React/Vite와 Supabase로 연결한 MVP입니다.

## 현재 구현 범위

- Supabase 이메일·비밀번호 인증
- 홈 인라인 기록기: 텍스트 2,000자, JPG/PNG/WEBP 최대 3개
- 사용자 JWT와 service role을 분리한 Edge Function
- OpenRouter `chat/completions` 연결과 strict JSON Schema 이중 검증
- draft → processing → candidate → confirmed 상태 전이와 경험당 평생 최대 5회 분석
- RPC 전용 쓰기, 사용자별 RLS, 비공개 Storage
- 부분 업로드 재시도와 draft/failed 초안·첨부 명시적 폐기
- 확정 시 점수 원장·사용자 진행도·업적 진행도 원자적 갱신
- 새로고침 뒤 미확정 AI 후보 복구

CREW, PATHWAYS, 공개 피드는 후속 범위이며 MVP 메뉴에서는 숨겨 두었습니다. Profile은 인증 세션만 사용합니다.

## 구조

```text
frontend/                         React + TypeScript + Vite
supabase/
├─ config.toml
├─ migrations/
│  ├─ 202607220001_campusquest_mvp.sql
│  └─ 202607220002_golden_path.sql
└─ functions/
   ├─ .env.example
   ├─ _shared/
   │  ├─ ai-provider.ts
   │  └─ schema.ts
   └─ organize-experience/index.ts
docs/golden-path.md               실행·권한·API 계약
```

기존 `001`은 이미 원격에 적용됐을 가능성을 고려해 수정하지 않습니다. 권한 강화와 골든 패스는 forward migration인 `002`에만 추가합니다.

## API 키 입력 위치

브라우저 번들에는 AI 키를 넣지 않습니다. IDE에서 다음 파일을 만들고 값을 입력하세요.

```bash
cp supabase/functions/.env.example supabase/functions/.env.local
```

필수 항목은 `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`입니다. 기본 모델은 없으며 `OPENROUTER_MODEL`에는 이미지 입력과 structured outputs의 `json_schema`를 모두 지원하는 OpenRouter 모델 ID를 직접 입력합니다. API endpoint는 코드에서 `https://openrouter.ai/api/v1`로 고정합니다. 필요할 때만 `OPENROUTER_HTTP_REFERER`, `OPENROUTER_APP_TITLE`을 추가하며 앱 제목은 `X-OpenRouter-Title` 헤더로 전송됩니다.

프론트에는 공개 가능한 Supabase 연결 정보만 넣습니다.

```bash
cp frontend/.env.example frontend/.env
```

## 로컬 실행

Supabase CLI와 Docker가 필요합니다.

```bash
supabase start
supabase db reset
supabase functions serve organize-experience \
  --env-file supabase/functions/.env.local

cd frontend
npm install
npm run dev
```

배포 프로젝트의 OpenRouter 설정은 새 Campus Quest Supabase 프로젝트의 secret으로 등록합니다. 실제 키와 모델 ID를 채팅, 문서, 커밋, 셸 기록에 직접 쓰지 말고 무시되는 로컬 파일에서 읽힙니다.

```bash
supabase link --project-ref <campus-quest-project-ref>
supabase secrets set --env-file supabase/functions/.env.local
supabase functions deploy organize-experience
```

원격 검증 전 Supabase Dashboard의 Edge Function secrets 목록에서 `OPENROUTER_API_KEY`와 `OPENROUTER_MODEL`의 이름만 확인합니다. 값은 출력하지 않습니다. 이어서 실제 사용자 JWT로 기록을 한 건 생성해 `mode=ai`, `candidate`, Archive 반영까지 확인합니다.

## 검증

```bash
cd frontend
npm run lint
npm run build

cd ..
deno fmt --check supabase/functions supabase/tests
deno check supabase/functions/organize-experience/index.ts \
  supabase/functions/_shared/ai-provider_test.ts \
  supabase/tests/sql_regression_test.ts
deno lint supabase/functions supabase/tests
deno test --allow-read \
  supabase/functions/_shared/schema_test.ts \
  supabase/functions/_shared/ai-provider_test.ts \
  supabase/tests/sql_regression_test.ts
```

DB/RLS 통합 검증은 로컬 Supabase가 실행된 상태에서 `supabase db reset`으로 수행합니다.
