# Claude Code Continuation Packet — Campus Quest

## Objective

Figma `Campus Quest` 디자인과 사이트맵, GitHub `dev` 브랜치를 함께 기준으로 Campus Quest의 백엔드·프론트 골든 패스를 완성한다. 핵심 동선은 `Home 인라인 기록 → 이미지 업로드 → AI 구조화 → Archive 후보 검토·확정 → 점수·Achievement 갱신`이며, 사용자는 AI API 키를 나중에 IDE에서 직접 입력한다.

## Current State

- 저장소: `/Users/jaewon/codex/everything/CAMPUS-QUEST`
- 현재 브랜치: `agent/campusquest-backend-mvp`
- 현재 HEAD: `289b409 home page edition`
- 추적 원격: `origin/agent/campusquest-backend-mvp`
- 원격 대비: 현재 브랜치가 1 commit ahead
- `origin/dev`: `8e49489 home page edition`
- `dev` 커밋은 `git cherry-pick -x 8e49489dd7e8d82aa4404b6b6144abb0a23e0b85`로 현재 브랜치에 반영됨
- 현재 구현 변경은 아직 commit/push하지 않은 working tree 상태
- 사용자가 원래 두었던 untracked `artifacts/`는 건드리지 말 것
- Claude Code UI는 `/Users/jaewon`에서 열려 있고 model `gpt-5.6-sol (native)`, effort `max`, manual mode임. 먼저 repo로 이동해야 함.

입력 자료:

- Figma: <https://www.figma.com/design/E3Jzhd2XIGRQLIpjPBUczu/Campus-Quest?node-id=1-4&p=f>
- 사이트맵: `/Users/jaewon/Downloads/Campus_Quest_사이트맵.md`
- GitHub dev: <https://github.com/coffee0708091/CAMPUS-QUEST/tree/dev>
- Figma에서 확인된 주요 화면: Home, Archive, Achievement, Crew, Profile, Pathway
- 사이트맵에는 일부 화면이 `[확인 필요]`로 남아 있으므로 live Figma와 실제 repo가 우선

## Done

### 설계 결정

사용자의 요청대로 주요 설계와 중간 검증은 ChatGPT provider UI의 `codex` 프로젝트, 보이는 일반 `Pro` 모델에 맡겼다.

- Provider URL: <https://chatgpt.com/g/g-p-6a53a8bac7dc8191a7282fc269646c42-codex/c/6a606b03-fd68-83ee-b9e8-301ba89f955a>
- visible project: `codex`
- visible model: `Pro`
- GPT Pro 핵심 결정:
  - 이미 적용됐을 수 있는 `001`은 수정하지 않고 `002` forward migration만 추가
  - 보호 데이터 direct INSERT/UPDATE/DELETE 차단, 쓰기는 좁은 RPC로만 수행
  - Edge Function에서 사용자 JWT client와 service-role admin client 분리
  - AI 제공자는 OpenAI 호환 `chat/completions` 어댑터, 자동 데모 fallback 금지
  - 데모는 `ENABLE_DEMO_FALLBACK=true`일 때만 명시적으로 동작
  - JPG/PNG/WEBP 최대 3장, 장당 5MiB, 총 10MiB; PDF 제외
  - Home 입력 최대 2,000자
  - 점수는 candidate가 아니라 confirm 시점에만 지급: 기본 20 + 검증 이미지 10
  - Crew/Pathway/Public feed는 MVP 제외, Profile은 인증 세션만
  - `AppContext`는 UI·페이지·모달 상태만 담당하고 localStorage를 도메인 원장으로 쓰지 않음
  - `ExperienceCardModal`은 새 기록 폼이 아니라 AI candidate 미리보기·수정·확정 화면
  - Archive/Header/Floating “새 기록” 진입점은 모두 Home 인라인 기록기로 통일
  - 새로고침 후 candidate를 `experience_id`로 복구
  - confirm 응답에 experience, points_awarded, user_progress, achievement_deltas 포함

### 구현된 파일과 동작

- `supabase/migrations/202607220002_golden_path.sql`
  - 기존 direct 경험 쓰기 정책/권한 회수
  - draft/processing/candidate/confirmed/failed 상태와 optimistic version
  - attachments, processing_runs, score_events, user_progress, achievement_progress, tiers
  - `create_experience_draft`, `claim_experience_processing`, `complete_experience_processing`, `fail_experience_processing`, `confirm_experience`
  - 분당 3회, 24시간 20회, 경험당 최대 5회, 2분 stale claim 회수
  - Storage 예약 경로 `{uid}/{experience}/{attachment}.{ext}`와 MIME/size/총량 검증
  - 사용자 0건 상태에도 locked 업적 9개가 보이도록 신규 trigger + 기존 user backfill
  - 기존 confirmed 경험에는 base 20점만 backfill; legacy file_path는 evidence 점수로 인정하지 않음
