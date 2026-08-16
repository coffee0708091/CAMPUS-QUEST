# CAMPUS QUEST

대학생의 경험을 기록하고 AI 정리, 업적, 크루, 목표, 랭킹으로 연결하는 React + Supabase 서비스입니다.

## 현재 상태

- 프론트엔드: Supabase Auth, PostgreSQL RPC/RLS, Private Storage, Edge Function 연결
- 백엔드: 13개 순차 마이그레이션, OpenAI Responses 기반 경험 정리, 서버 업적·공개 수명주기·크루 랭킹, durable job/ticket, 개인정보 수명주기, Storage 정리 outbox
- 검증: 실제 로컬 PostgreSQL 마이그레이션, Auth/RLS/RPC/Private Storage/Edge Function E2E, 브라우저 주요 흐름, TypeScript 프로덕션 빌드
- 미실행: 운영 Supabase 링크, 실제 secret 설정, 원격 배포

## 로컬 실행

Docker가 실행 중이어야 합니다.

```bash
cd backend
npx supabase@2.114.0 start
npx supabase@2.114.0 db reset
cp supabase/functions/.env.example supabase/functions/.env.local
npx supabase@2.114.0 functions serve --env-file supabase/functions/.env.local
```

다른 터미널에서 `supabase start` 출력의 API URL과 anon key를 `frontend/.env.local`에 넣습니다.

```bash
cd frontend
cp .env.example .env.local
npm ci
npm run dev
```

AI 정리까지 실행하려면 `backend/supabase/functions/.env.local`에 `OPENAI_API_KEY`를 설정해야 합니다. 모델은 `gpt-5.6-luna`, 추론 강도는 `high`로 코드에서 고정되며 이 파일은 커밋하지 않습니다.

## 배포 전 검증

```bash
./scripts/predeploy-check.sh
```

이 검증에는 일반 Vite production build와 별도로 ChatGPT Sites용 Worker/SPA 배포 산출물 검사도 포함됩니다. Sites 산출물 검사는 셸 또는 `frontend/.env.local`의 운영 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 요구합니다. Sites는 프론트 호스트이고 Supabase가 인증·PostgreSQL·Storage·Edge Function을 담당합니다.

운영 배포 직전에는 다음이 필요합니다.

1. `backend`에서 Supabase 프로젝트를 링크하고 `supabase db push`
2. 운영 학교와 정확한 이메일 도메인을 `school_institutions`, `school_email_domains`에 등록
3. OpenAI 및 `APP_ORIGINS` secret 설정
4. `organize-experience`, `cleanup-storage-outbox` 배포
5. Auth Site URL과 Redirect URL을 실제 프론트 도메인으로 설정
6. Storage cleanup과 AI drain을 호출할 service-role scheduler 구성
7. 프론트 호스트에 HTTPS `VITE_SUPABASE_URL`과 publishable key를 `VITE_SUPABASE_ANON_KEY`로 설정 (`service_role`은 금지)

계약과 신뢰 경계는 [backend/docs/golden-path.md](backend/docs/golden-path.md)를 기준으로 합니다.
