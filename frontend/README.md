# Campus Quest Frontend

React + TypeScript + Vite 프론트엔드입니다. 경험·점수·업적의 기준 데이터는 localStorage가 아니라 Supabase에서 읽습니다.

## 환경 변수

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

`anon` key는 RLS 적용을 전제로 브라우저에 공개되는 키입니다. `service_role` 또는 AI 제공자 키를 프론트 `.env`에 넣으면 안 됩니다.

## 실행과 검증

```bash
npm install
npm run dev
npm run lint
npm run build
```

## 데이터 흐름

1. `AuthGate`에서 Supabase 세션을 확인합니다.
2. 홈 기록기가 `create_experience_draft` RPC를 호출합니다.
3. 예약된 private Storage 경로에 이미지를 업로드합니다.
4. `organize-experience` Edge Function이 이미지를 재검증하고 AI 후보를 만듭니다.
5. 사용자가 후보를 수정·확정하면 `confirm_experience` RPC가 점수와 업적을 갱신합니다.
6. `AppContext`는 Archive, User Progress, Achievement Progress를 서버에서 다시 읽습니다.

현재 MVP 메뉴는 홈, 아카이브, 업적만 노출합니다. CREW, PATHWAYS, 설정 화면의 프로토타입 소스는 후속 작업 참고용으로 남아 있습니다.
