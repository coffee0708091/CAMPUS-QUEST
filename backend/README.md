# Backend

CampusQuest 백엔드 MVP는 별도 REST 서버 대신 Supabase Auth, PostgreSQL, Private Storage, Edge Function을 사용한다.

## 구성

- `../supabase/migrations/202607220001_campusquest_mvp.sql`: 기본 스키마·RLS
- `../supabase/migrations/202607220002_golden_path.sql`: draft→AI candidate→confirm
- `../supabase/migrations/202607230003_ticket_jobs.sql`: 학교 이메일 티켓, 예약·정산·반환, lease queue
- `../supabase/migrations/202607230004_privacy_lifecycle.sql`: 비공개 기본값, 파생 공개 스냅샷, DB 우선 삭제 outbox, trash/purge
- `../supabase/migrations/202607230005_results_manual_folders.sql`: 불변 분석 결과 리비전, 수동 기록, 활동 폴더
- `../supabase/migrations/202607230006_ops_cost_controls.sql`: 운영 kill switch, 모델 정책, 비용·한도·감사
- `../supabase/migrations/202607230008_school_signup_flow.sql`: Auth 확인 trigger, 정확한 학교 도메인 allowlist, 기관 범위
- `../supabase/migrations/202607230009_storage_cleanup_worker.sql`: Storage 삭제 outbox lease·재시도 worker 계약
- `../supabase/functions/organize-experience`: 인증, 파일 재검사, enqueue/lease, 제공자 호출, 결과 저장·정산
- `../supabase/functions/cleanup-storage-outbox`: service-role 전용 Private Storage 삭제 consumer
- `api-contract.md`: 현재 RPC·권한 계약
- `../docs/golden-path.md`: 사용자 흐름과 frontend 호환성 매트릭스
- `../docs/backend-mvp-design.md`: 구조·보안·Post-MVP 경계

## 로컬 검증

SQL 정적 회귀는 PGlite에서 `001`부터 `009`까지 적용한다. `007`은 의도적으로 비어 있다.

```bash
deno test --allow-read --allow-env --node-modules-dir=auto \
  supabase/functions/_shared/*_test.ts \
  supabase/functions/organize-experience/queue_contract_test.ts \
  supabase/tests/*.ts
```

Supabase CLI와 Docker가 준비된 환경의 로컬 런타임 검증:

```bash
supabase start
supabase db reset
supabase functions serve organize-experience \
  --env-file supabase/functions/.env.local
supabase functions serve cleanup-storage-outbox \
  --env-file supabase/functions/.env.local
```

frontend 정적 검증:

```bash
cd frontend
npm run lint
npm run build
```

PGlite 통과는 원격 Supabase, 실제 JWT, Private Storage, 제공자 호출까지 검증했다는 뜻이 아니다. 그 구간은 런타임 E2E로 별도 확인한다.

## 현재 범위와 제외

현재 Edge Function은 사용자 요청의 빠른 처리와 `service_role` drain을 제공한다. Storage outbox consumer도 구현됐지만 배포와 주기적 service-role scheduler는 운영 환경에서 연결해야 한다. 중앙 VM 상시 queue consumer, 결제, 광고, 장기 보존 자동화는 Post-MVP다. commit, push, deploy는 이 문서의 검증 절차에 포함하지 않는다.