- `supabase/functions/organize-experience/index.ts`
  - strict CORS, JWT 소유권 확인, service-role RPC 경계
  - 실제 파일 download 후 magic byte/size/총량/SHA-256 검증
  - claim/complete/fail RPC 및 안정 오류 코드
- `supabase/functions/_shared/ai-provider.ts`
  - `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, JSON mode, timeout, 선택적 비용 단가
- `supabase/functions/_shared/schema.ts`
  - strict AI JSON schema와 서버 재검증
- `supabase/functions/_shared/schema_test.ts`
  - 정상 후보, unknown field, 잘못된 날짜, enum 밖 분류 테스트
- `frontend/src/lib/supabase.ts`, `frontend/src/contexts/AuthContext.tsx`, `frontend/src/components/auth/AuthGate.tsx`
  - Supabase 연결과 이메일/비밀번호 세션 gate
- `frontend/src/services/api.ts`
  - draft 예약, private upload, Edge invoke, candidate 상세, confirm, Archive/Progress/Achievement read
- `frontend/src/contexts/AppContext.tsx`
  - 경험/점수/업적을 서버에서 재조회; domain localStorage 제거
  - sessionStorage에는 복구용 candidate ID만 보관
- `frontend/src/pages/HomePage.tsx`
  - dev 브랜치 디자인을 유지하면서 실제 File[], 2,000자, 최대 3장, AI 분석/재시도 연결
- `frontend/src/components/achievements/ExperienceCardModal.tsx`
  - AI candidate 필드 편집·확정 UI
- `frontend/src/pages/ArchivePage.tsx`, `AchievementsPage.tsx`
  - 서버 확정 데이터와 진행도, 후보 복구, 오류/로딩 처리
- MVP 메뉴는 Home/Archive/Achievement만 노출
- `.env.example`, README, `docs/golden-path.md`, 실제 RPC 계약 문서 갱신

실행된 검증:

```text
npm --prefix frontend run lint     PASS
npm --prefix frontend run build    PASS (Vite production build)
deno fmt --check supabase/functions PASS
deno check supabase/functions/organize-experience/index.ts PASS
deno lint supabase/functions       PASS
deno test supabase/functions/_shared/schema_test.ts PASS (4/4)
git diff --check                   PASS
PGlite PostgreSQL engine에서 001 → 002 전체 구문 실행 PASS
```

## Next

권장 첫 단계(이것부터 한 번만 수행):

```bash
cd /Users/jaewon/codex/everything/CAMPUS-QUEST && git status --short && git diff --check
```

그다음 우선순위:

1. `202607220002_golden_path.sql`의 RPC happy path와 권한 smoke를 완료한다. 이 검증을 하던 중 사용자가 인계를 요청해 중단됨.
2. SQL 응답 계약과 `frontend/src/services/api.ts`, Edge Function의 필드명을 다시 대조한다.
3. 사용자가 IDE에 키를 입력하면 실제 Supabase local/remote에서 Auth → draft → upload → Edge → candidate → confirm → Archive/Achievement E2E를 실행한다.
4. 브라우저 UI는 Home/Archive/Achievement를 데스크톱과 모바일에서 visual QA한다.
5. 사용자가 원래 요청한 GPT Pro 구현 검증은 아직 미실행이다. 필요하면 위 같은 ChatGPT Pro 대화에 구현 diff/zip과 테스트 로그를 넣어 재검증한다.
6. 지적사항을 수정한 뒤 lint/build/Deno test/db reset을 다시 실행한다.
7. 모든 검증 후 변경을 commit한다. push/PR은 사용자가 명시하기 전에는 하지 않는다.

## Files / Commands

중요 파일:

- `/Users/jaewon/codex/everything/CAMPUS-QUEST/supabase/migrations/202607220002_golden_path.sql`
- `/Users/jaewon/codex/everything/CAMPUS-QUEST/supabase/functions/organize-experience/index.ts`
- `/Users/jaewon/codex/everything/CAMPUS-QUEST/supabase/functions/_shared/ai-provider.ts`
- `/Users/jaewon/codex/everything/CAMPUS-QUEST/frontend/src/services/api.ts`
- `/Users/jaewon/codex/everything/CAMPUS-QUEST/frontend/src/contexts/AppContext.tsx`
- `/Users/jaewon/codex/everything/CAMPUS-QUEST/frontend/src/pages/HomePage.tsx`
- `/Users/jaewon/codex/everything/CAMPUS-QUEST/frontend/src/components/achievements/ExperienceCardModal.tsx`
- `/Users/jaewon/codex/everything/CAMPUS-QUEST/docs/golden-path.md`
- 이 인계 문서 자체: `/Users/jaewon/codex/everything/CAMPUS-QUEST/docs/HANDOFF-CLAUDE-CODE-2026-07-22.md`

API 키 입력:

```bash
cp /Users/jaewon/codex/everything/CAMPUS-QUEST/supabase/functions/.env.example \
  /Users/jaewon/codex/everything/CAMPUS-QUEST/supabase/functions/.env.local
