# GPT Pro CampusQuest 아키텍처 검토

- 실행일: 2026-07-22 KST
- Provider UI: ChatGPT
- 프로젝트: campus_project
- 표시 모델/모드: Pro
- 대화 URL: https://chatgpt.com/g/g-p-6a60d5e13be081918c33c1a99c01ae02-campus-project/c/6a60d6b1-2ca4-83ee-bb66-09463b0e4221
- UI 처리 표시: 7m 41s
- UI 검색 표시: Searched 120 websites

## 전달 프롬프트

CampusQuest 아키텍처를 깊게 검토해 주세요. 단순 아이디어 나열이 아니라, 현재 구현을 전제로 MVP에서 실제로 채택할 수 있는 결론과 단계별 진화 경로가 필요합니다.

제품 목표는 대학생이 텍스트와 이미지를 올리면 AI가 경험 카드 후보를 만들고, 사용자가 확정하면 점수·업적·진행도가 반영되는 서비스입니다. 장기적으로는 LLM이 Codex 같은 도구 호출 에이전트와 함께 동작해 사용자의 경험 정리·추천·작업을 수행하게 하고 싶습니다.

현재 구현 리뷰:

- React 프런트 → Supabase RPC/Private Storage → Supabase Edge Function → OpenRouter chat/completions → strict JSON Schema 검증 → candidate 저장 → 사용자 확인 → confirm RPC에서 점수·업적 반영
- OpenRouter 전용이며 API 키와 모델은 서버 secret, 기본 모델·demo fallback·다른 Provider 호환 계층 없음
- JWT/소유권/CORS, 이미지 개수·크기·MIME·magic bytes·SHA-256, 사용자별 분당·일일 요청 제한
- draft → processing → candidate → confirmed 상태 전이, row lock/advisory lock, composite ownership FK, 중복 점수 방지, RLS
- 최대 이미지 3개, 파일당 5MiB/총 10MiB, 부분 업로드 재시도, 계정 전환 stale async 방지, 모달 포커스
- 경험 하나당 성공·실패 포함 평생 최대 5회
- 로컬 검증 9/9 통과, 실제 Supabase 배포와 OpenRouter E2E는 미실행

미수정 결함:

1. Storage 선삭제 후 DB 폐기로 인한 상태 전환 경쟁
2. 5번째 processing stale 상태의 영구 고착 가능성
3. 잘못된 OpenRouter 키·모델·크레딧도 사용자 횟수 소비

검토 요청:

1. 평생 5회 대신 비용·위험 기반 quota/credit 설계
2. 무료·신규·장기 신뢰·CREW 일반·CREW장·헤비유저·구독 사용자 차등 정책과 Sybil 방어
3. 텍스트·이미지·모델 비용·실패·재시도의 quota 반영
4. 프롬프트 인젝션과 자동화 DDoS 방어
5. Codex형 툴 호출의 신뢰 경계·sandbox·allowlist·승인·감사 로그
6. Supabase/OpenRouter, Desktop VM, outbound worker 기반 하이브리드 비교
7. data URL 이미지 처리의 전환 기준
8. MVP·성장기·툴콜/VM 단계 구분
9. 미수정 결함의 최소 수정 순서

## GPT Pro 원문 응답

### 결론

지금 구조는 “단일 동기 Edge 호출 + 상태 전이 + 사용자 확인”이라는 MVP로는 매우 좋은 출발점입니다. 다만 (1) 횟수 기반 제한을 비용·리스크 기반 credit으로 전환, (2) 분석 시도(analysis job)와 경험(experience) 상태를 분리, (3) 과금·실패·재시도를 명확히 분류하는 ledger 구조 도입, 이 세 가지만 해주면 현재 코드 위에서 큰 재작성 없이도 안정성·비용 통제·보안이 한 단계 올라갑니다. 나머지는 전부 나중에 붙여도 되는 레이어입니다. 과설계 없이 MVP를 안전하게 출시하려면 DB 원자성, 최소 credit, provider guardrail, 에러 taxonomy만 먼저 넣고 나머지는 지표를 보고 붙이는 것이 최적입니다.

### 권장 아키텍처

핵심 변화:

- Experience 상태와 Analysis Job 분리
- Credit Ledger: 예약 → 정산
- Idempotent Job + Lease 기반 처리
- Provider Guardrail: OpenRouter max_price, allowlist 등

최소 데이터 모델:

    experiences(
      id, user_id,
      status: draft|candidate|confirmed|discarded,
      current_candidate_id,
      version,
      created_at, updated_at
    )

    analysis_jobs(
      id, experience_id, user_id,
      client_request_id,
      status: queued|processing|succeeded|failed|cancelled,
      lease_expires_at,
      attempt_index,
      failure_class,
      reserved_credits,
      charged_credits,
      actual_cost_microusd,
      provider_generation_id,
      created_at, finished_at
    )

    credit_accounts(
      user_id,
      available,
      held,
      period_start
    )

    credit_ledger(
      id, user_id, job_id,
      type: grant|reserve|release|charge,
      amount,
      created_at
    )

요청 흐름:

1. 시작 RPC: experience row lock → stale job cleanup → credit reserve → job 생성
2. Edge Function: OpenRouter 호출 → strict JSON 검증
3. 완료: success는 candidate 저장과 charge settle, failure는 release 또는 partial charge

Provider guardrail:

- 모델 allowlist + max_price
- 데이터 수집 금지 설정
- fallback 모델 제한
- generation ID를 통한 실제 비용 조회

### Quota / Credit 정책

권장 단위:

