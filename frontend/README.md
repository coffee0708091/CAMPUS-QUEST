# Frontend

React + TypeScript + Vite 클라이언트입니다. 계정과 서비스 데이터는 Supabase에 저장하며, `localStorage`는 화면 설정과 AI 요청 멱등 키에만 사용합니다.

## 환경 변수

```bash
cp .env.example .env.local
```

```env
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<supabase start가 출력한 anon key>
```

`service_role` 키와 AI 제공자 키는 프론트 환경 변수에 넣지 않습니다.

## 명령

```bash
npm ci
npm run dev
npm run lint
npm run build
```

주요 서버 연결은 `src/services/api.ts`, 인증 세션은 `src/contexts/AuthContext.tsx`, 서버 상태 동기화는 `src/contexts/AppContext.tsx`에 있습니다.
