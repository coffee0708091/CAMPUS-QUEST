# CampusQuest 백엔드 MVP 설계

상태: 마이그레이션 `001`~`009` 기준 구현 계약 (`007`은 미사용)
범위: Supabase Auth, PostgreSQL, Private Storage, Edge Function, 외부 AI 제공자
제외: frontend 구현, 중앙 VM 상시 worker, 결제, 광고, 장기 보존 자동화

## 1. 목표

CampusQuest의 백엔드는 사용자가 거친 자료를 넣으면 비공개 경험 후보로 정리하고, 사용자가 확인한 뒤에만 기록·점수·선택적 공개로 이어지게 한다. 핵심은 AI 호출 자체보다 다음 불변 조건이다.

1. 원문과 첨부는 기본 비공개다.
2. 티켓은 작업 성공 전에 소비하지 않는다.
3. 사용자와 worker의 재시도는 멱등이다.
4. 공개 데이터는 원문이 아닌 파생 스냅샷이다.
5. 모델·토큰·비용 메타데이터는 사용자 데이터와 분리한다.
6. 삭제는 DB 의도를 먼저 확정하고 Storage를 비동기로 정리한다.
7. 운영 중 새 작업을 안전하게 차단하고 감사할 수 있다.

## 2. 구조

```mermaid
flowchart LR
    UI["Frontend<br/>anon key + user JWT"] --> AUTH["Supabase Auth"]
    UI --> RPC["Owner RPC"]
    UI --> STORAGE["Private Storage"]
    UI --> EDGE["organize-experience"]
    EDGE --> QUEUE["analysis_jobs<br/>ticket reservation + lease"]
    EDGE --> STORAGE
    EDGE --> PROVIDER["AI provider"]
    EDGE --> RESULT["experiences + analysis_results"]
    OPS["service_role + ops_auditor"] --> CONTROL["ops settings + audit"]
    CONTROL --> QUEUE
    DELETE["DB lifecycle"] --> OUTBOX["storage_deletion_outbox"]
    CLEANER["cleanup-storage-outbox<br/>service_role scheduler"] --> OUTBOX
    CLEANER --> STORAGE
```

브라우저에는 anon key만 둔다. `SUPABASE_SERVICE_ROLE_KEY`, 제공자 키, 내부 모델 정책은 Edge와 운영 환경에만 둔다.

## 3. 마이그레이션별 책임

| 마이그레이션 | 책임 |
|---|---|
| `001` | 사용자·경험·첨부·점수·업적 기본 스키마와 RLS |
| `002` | draft 생성, 업로드 예약, 원자적 처리, candidate 저장, confirm |
| `003` | 확인된 학교 이메일 티켓, reserve/settle/refund, 작업 queue와 lease |
| `004` | 비공개 기본값, 공개 스냅샷, trash/purge, DB 우선 삭제 outbox |
| `005` | 불변 분석 결과 리비전, 내부 메타 분리, 수동 기록, 활동 폴더 |
| `006` | kill switch, 모델·티어 정책, 비용 이벤트·경보, 운영자 감사 |
| `008` | Auth 이메일 확인 trigger, 정확한 학교 도메인 allowlist, 기관 단위 학교 범위 |
| `009` | Storage 삭제 outbox의 lease·재시도와 service-only consumer 계약 |

`007`은 생성하지 않았다. 배포 순서는 파일명 기준이며 빈 번호를 별도 마이그레이션으로 채울 필요가 없다.

## 4. 상태 모델

### 경험 처리 상태

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> queued: enqueue
    queued --> processing: lease
    processing --> candidate: 검증된 결과 저장
    processing --> failed: 실패와 ticket refund
    failed --> queued: 재enqueue
    candidate --> confirmed: 사용자 확정
    draft --> deleted: discard + outbox
    failed --> deleted: discard + outbox
```

`processing_attempts`는 관측값이다. `003` 이후에는 경험 평생 5회 제한으로 사용하지 않는다. enqueue의 최근 요청 제한은 사용자당 분당 3건이며, 동시 lease는 Free 1개, Pro 3개다.

### 티켓 상태

```mermaid
stateDiagram-v2
    [*] --> reserved: enqueue
    reserved --> settled: 작업 성공
    reserved --> refunded: 실패·취소
```

Basic과 Precision의 텍스트 기본가는 1장, 3장이다. 이미지·PDF 가산은 아직 설정값이 없으므로 계산하지 않는다. 제공자 설정, 키, 크레딧, 모델 오류는 `refunded`로 끝난다.

학교 이메일 확인 지급은 현재 10장·90일 만료로 부트스트랩돼 있지만 제품 최종 정책으로 고정된 값은 아니다.

학교 기관과 정확한 이메일 도메인은 운영자가 등록한다. 기본 allowlist는 비어 있고 wildcard·suffix 일치는 없다. `auth.users.email_confirmed_at` trigger가 확인된 Auth 이메일, 활성 도메인, 활성 기관을 모두 검증해 한 사용자에게 한 번만 지급한다. 기존 service RPC도 같은 검증 함수를 사용한다.

### 개인정보 수명주기

```mermaid
stateDiagram-v2
    active --> trashed: owner trash
    trashed --> active: restore within window
    trashed --> purge_pending: owner request after reauthentication
    purge_pending --> purged: service purge