- 1 credit = 내부 비용 0.001달러
- 최소 1 credit 과금
- 요청 1회는 대략 1~10 credits로 모델링

| 사용자 유형 | 월 기본 크레딧 | 추가 보너스 | 동시 작업 | 일일 제한 | 비고 |
|---|---:|---:|---:|---:|---|
| 미검증 | 5 | 없음 | 1 | 5 | Sybil 방지 |
| 신규 검증 완료 | 100 | 첫 confirm +20 | 1 | 20 | 초기 유입 |
| 일반 무료 | 100 | 없음 | 1 | 20 | 기본 |
| 장기 신뢰 사용자 | 160 | 없음 | 2 | 40 | 조건 기반 |
| CREW 일반 | +20 | 없음 | 2 | 50 | 활동 기반 |
| CREW 리더 | +40, shared pool 200 | 없음 | 2 | 60 | 역할 악용 방지 필요 |
| 헤비유저 | +100 조건부 | 없음 | 2 | 60 | 품질 기반 |
| 구독 사용자 | 1000 | 최대 1200 cap | 3 | 200 | 수익 모델 |

신뢰 사용자 조건:

- 가입 90일 이상
- campus 인증
- 활동일 12일 이상
- confirm 10건 이상
- abuse 없음
- 가입 기간만으로 승급하지 않음

과금 규칙:

| 상황 | 크레딧 |
|---|---|
| 성공 | 실제 비용 |
| 모델 JSON 실패 | 1회 재시도 후 0 |
| 시스템 오류 401/402/404 | 0 |
| Provider 5xx/429 | 0 |
| 이미 실행된 사용자 취소 | 실제 비용 |
| Validation 실패 | 0 |

### 공격·프롬프트 인젝션 방어

| 레이어 | 공격 | MVP 대응 | 확장 대응 |
|---|---|---|---|
| App | 자동화 요청 | rate limit + captcha | device reputation |
| DB | race/quota 우회 | row lock + unique job | audit + anomaly |
| Edge | DDoS | 요청 제한 | global circuit breaker |
| OpenRouter | 비용 폭주 | max_price + key limit | multi-key budget |
| Prompt | injection | schema + no tools | taint tracking |
| Tool | 권한 상승 | MVP에는 도구 없음 | approval + sandbox |

핵심 원칙:

- 모든 사용자 입력은 untrusted
- 모든 LLM 출력도 untrusted
- 점수 계산은 서버만 수행

### Supabase / Desktop VM / Hybrid 비교

| 항목 | Supabase | Desktop VM | Hybrid |
|---|---|---|---|
| 구현 난이도 | 낮음 | 높음 | 매우 높음 |
| 가용성 | 높음 | 낮음 | 중간 |
| 보안 | 중앙 통제 | 취약 | 별도 설계 필요 |
| 비용 | 직접 부담 | 일부 오프로드 | 혼합 |
| 확장성 | 높음 | 낮음 | 높음 |
| 추천 | MVP | 비추천 | 성장 이후 |

Hybrid 권장 구조:

- Cloud = Control Plane
- Worker = outbound polling
- inbound port 없음
- polling 또는 WebSocket
- signed job
- tunnel은 공격면 증가 때문에 불필요

### 이미지 처리

현재 data URL은 base64 오버헤드와 메모리 복제가 있지만 MVP에서는 유지할 수 있습니다.

| 조건 | 조치 |
|---|---|
| p95 15초 초과 | signed URL |
| 이미지 6MB 초과 | signed URL |
| 실패율 1% 초과 | async worker |
| 하루 job 1000건 초과 | queue |

추천은 MVP에서는 현재 방식을 유지하고 Beta에서 signed URL로 전환하는 것입니다.

### 로드맵

MVP:

- 미수정 결함 3개 수정
- credit reserve 최소 구현
- provider guardrail
- idempotency

성장기:

- async queue
- signed URL
- credit 정산 자동화
- trust tier

Tool/Agent 단계:

- sandbox VM
- tool approval
- audit log
- capability token

### 지금 반드시 고칠 5개

1. Storage 삭제 race: DB 상태 먼저 변경 + outbox
2. stale processing deadlock: lease + stale cleanup 먼저
3. 잘못된 config 과금: failure_class 분리 + no charge
4. idempotency + credit reserve: duplicate 요청 방지
5. 점수 계산 서버화: LLM이 점수를 결정하지 않게 유지

### 선택하지 말아야 할 구조

- lifetime 5회 제한: 비용과 무관하고 UX를 해침
- 지금 multi-provider abstraction: OpenRouter가 이미 해결하며 과설계
- Desktop-only 구조: 가용성 문제
- LLM의 직접 tool 실행: 권한 상승에 취약
- data URL을 대규모까지 유지: 메모리 병목

### 마지막 정리

당장 필요한 것은 credit + ledger, job + idempotency, failure taxonomy입니다. 이 세 가지가 비용 통제, UX 개선, 보안 안정성을 함께 해결하며 나머지는 지표를 보고 추가할 수 있습니다.

## Codex 검토 주의사항

- 위 수치와 임계치는 GPT Pro의 제안값이며 제품 가격이나 보장된 플랫폼 한도가 아닙니다.
- OpenRouter 모델별 실제 가격과 지원 파라미터, Supabase 런타임 한도는 구현 직전에 공식 문서로 다시 검증해야 합니다.
- GPT Pro가 제안한 전체 ledger/job 분리는 유효한 성장 방향이지만, MVP에서 네 테이블을 한꺼번에 추가할 필요가 있는지는 현재 코드 리뷰 후 최소 diff로 다시 판단합니다.
