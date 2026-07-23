# CAMPUS QUEST

대학생의 경험을 기록하고 업무역량, 진로, 업적과 크루 활동으로 연결하는 서비스입니다.

## 디렉터리

```text
frontend/                 React + Vite 프론트엔드
  src/                    화면, 컴포넌트, 상태와 스타일
  public/                 정적 이미지
  docs/                   UI 구현 및 디자인 문서

backend/                  Supabase 백엔드
  supabase/               DB 마이그레이션, RLS, Storage, Edge Functions
  docs/                   백엔드 및 AI 분석 설계 문서
  README.md               백엔드 실행 안내
  api-contract.md         API 계약 초안
```

## 프론트엔드

```bash
cd frontend
npm install
npm run dev
```

프로덕션 검증은 `npm run build`를 사용합니다. 세부 구현 내용은 `frontend/docs/UI_IMPLEMENTATION_SUMMARY.md`를 참고합니다.

## 백엔드

Supabase CLI와 Docker가 필요합니다.

```bash
cd backend
cp supabase/functions/.env.example supabase/functions/.env.local
supabase start
supabase db reset
supabase functions serve analysis-orchestrator --env-file supabase/functions/.env.local
```

현재 `analysis-orchestrator`는 외부 AI API 없이 Mock Provider로 동작합니다. 상세 내용은 `backend/docs/AI_BACKEND_SCAFFOLD.md`를 참고합니다.
