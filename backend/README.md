# Backend

CampusQuest 백엔드 MVP는 별도 API 서버 대신 Supabase를 사용합니다.

- `./supabase/migrations`: PostgreSQL 테이블, RPC, RLS, Storage 정책
- `./supabase/functions/organize-experience`: 인증, 증빙 파일 재검사, 기존 경험 구조화 MVP
- `./supabase/functions/analysis-orchestrator`: API 미연결 Mock 경험·진로·역량 분석 틀
- `./docs/backend-mvp-design.md`: 데이터 모델, 신뢰 경계, API 계약, 배포 절차
- `./docs/AI_BACKEND_SCAFFOLD.md`: 새 분석 데이터 모델과 Provider 교체 지점

기존 `api-contract.md`는 프론트엔드 초안을 바탕으로 만든 초기 참고 문서입니다. 실제 MVP 계약은 마이그레이션의 RPC와 Edge Function을 기준으로 합니다.

로컬 실행에는 Supabase CLI와 Docker가 필요합니다.

```bash
supabase start
supabase db reset
supabase functions serve organize-experience \
  --env-file supabase/functions/.env.local
```

Mock 분석 틀은 다음 명령으로 실행합니다.

```bash
supabase functions serve analysis-orchestrator --env-file supabase/functions/.env.local
```
