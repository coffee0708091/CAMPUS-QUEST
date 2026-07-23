# Supabase 백엔드 API 계약

이 문서는 마이그레이션 `001`~`009`와 `organize-experience`, `cleanup-storage-outbox` Edge Function의 현재 계약을 요약한다. `007`은 생성하지 않았으며 실제 함수 시그니처와 권한의 최종 기준은 `supabase/migrations`다. 브라우저는 anon key와 사용자 JWT만 사용하며 `service_role` 키, 제공자 키, 모델·토큰·비용 메타데이터를 받지 않는다.

## 공통 원칙

- 신규 경험의 기본 공개 범위는 `private`다.
- 브라우저는 `experiences`를 직접 쓰지 않고 소유자용 RPC를 호출한다.
- `processing_runs`, 티켓 원장, 작업 큐, 내부 분석 메타데이터, 운영 테이블은 사용자에게 직접 공개하지 않는다.
- 사용자 상태 조회는 `experiences`, `analysis_results`, 진행도·업적용 공개 테이블을 사용한다.
- 모든 쓰기 RPC는 소유권, 상태, 예상 버전 또는 멱등 키를 서버에서 확인한다.

## 경험 생성·확정

### `create_experience_draft(text, jsonb)` — `authenticated`

입력은 `p_source_text`, `p_attachments`다. 응답에는 draft 경험과 파일별 `attachment_id`, 예약된 `storage_key`가 담긴다.

Storage 버킷 `experience-files`는 비공개다. 브라우저는 `{user_id}/{experience_id}/{attachment_id}.{ext}` 형식으로 예약된 본인 경로에만 업로드할 수 있다. Edge Function은 선언값을 신뢰하지 않고 크기, MIME, magic bytes, SHA-256을 다시 확인한다.

### `confirm_experience(uuid, integer, …)` — 소유자

`candidate`를 사용자가 검토한 값으로 확정한다. 예상 버전이 일치해야 하며 기본 20점과 검증된 증빙 10점을 멱등 원장에 기록한다.

### `create_manual_experience(text,text,text,text,date,text,text,text)` — 소유자

AI를 거치지 않는 `candidate`를 만든다. 생성 응답의 `ticket_cost`와 `points_awarded`는 모두 `0`이다. 점수는 이후 `confirm_experience`가 성공할 때만 지급된다.

## 티켓·분석 작업

### 가입 티켓

운영자가 `school_institutions`와 정확한 `school_email_domains`를 등록한다. 기본 허용 도메인은 없고 wildcard·suffix 일치는 지원하지 않으며 일반 소비자 이메일 도메인은 차단한다.

Supabase Auth의 `auth.users.email_confirmed_at`이 처음 설정되면 DB trigger가 확인된 Auth 이메일과 정확히 일치하는 활성 학교 도메인을 조회해 티켓을 지급한다. `grant_school_signup_tickets(uuid,text,text,timestamptz)`는 같은 검증 경로를 재사용하는 `service_role` 호환 RPC다. 같은 사용자의 재호출은 같은 지급을 반환하며 중복 lot·원장을 만들지 않는다.

현재 마이그레이션의 부트스트랩 값은 학교 이메일 확인 시 10장, 만료 90일이다. 제품 정책이 확정된 상수라는 뜻은 아니며 운영 정책 변경 시 별도 마이그레이션이 필요하다.

신규 학교 공개 범위는 도메인 문자열이 아니라 `institution_id`를 사용한다. `008` 이전 데이터만 운영자가 정리할 때까지 확인된 도메인 fallback을 유지한다. 운영 환경에서는 학교·도메인 seed, SMTP, Auth redirect URL을 별도로 설정해야 한다. 허용 도메인 등록 전에 이미 확인된 사용자는 service RPC로 지급을 재실행할 수 있다.

### `enqueue_analysis_job(uuid,uuid,text)` — 소유자

인자는 `experience_id`, `client_request_id`, `product_key`다. `product_key`는 `basic` 또는 `precision`이며 현재 텍스트 기본가는 각각 1장, 3장이다. 이미지·PDF 가산값은 확정하지 않았고 `006`의 모델 정책에서도 `null`로 보존한다.

같은 사용자와 `client_request_id`의 재호출은 기존 작업을 반환한다. 다른 경험이나 상품에 같은 키를 재사용하면 `IDEMPOTENCY_KEY_REUSED`다. 티켓은 enqueue 때 `reserved`, 성공 때 `settled`, 실패·취소 때 `refunded`가 된다.