```

purge는 공개 스냅샷, 점수, 분석 리비전, 폴더 링크, 처리 기록, 첨부를 정리한다. 경험 행은 원문 필드를 비운 tombstone으로 남겨 수명주기 감사와 참조 안정성을 유지한다.

## 5. 신뢰 경계와 권한

| 데이터·동작 | 사용자 JWT | `service_role` |
|---|---|---|
| 본인 경험·첨부·점수·진행도 읽기 | RLS로 허용 | 허용 |
| 경험 직접 INSERT/UPDATE/DELETE | 금지 | 필요한 RPC 내부만 |
| draft·manual·confirm·revision·folder RPC | 소유자에게 허용 | 계약에 따라 제한 |
| enqueue | 소유자에게 허용 | 직접 사용자 대행 경로 아님 |
| lease/heartbeat/settle/fail | 금지 | 허용 |
| `processing_runs`, job, ticket 내부 원장 | 직접 읽기 금지 | 허용 |
| `analysis_results` | 소유자 SELECT | 허용 |
| `internal.analysis_result_metadata` | schema usage와 SELECT 모두 금지 | 허용 |
| publication staging·purge | 금지 | 허용 |
| publication approval·trash·restore·purge request | 소유자 RPC | 금지 또는 별도 service RPC |
| ops 변경 | 금지 | 활성 `ops_auditor` actor도 필요 |

RLS만으로 같은 행의 AI 전용 열을 보호하지 않는다. 직접 쓰기 권한을 제거하고 `SECURITY DEFINER` RPC에서 소유권·상태·버전·입력 allowlist를 함께 검증한다.

## 6. AI 작업과 장애 처리

`organize-experience`는 사용자 JWT를 검증하고, 신규 작업이면 `check_ai_admission`으로 kill switch·활성 모델 정책·티어 한도를 확인한 뒤 `enqueue_analysis_job`을 호출한다. 접수·처리·성공·실패는 운영 이벤트로 기록한다.

클라이언트는 경험·상품별 `client_request_id`를 안정적으로 보존한다. 재호출은 기존 durable job을 조회해 성공 결과를 복구하거나 terminal 실패를 명시한다. 빠른 경로에서는 같은 요청 안에서 특정 job을 lease하고 처리한다. 즉시 lease할 수 없으면 `202`와 작업 상태를 반환한다.

worker는 lease token으로 heartbeat, 정산, 실패를 기록한다. 만료 lease는 이전 처리 run을 `STALE_LEASE`로 닫고 job을 다시 queue에 넣는다. 새 lease는 새 token과 `processing_request_id`를 사용한다.

Edge의 service-only `drain`은 MVP 내 제한된 queue 처리 수단이다. 여러 프로세스가 지속적으로 소비하는 중앙 VM worker는 Post-MVP다.

## 7. 결과와 내부 메타데이터

`analysis_results`는 사용자에게 보여줄 파생 구조만 저장한다.

- `analysis_product`: `basic | precision`
- `revision_source`: `ai | user`
- `title`, `summary`, `classification`, `keywords`
- `traits`, `competencies`, `details`
- 경험별 current 리비전 하나

사용자 수정은 새 리비전이다. 기존 행 UPDATE는 외부 계약이 아니다.

`internal.analysis_result_metadata`에는 모델 식별자, 정책·프롬프트·도구 버전, 제공자 요청 ID, 토큰, 추정 비용만 저장한다. 원문과 자유형 제공자 오류는 운영 이벤트에 복제하지 않는다.

## 8. 공개 설계

공개 단위는 `experiences`가 아니라 검토된 `experience_public_snapshots`다. snapshot staging은 service가 담당하고 최종 공개는 소유자가 예상 경험 버전과 범위를 확인해 승인한다.

`public`, `school`, `crew`, `private` 범위는 RLS에서 판정한다. 신규 학교 범위는 확인된 `institution_id`를 사용하고 `008` 이전 행에만 도메인 fallback을 둔다. 공개 snapshot 스키마는 원문, Storage key, 원본 파일명, 제공자 ID, 원시 분석 JSON을 받을 열 자체가 없다.

## 9. 삭제와 감사 보존

`discard_experience_draft`와 `purge_experience`는 행을 잠근 뒤 `storage_deletion_outbox`에 삭제 의도를 기록한다. 트랜잭션이 커밋된 뒤 service consumer가 Storage 객체를 삭제한다. 사용자 Storage DELETE는 허용하지 않는다.

실패·환불된 draft 폐기 시 experience, job, reservation은 cascade로 제거한다. `ticket_ledger`는 감사 이력으로 남기고 삭제된 `job_id`, `reservation_id` FK만 `ON DELETE SET NULL`로 비식별화한다. 이 원장 보존은 DB 우선 폐기와 함께 회귀 테스트한다.

`009` consumer는 service-role Bearer만 받아 최대 25건을 `SKIP LOCKED`로 claim한다. 각 항목은 2분 lease, 최대 10회, 지수 backoff를 적용하고 Storage 삭제 성공 후에만 ack한다. 객체 경로는 로그나 응답에 노출하지 않는다. Edge 배포와 scheduler는 운영 환경에서 연결한다.

## 10. 운영 제어

초기 `ai_model_policies`는 Basic/Precision 모두 비활성이다. 모델과 입력·출력 token cap이 설정돼야 활성 정책이 될 수 있다. 파일 가산값은 nullable이다.

비용 경보 임계값 테이블은 만들지만 승인되지 않은 50/75/90% 기본값은 seed하지 않는다.

`set_ai_ops_settings`는 다음을 하나의 트랜잭션에서 수행한다.

1. 호출이 `service_role`인지 확인한다.
2. actor가 활성 `ops_auditor`인지 확인한다.
3. 운영 설정을 갱신한다.
4. `ai_runtime_config.accepting_new_jobs/reason`을 동기화한다.
5. `admin_audit_logs`에 request ID와 reason code를 남긴다.

kill switch가 비활성화된 동안 enqueue는 티켓 예약 전에 거부된다.

## 11. Frontend 호환성

GitHub 원격 frontend 기준 SHA는 `500ddf5f31117d366fe10f96b8d473ed4ccf552e`다. 해당 SHA는 localStorage 기반이며 Supabase 네트워크 계약을 구현하지 않았다. 현재 로컬 미커밋 frontend는 Auth, `001`~`002` 골든 패스, DB 우선 discard, 안정적 요청 ID·제한된 queue polling, 학교 이메일 확인 대기 UX를 보완했지만 배포 상태가 아니다.

| 영역 | 원격 SHA | 로컬 미커밋 | 검증 |
|---|---|---|---|
| Auth, 학교 이메일 확인 대기, draft/upload/Basic/confirm | 아직 UI 미구현 | 로컬에서 이미 보완 | 런타임 E2E 미검증 |
| 안정적 요청 ID와 제한된 queue polling | 아직 UI 미구현 | 로컬에서 이미 보완 | background drain E2E 미검증 |
| DB 우선 draft discard | 아직 UI 미구현 | 로컬에서 이미 보완 | 런타임 E2E 미검증 |
| Precision 선택과 티켓 잔액 UI | 아직 UI 미구현 | 아직 UI 미구현 | 런타임 E2E 미검증 |
| 공개·trash/purge·manual·revision·folder UI | 아직 UI 미구현 | 아직 UI 미구현 | 런타임 E2E 미검증 |
| service-only 운영·Storage cleanup 계약과 일반 UI 분리 | 즉시 호환 | 즉시 호환 | 배포·scheduler E2E 미검증 |

상세 근거는 [`golden-path.md`](golden-path.md#frontend-호환성-매트릭스)에 둔다.

## 12. 검증과 출시 경계

PGlite 회귀로 확인할 수 있는 범위:

- `001`→`009` 파일명 순차 적용
- RPC 권한과 RLS
- 학교 allowlist·Auth 확인 trigger·티켓 멱등성
- reserve/settle/refund와 감사 원장 보존
- Free/Pro lease, stale recovery
- 수동 기록, 결과 리비전, 공개 snapshot, purge
- kill switch와 운영 감사
- Storage cleanup lease·ack·fail·재시도

별도 런타임 E2E가 필요한 범위:

- Supabase Auth JWT
- 실제 Storage 업로드와 cleanup consumer
- Edge 배포 환경과 제공자 호출
- frontend의 202 queue 복구와 browser-independent drain
- 다중 사용자 공개 범위
- 학교 allowlist·SMTP·redirect와 실제 Auth 확인
- 활성 모델 정책·provider 환경값 일치

정적 테스트 성공을 배포 또는 런타임 E2E 성공으로 표현하지 않는다.

## 13. Post-MVP

- 중앙 VM 상시 queue consumer
- 결제와 티켓 구매
- 광고 보상
- 장기 보존·대규모 retention 자동화
- 운영자·공개·리비전 관리 UI

현재 마이그레이션과 Edge의 계약은 이 확장 지점을 열어 두되, 해당 기능의 완료를 주장하지 않는다.
