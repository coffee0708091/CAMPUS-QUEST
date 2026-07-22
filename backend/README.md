# Backend

CampusQuest 백엔드 MVP는 별도 API 서버 대신 Supabase를 사용합니다.

- `../supabase/migrations`: PostgreSQL 테이블, RPC, RLS, Storage 정책
- `../supabase/functions/organize-experience`: 인증, 증빙 파일 재검사, AI 구조화
- `../docs/backend-mvp-design.md`: 데이터 모델, 신뢰 경계, API 계약, 배포 절차

기존 `api-contract.md`는 프론트엔드 초안을 바탕으로 만든 초기 참고 문서입니다. 실제 MVP 계약은 마이그레이션의 RPC와 Edge Function을 기준으로 합니다.

로컬 실행에는 Supabase CLI와 Docker가 필요합니다.

```bash
supabase start
supabase db reset
supabase functions serve organize-experience \
  --env-file supabase/functions/.env.local
```