### 작업자 RPC — `service_role`

- `lease_analysis_job(uuid,uuid)`
- `lease_next_analysis_job(uuid)`
- `heartbeat_analysis_job(uuid,uuid)`
- `settle_analysis_job(uuid,uuid)`
- `fail_analysis_job(uuid,uuid,text)`

동시 실행 한도는 Free 1개, Pro 3개다. lease가 만료된 작업은 원자적으로 `queued`로 회수되고 새 `processing_request_id`와 lease를 받는다. 예전 `processing_attempts`는 관측값일 뿐 평생 5회 제한이 아니다.

`PROVIDER_NOT_CONFIGURED`, `PROVIDER_KEY_INVALID`, `PROVIDER_CREDIT_EXHAUSTED`, `PROVIDER_MODEL_INVALID` 등 제공자 설정·크레딧·모델 오류는 티켓을 소비하지 않고 예약을 반환한다.

## `organize-experience` Edge Function

사용자 요청:

```json
{
  "experience_id": "uuid",
  "client_request_id": "uuid",
  "product_key": "basic | precision (선택, 기본 basic)"
}
```

클라이언트는 경험·상품별 `client_request_id`를 안정적으로 보존하고 재시도와 상태 조회에 같은 값을 사용해야 한다. Edge Function은 호환을 위해 누락 시 UUID를 만들지만, 이 경우 브라우저 재접속 복구를 보장할 수 없다.

새 작업은 `check_ai_admission`으로 kill switch, 활성 모델 정책, 티어·동시 실행 한도를 먼저 확인하고 enqueue한다. 접수·처리·성공·실패 이벤트는 운영 이벤트 테이블에 기록한다. 이미 접수된 멱등 재호출은 새 정책 접수와 분리해 기존 durable job 상태를 복구한다.

빠른 경로에서 lease를 바로 얻으면 Edge Function이 파일을 검증하고 제공자를 호출한 뒤 결과 저장, 작업 정산까지 수행한다. 성공 응답은 `candidate`, `version`, `job_id`, `ticket_action`을 포함한다. 성공 job의 재호출도 저장된 candidate를 반환한다. 즉시 lease를 얻지 못하면 `queued` 또는 `processing` 상태로 `202`를 반환할 수 있고, terminal job은 명시적 실패 코드를 반환한다.

`{"action":"drain","max_jobs":n}`은 `service_role` 요청만 허용하는 현재 Edge 기반 drain 경로다. 중앙 VM 상시 consumer는 Post-MVP다.

## 분석 결과 리비전

### `store_analysis_result(uuid,uuid,text,jsonb,jsonb)` — `service_role`

`public.analysis_results`에 파생 결과를 불변 리비전으로 저장한다. 한 경험에는 `is_current=true`인 결과가 하나만 존재한다. 사용자에게 공개되는 필드는 제목, 요약, 분류, 키워드, 특성, 역량, 세부 정보다.

모델 식별자, 정책·프롬프트·도구 버전, 제공자 요청 ID, 토큰, 추정 비용은 `internal.analysis_result_metadata`에만 저장한다. `authenticated`에는 `internal` schema usage와 해당 테이블 SELECT 권한이 없다.

### `revise_analysis_result(uuid,integer,jsonb)` — 소유자

현재 결과와 예상 리비전이 일치할 때 새 `revision_source=user` 리비전을 만든다. 기존 리비전은 수정하지 않는다.

### 활동 폴더 — 소유자

- `save_activity_folder(uuid,text,text)`
- `delete_activity_folder(uuid)`
- `set_activity_folder_link(uuid,uuid,boolean)`

## 공개·개인정보·삭제

### DB 우선 초안 폐기

`discard_experience_draft(uuid)`는 본인 `draft` 또는 `failed` 행을 잠그고 Storage 삭제 의도를 `storage_deletion_outbox`에 기록한 뒤 DB 행을 삭제한다. 브라우저의 Storage DELETE 정책은 없다.

`009`는 `service_role` 전용 정리 계약을 제공한다.

- `claim_storage_cleanup_batch(uuid,integer)`
- `ack_storage_cleanup(uuid,uuid)`
- `fail_storage_cleanup(uuid,uuid,text)`

