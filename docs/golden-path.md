# CampusQuest 백엔드 골든 패스

이 문서는 마이그레이션 `001`~`009`와 현재 `organize-experience`, `cleanup-storage-outbox` Edge Function을 기준으로 한다. `007`은 생성하지 않았다. frontend 구현 범위와 백엔드 계약을 섞지 않는다.

## AI 기록 흐름

```text
로그인
  → create_experience_draft
  → Private Storage 예약 경로 업로드
  → organize-experience(experience_id, 안정적으로 보존한 client_request_id, product_key?)
  → check_ai_admission: kill switch·모델 정책·티어 한도 확인
  → enqueue_analysis_job: 티켓 reserved
  → Edge 빠른 lease 또는 202 queued
  → 파일 재검사·제공자 호출·결과 검증
  → store_analysis_result + complete_experience_processing
  → settle_analysis_job: 티켓 settled
  → candidate 검토
  → confirm_experience
  → 점수·진행도·업적 재조회
```

`product_key` 기본값은 `basic`이다. 텍스트 기본가는 Basic 1장, Precision 3장이다. 이미지·PDF 가산값은 아직 확정하지 않았으며 기본 모델 정책에서도 `null`이다.

같은 `client_request_id`는 기존 작업을 반환한다. 성공 작업의 재호출은 저장된 candidate를 복구하고 terminal 작업은 명시적 실패 코드를 반환한다. 로컬 frontend는 경험·상품별 요청 ID를 보존하고 제한된 polling 뒤에도 다음 재시도에서 같은 ID를 사용한다.

enqueue 직후 티켓은 예약 상태일 뿐 소비된 것이 아니다. 제공자 설정 누락, 키·크레딧 문제, 잘못된 모델, 일시 장애 등으로 실패하면 예약은 반환된다. 성공한 작업만 정산된다.

동시 실행 한도는 Free 1개, Pro 3개다. lease 만료 작업은 `queued`로 되돌린 뒤 새 lease로 재처리할 수 있다. 평생 5회 제한은 `003` 이후 계약이 아니며 기존 `processing_attempts`는 관측용이다.

## 수동 기록 흐름

```text
create_manual_experience
  → candidate, ticket_cost=0, points_awarded=0
  → 사용자 검토
  → confirm_experience
  → 그 시점에만 점수 지급
```

수동 기록은 활동 폴더에 연결할 수 있다. 폴더와 링크는 소유자만 읽고 변경한다.

## 분석 결과 리비전

AI 결과는 `public.analysis_results`에 불변 리비전으로 저장한다. 사용자 수정은 기존 행을 덮어쓰지 않고 `revise_analysis_result`가 `revision_source=user`인 다음 리비전을 만든다. 한 경험에는 current 리비전이 하나만 존재한다.

모델·정책·프롬프트·도구 버전, 토큰, 제공자 요청 ID, 추정 비용은 `internal.analysis_result_metadata`에 분리한다. 사용자는 `experiences`와 `analysis_results`로 상태와 결과를 읽으며 `processing_runs`와 내부 메타데이터를 직접 읽지 못한다.

## 공개·개인정보 흐름

새 경험은 `private`다. 공개할 때는 service가 원문에서 공개 가능한 내용만 `experience_public_snapshots`에 staging하고 스캔 결과를 기록한다. 소유자가 예상 버전과 공개 범위를 확인해 승인해야 공개된다.

```text
confirmed experience
  → stage_experience_publication(service_role)
  → 개인정보·민감도 검토
  → publish_experience_snapshot(owner)
  → private | crew | school | public
```

공개 스냅샷에는 `source_text`, Storage key, 원본 첨부 메타데이터, 제공자 식별자, 원시 분석 JSON이 없다. `public` 스냅샷만 익명 사용자도 볼 수 있고, `school`과 `crew`는 확인된 범위의 RLS를 통과해야 한다.

## 삭제 흐름

초안 폐기는 DB가 먼저다.

```text
discard_experience_draft
  → 경험 행 잠금·상태 확인
  → storage_deletion_outbox 기록
  → DB 경험 삭제
  → cleanup-storage-outbox가 batch claim
  → Private Storage 객체 삭제
  → ack 또는 지수 backoff fail
```

브라우저는 Storage 객체를 먼저 지우지 않는다. `failed/refunded` 분석 작업이 연결된 draft를 폐기하면 experience, job, reservation은 cascade로 정리된다. 금전성 감사 이력인 `ticket_ledger`는 보존하고 삭제된 `job_id`, `reservation_id`만 `null`로 익명화한다.

정리 worker는 `service_role`만 호출할 수 있고 batch 최대 25건, 2분 lease, 최대 10회 재시도를 적용한다. Edge Function 배포와 주기적 scheduler 연결은 운영 출시 작업이다.

확정 경험은 `trash → restore` 또는 `trash → request purge → service purge`를 따른다. purge는 공개 스냅샷, 점수, 분석 결과, 폴더 링크, 첨부를 정리하고 원문 필드를 비운 tombstone을 남긴 뒤 진행도와 업적을 다시 계산한다.

