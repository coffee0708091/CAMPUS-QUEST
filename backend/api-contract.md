# CampusQuest API 계약

현재 클라이언트는 별도 REST 서버 없이 Supabase Auth, PostgreSQL RPC/RLS,
Private Storage, Edge Functions를 사용한다.

## 인증과 프로필

- Auth: `signUp`, `signInWithPassword`, `signOut`
- 조회: `profiles`
- 변경: `update_my_profile`

프로필 테이블 직접 변경은 차단하며 로그인 사용자는 전용 RPC로 본인 정보만
수정한다.

## 경험 기록

AI 정리:

```text
create_experience_draft
  → experience-files 예약 경로 업로드
  → organize-experience
  → candidate 검토
  → confirm_experience
```

수동 기록과 관리:

- 생성: `create_manual_experience` → `confirm_experience`
- 수정: `update_confirmed_experience`
- 삭제: `trash_experience`
- 실패한 초안 폐기: `discard_experience_draft`
- 조회: `experiences`, `experience_attachments`, `score_events`

Private Storage 업로드는 예약된 사용자·경험·파일 크기·MIME과 일치해야 한다.
다운로드 링크는 짧은 만료 시간의 signed URL로 발급한다.

## 앱 데이터

- 진행도: `user_progress`
- 업적: `achievement_progress`, `achievements`
- 크루: `list_crews`, `create_crew`, `toggle_crew_membership`
- 목표: `user_goals`, `user_goal_items`, `create_goal`, `toggle_goal_item`
- 개인 랭킹: `list_personal_rankings`

랭킹은 사용자 opt-in이며 서버가 계산한 점수만 사용한다.

## 서버 전용

- `organize-experience`: OpenAI Responses 분석, durable job, ticket 정산
- `cleanup-storage-outbox`: 삭제 outbox drain
- `organize-experience`의 `action=drain`: background job drain

`service_role`, OpenAI 키는 브라우저에 전달하지 않는다.
상세 상태·실패·재시도 계약은 [docs/golden-path.md](docs/golden-path.md)를
기준으로 한다.