cp /Users/jaewon/codex/everything/CAMPUS-QUEST/frontend/.env.example \
  /Users/jaewon/codex/everything/CAMPUS-QUEST/frontend/.env
```

- AI key는 `supabase/functions/.env.local`의 `AI_API_KEY`
- OpenRouter 사용 시 `AI_BASE_URL=https://openrouter.ai/api/v1`, `AI_MODEL=<사용할 모델 ID>`
- 프론트에는 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`만 입력
- `service_role`과 AI key를 프론트 `.env`에 넣지 말 것
- `.env.local`, `frontend/.env`는 gitignore 대상

## UI State

- Surface: Ghostty의 Claude Code TUI
- App: Ghostty (`com.mitchellh.ghostty`)
- Window: `✳ Claude Code`
- Current directory shown by Claude: `/Users/jaewon` (repo 아님)
- Model/mode: `gpt-5.6-sol (native)`, effort `max`, manual mode
- Current visible screen: 빈 prompt, 아직 인계 prompt 미입력
- Pending input: 아래 인계 prompt
- Login/session assumption: Claude Code가 API Usage Billing 세션으로 실행 중인 것으로 UI에 표시됨
- Last verified: 2026-07-22 20:34 KST 사용자 appshot
- Irreversible boundary: commit/push/PR/deploy/remote migration은 하지 않은 상태
- First safe UI step: prompt를 입력하기 전에 현재 창이 같은 Claude Code 세션이고 빈 prompt인지 재확인

## Risks

- 현재 working tree에는 많은 의도된 미커밋 변경이 있다. `git reset`, `git checkout --`, 대량 덮어쓰기 금지.
- untracked `artifacts/`는 사용자 소유이므로 수정·삭제·commit하지 말 것.
- `001`은 원격 적용 가능성이 있어 수정하지 말고 `002`만 forward migration으로 유지.
- Supabase CLI와 Docker가 PATH에서 확인되지 않아 실제 `supabase db reset`/RLS 통합 검증은 아직 못 했다.
- PGlite 구문 실행은 통과했지만 full Supabase Auth/Storage/RLS 환경과 동일하지 않다.
- RPC 권한 smoke가 인계 시점에 미완료다.
- 실제 API key를 채팅, 로그, Git diff에 출력하지 말 것.
- 데모 fallback은 자동으로 켜지 말 것.
- AI 결과는 확정 전 점수/업적에 반영하면 안 된다.
- Crew/Pathway/Public feed까지 지금 확장하지 말 것.
- ChatGPT Pro의 최종 구현 검증은 아직 받지 못했다.

## Claude Code에 바로 보낼 Prompt

```text
`/Users/jaewon/codex/everything/CAMPUS-QUEST/docs/HANDOFF-CLAUDE-CODE-2026-07-22.md`를 먼저 끝까지 읽고, `/Users/jaewon/codex/everything/CAMPUS-QUEST`로 이동해 현재 미커밋 작업을 이어서 완성해줘. 기존 변경을 되돌리거나 artifacts/를 건드리지 마. 첫 단계는 반드시 `git status --short && git diff --check`로 현재 상태를 재확인하는 것이다. 그 다음 002 migration의 RPC happy path와 권한 smoke, 프론트/Edge/SQL 계약 일치, 가능한 실제 E2E와 visual QA를 순서대로 수행해. 사용자가 IDE에서 AI/Supabase 키를 넣기 전에는 키를 추측하거나 요구하지 말고, 키 없이 가능한 검증을 끝내. commit은 모든 검증 뒤에만 하고 push/PR/deploy/remote migration은 하지 마. 진행 상황과 막힌 항목은 한국어로 보고해.
```
