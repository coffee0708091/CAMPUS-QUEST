# CampusQuest 백엔드 골든 패스

현재 계약은 마이그레이션 `001`~`010`, `organize-experience`, `cleanup-storage-outbox`를 기준으로 한다. `007`은 생성하지 않았다.

## 사용자 기록

```text
Supabase Auth
  → create_experience_draft
  → Private Storage 예약 경로 업로드
  → organize-experience(experience_id, client_request_id, product_key)
  → durable analysis job + ticket reserve
  → OpenAI Responses 응답 검증
  → candidate 검토
  → confirm_experience
  → 점수·업적·진행도 재조회
```

브라우저는 경험과 상품별 `client_request_id`를 보존하며 polling은 최대 8회다. 실패한 업로드만 재시도할 수 있고, 초안 폐기는 Storage 객체를 먼저 지우지 않고 `discard_experience_draft` RPC로 시작한다.

AI 공급자는 OpenAI Responses API만 사용한다. 모델은 `gpt-5.6-luna`, 추론 강도는 `high`, 응답 저장은 `false`로 고정한다. Basic 이미지는 `low`, Precision 이미지는 `high` detail이며 두 상품의 티켓 비용은 각각 1장과 3장이다. 경험별 평생 5회 제한은 없고 `processing_attempts`는 운영 텔레메트리로만 남긴다.

수동 입력은 `create_manual_experience → confirm_experience`, 확정 기록 수정은 `update_confirmed_experience`, 삭제는 `trash_experience`를 사용한다. 프로필, 크루, 목표, 랭킹은 `010`의 전용 RPC와 RLS를 따른다.

## 권한 경계

- 브라우저에는 anon key만 둔다.
- `service_role`, OpenAI 키는 Edge Function secret이다.
- 사용자 점수와 업적은 서버에서 계산한다.
- Storage 정리 drain은 `service_role`만 실행한다.
- 랭킹은 사용자 opt-in이며 본인은 항상 자신의 행만 확인할 수 있다.

## Frontend 호환성 매트릭스

원격 비교 기준 SHA는 `500ddf5f31117d366fe10f96b8d473ed4ccf552e`다. 현재 로컬 frontend는 미커밋 변경이며 배포 완료를 뜻하지 않는다.

| 계약 | 원격 기준 | 현재 로컬 | 실행 검증 |
|---|---|---|---|
| `001`~`002` draft→upload→organize→confirm | 아직 UI 미구현 | 구현 | Auth/RLS/RPC/Private Storage 로컬 E2E 통과 |
| `003` Basic 빠른 경로, 안정적 요청 ID, 제한된 queue polling | 아직 UI 미구현 | 구현 | 실제 Edge Function의 안전한 provider 미설정 실패 통과 |
| `003` Precision 선택과 티켓 잔액 | 아직 UI 미구현 | 백엔드만 구현 | 상품·가격 확정 전이므로 UI에서 의도적으로 제외 |
| `004` DB 우선 `discard_experience_draft` | 아직 UI 미구현 | 구현 | 브라우저 실패 복구와 폐기 통과 |
| `006` AI 접수 정책·운영 이벤트와 일반 UI 분리 | 즉시 호환 | 구현 | 실제 OpenAI 성공 호출만 운영 secret 필요 |
| `009` service-only Storage 정리 계약 | 즉시 호환 | 구현 | service-role 빈 drain과 Storage E2E 통과, 운영 scheduler 필요 |
| `010` Auth 프로필·크루·목표·수정·랭킹 | 기준 외 | 구현 | 로컬 API와 브라우저 주요 흐름 통과 |

## 배포 전 운영 설정

실제 배포 전에는 Supabase 프로젝트 링크, 마이그레이션 적용, 두 Edge Function 배포, Auth redirect URL, OpenAI secrets, Storage cleanup scheduler를 운영 환경에서 설정하고 확인한다.

학교 가입 보상은 wildcard 없이 exact domain만 허용한다. 운영자가 `school_institutions`와 `school_email_domains`에 승인된 학교와 도메인을 등록하기 전에는 보상 티켓이 발급되지 않는다.
