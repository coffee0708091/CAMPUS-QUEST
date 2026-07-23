# CampusQuest Backend MVP

CampusQuest의 경험 카드 생성·증빙 보관·업적·CREW 데이터를 처리하는 Supabase 백엔드 초안입니다.

이 브랜치에서는 기존 `main`의 프론트엔드 파일을 수정하지 않았습니다. `frontend/`는 저장소에 원래 있던 React/Vite 초안이며, 현재 백엔드와 아직 연결되지 않았습니다.

## 백엔드 구현 범위

- Supabase 이메일·비밀번호 인증과 사용자 프로필
- PostgreSQL 경험 카드·업적·CREW 데이터 모델
- 사용자별 Row Level Security 정책
- 5MB 이하 이미지·PDF용 비공개 Storage 정책
- 증빙 파일의 실제 형식과 크기를 재검사하는 Edge Function
- OpenAI Responses API를 이용한 경험 카드 JSON 구조화
- API 키가 없을 때 명시적으로 구분되는 로컬 데모 처리

## 백엔드 구조

```text
supabase/
├─ config.toml
├─ migrations/
│  └─ 202607220001_campusquest_mvp.sql
└─ functions/
   ├─ .env.example
   └─ organize-experience/
      └─ index.ts

backend/
├─ README.md              # 백엔드 진입 안내
└─ api-contract.md        # 초기 프론트엔드 기준의 참고 초안

docs/
└─ backend-mvp-design.md  # 데이터 모델·권한·API·배포 설계
```

## 로컬 실행

Supabase CLI와 Docker가 필요합니다.

```bash
cp supabase/functions/.env.example supabase/functions/.env.local
supabase start
supabase db reset
supabase functions serve organize-experience \
  --env-file supabase/functions/.env.local
```

`OPENAI_API_KEY`를 설정하지 않으면 Edge Function은 AI 호출 대신 데모 후보를 생성하며, 결과에 데모 처리임을 표시합니다.

## 정적 검증

```bash
deno fmt --check supabase/functions/organize-experience/index.ts
deno check supabase/functions/organize-experience/index.ts
deno lint supabase/functions/organize-experience/index.ts
```

DB 마이그레이션은 Supabase 로컬 스택에서 다음 명령으로 검증합니다.

```bash
supabase db reset
```

세부 데이터 계약과 배포 절차는 `docs/backend-mvp-design.md`를 기준으로 합니다.