## 운영 kill switch

`set_ai_ops_settings`는 `service_role`과 활성 `ops_auditor` actor를 모두 요구한다. 감사 로그를 남기고 `ai_runtime_config`를 같은 트랜잭션에서 바꾼다. kill switch가 꺼지면 새 enqueue는 `PROVIDER_UNAVAILABLE`로 거부되고 티켓 예약도 생기지 않는다.

현재 사용자 요청은 Edge Function이 빠른 lease를 직접 처리할 수 있고, `service_role` 요청은 제한된 drain action을 사용할 수 있다. 중앙 VM 상시 queue consumer는 Post-MVP다.

## Frontend 호환성 매트릭스

원격 비교 기준은 GitHub 원격 `origin/main`과 `origin/agent/campusquest-backend-mvp`에 포함된 frontend SHA `500ddf5f31117d366fe10f96b8d473ed4ccf552e`다. 이 SHA의 `frontend/src/services/api.ts`는 교체 지점만 제공하고 실제 화면 상태는 localStorage에 남는다.

현재 로컬 frontend는 미커밋 변경이므로 원격 기준과 같은 것으로 취급하지 않는다. 아래의 “로컬에서 이미 보완”은 배포됐다는 뜻이 아니다.

| 계약 | 원격 SHA `500ddf5f…` | 현재 로컬 미커밋 frontend | 실행 검증 |
|---|---|---|---|
| Supabase Auth와 서버 데이터 조회 | 아직 UI 미구현 | 로컬에서 이미 보완 | 런타임 E2E 미검증 |
| `008` 학교 이메일 가입·확인 대기 UX | 아직 UI 미구현 | 로컬에서 이미 보완 | allowlist·SMTP·redirect E2E 미검증 |
| `001`~`002` draft→upload→organize→confirm | 아직 UI 미구현 | 로컬에서 이미 보완 | 런타임 E2E 미검증 |
| `003` Basic 빠른 경로, 안정적 요청 ID, 제한된 queue polling | 아직 UI 미구현 | 로컬에서 이미 보완 | 브라우저 종료 후 background drain E2E 미검증 |
| `003` Precision 선택과 티켓 잔액 | 아직 UI 미구현 | 아직 UI 미구현 | 런타임 E2E 미검증 |
| `004` DB 우선 `discard_experience_draft` | 아직 UI 미구현 | 로컬에서 이미 보완 | 런타임 E2E 미검증 |
| `004` 공개 승인, crew/school/public, trash/restore/purge | 아직 UI 미구현 | 아직 UI 미구현 | 런타임 E2E 미검증 |
| `005` 수동 기록, 결과 리비전, 활동 폴더 | 아직 UI 미구현 | 아직 UI 미구현 | 런타임 E2E 미검증 |
| `006` AI 접수 정책·운영 이벤트와 일반 UI 분리 | 즉시 호환 | 로컬에서 이미 보완 | 활성 모델 정책 설정 필요 |
| `006` 운영자 설정·감사 UI | 아직 UI 미구현 | 아직 UI 미구현 | 런타임 E2E 미검증 |
| `009` service-only Storage 정리 계약 | 즉시 호환 | 즉시 호환 | 배포·scheduler·Storage E2E 미검증 |

로컬 `organizeExperience`는 경험·상품별 `client_request_id`를 localStorage에 보존하고 `queued`, `processing`과 중간 상태를 제한된 횟수로 polling한다. 제한 시간을 넘으면 pending 오류를 표시하지만 요청 ID를 지우지 않으므로 사용자의 다음 재시도가 같은 durable job을 복구한다. 브라우저가 닫힌 동안에도 작업이 완료되려면 배포된 service-role drain scheduler 또는 중앙 worker가 필요하다.

로컬 `discardExperienceDraft`는 Storage DELETE 없이 RPC만 호출하므로 `004`의 DB 우선 계약에는 맞는다.

## 검증 경계

PGlite 회귀는 마이그레이션 적용, 함수 동작, 권한·RLS, 멱등성, 티켓 원장, lease 회수, 공개 스냅샷, 삭제와 운영 kill switch를 정적으로 검증한다.

다음은 별도 런타임 E2E가 필요하다.

- 원격 또는 로컬 Supabase Auth의 실제 JWT
- Storage 업로드와 `cleanup-storage-outbox`의 실제 객체 삭제
- Edge Function 네트워크 호출과 제공자 응답
- 브라우저의 202 queue 상태 복구와 browser-independent drain
- 학교 allowlist·SMTP·Auth redirect·확인 trigger
- 활성 모델 정책과 provider 환경값의 일치
- 실제 공개 범위별 다중 사용자 세션

## Post-MVP

- 중앙 VM 상시 queue consumer
- 결제와 티켓 구매
- 광고 보상
- 장기 보존·대규모 retention 자동화

이 항목들은 현재 frontend 호환 판정과 MVP 완료 주장에 포함하지 않는다.