한 번에 최대 25건을 `FOR UPDATE SKIP LOCKED`로 claim하고 2분 lease, 최대 10회, 지수 backoff를 적용한다. `cleanup-storage-outbox` Edge Function이 정확한 service-role Bearer 요청만 받아 Private Storage에서 객체를 삭제한 뒤 ack/fail한다. 함수 배포와 주기적 호출 scheduler는 운영 환경에서 설정해야 한다.

이미 `failed/refunded`된 분석 작업이 연결돼 있어도 폐기는 FK 충돌 없이 끝나야 한다. experience, job, reservation은 정리하되 `ticket_ledger` 감사 이력은 보존하고 삭제된 참조의 `job_id`, `reservation_id`만 `null`로 바꾼다.

### 파생 스냅샷 공개

- `stage_experience_publication(uuid,uuid,text,text,text,text[],text,text,text,text[],text)` — `service_role`
- `publish_experience_snapshot(uuid,integer,text,uuid,boolean)` — 소유자

공개 단위는 원문 행이 아니라 `experience_public_snapshots`다. 스냅샷에는 `source_text`, Storage key, 첨부 원본 메타, 제공자 식별자, 원시 분석 JSON이 없다. 공개 범위는 `private | crew | school | public`이며 공개 전 스캔과 소유자 승인이 필요하다.

### 삭제 수명주기

- `trash_experience(uuid,integer)` — 소유자
- `restore_experience(uuid,integer)` — 소유자
- `request_experience_purge(uuid,integer)` — 소유자
- `purge_experience(uuid,uuid,text)` — `service_role`
- `purge_experience_derived_data(uuid,uuid)` — `service_role`

파기는 원문·첨부·공개 스냅샷·점수·분석 결과·폴더 링크를 제거하거나 비식별 tombstone으로 바꾸고 진행도와 업적을 다시 계산한다.

## 운영 제어

운영 설정 변경은 `service_role`이면서 `admin_role_assignments`의 활성 `ops_auditor` actor여야 한다.

```text
set_ai_ops_settings(
  boolean,
  numeric,
  text,
  uuid,
  uuid default gen_random_uuid()
)
```

이 RPC는 `admin_audit_logs`를 남기고 같은 트랜잭션에서 `ai_runtime_config.accepting_new_jobs/reason`을 갱신한다. kill switch가 꺼진 상태의 enqueue는 `PROVIDER_UNAVAILABLE`로 거부되며 티켓을 예약하지 않는다.

`ai_model_policies`의 초기 Basic/Precision 정책은 비활성이고 모델·토큰 상한·파일 가산값은 미설정이다. `ai_tier_limits`의 동시 실행 기본값만 Free 1, Pro 3으로 확정되어 있다. 운영 테이블과 RPC는 일반 사용자 UI 계약이 아니다.

비용 경보 임계값 테이블은 준비돼 있지만 초기 50/75/90% 값은 제품 정책으로 고정하지 않아 seed하지 않는다.

## Frontend 호환성 기준

비교 기준은 GitHub 원격 frontend SHA `500ddf5f31117d366fe10f96b8d473ed4ccf552e`다. 이 커밋의 frontend는 `api.ts` 교체 지점만 있고 실제 요청은 localStorage 상태에 머문다.

현재 로컬 미커밋 frontend는 Supabase Auth와 `001`~`002` 골든 패스, `004`의 DB 우선 discard, 경험·상품별 안정적 `client_request_id`, 제한된 queued/processing polling, 학교 이메일 확인 대기 UX를 보완했다. Precision 선택·티켓 잔액과 공개·수명주기·수동 기록·리비전·폴더 UI는 아직 없다.

세부 호환성 매트릭스는 [`../docs/golden-path.md`](../docs/golden-path.md#frontend-호환성-매트릭스)에 고정한다. 분류는 `즉시 호환`, `로컬에서 이미 보완`, `아직 UI 미구현`, `런타임 E2E 미검증`을 구분한다.

## Post-MVP

다음 항목은 현재 백엔드 계약과 구분한다.

- 중앙 VM 상시 queue consumer
- 결제와 티켓 구매
- 광고 보상
- 장기 보존·대규모 retention 자동화
- 미구현 운영자·공개·리비전 관리 UI

`cleanup-storage-outbox` 구현 자체는 MVP에 포함된다. 다만 배포·scheduler와 실제 Storage 삭제 E2E는 운영 출시 절차다.
