# Frontend

React + TypeScript + Vite 클라이언트입니다. 계정과 서비스 데이터는 Supabase에 저장하며, `localStorage`는 화면 설정과 AI 요청 멱등 키에만 사용합니다.

## 환경 변수

```bash
cp .env.example .env.local
```

```env
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<supabase start가 출력한 anon key>
VITE_ENABLE_PRECISION_PRODUCT=false
```

`service_role` 키와 AI 제공자 키는 프론트 환경 변수에 넣지 않습니다.

## 명령

```bash
npm ci
npm run dev
npm run check
npm run check:sites
npm audit --audit-level=high
```

`npm run check`는 lint, TypeScript, 단위 테스트, production build, 클라이언트 번들의 서버 비밀키 검사를 실행합니다. Playwright E2E는 로컬 Supabase 환경값을 `CQ_SUPABASE_*`와 `VITE_SUPABASE_*`에 주입한 뒤 `npm run test:e2e`로 실행합니다.

`npm run check:sites`는 현재 React SPA를 ChatGPT Sites용 Cloudflare Worker 산출물로 빌드하고, SPA fallback·Sites 메타데이터·클라이언트 비밀키 부재를 확인합니다. 이 명령은 로그인 불가능한 산출물이 배포되지 않도록 HTTPS 운영 `VITE_SUPABASE_URL`과 실제 publishable key를 요구합니다. Sites는 프론트만 호스팅하며 인증, 데이터베이스, Storage, Edge Function은 운영 Supabase를 계속 사용합니다.

주요 서버 연결은 `src/services/api.ts`, 인증 세션은 `src/contexts/AuthContext.tsx`, 서버 상태 동기화는 React Query와 `src/contexts/AppContext.tsx`에 있습니다.
