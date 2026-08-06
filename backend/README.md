# Backend

CampusQuest 백엔드는 Supabase Auth, PostgreSQL, Private Storage, Edge Functions로 구성됩니다.

- `supabase/migrations`: `001`~`010` 스키마, RPC, RLS, 권한
- `supabase/functions/organize-experience`: OpenAI Responses 경험 정리와 durable job 처리
- `supabase/functions/cleanup-storage-outbox`: service-role 전용 Storage 정리 worker
- `supabase/tests`: PGlite 계약·권한 회귀 테스트
- `docs/golden-path.md`: 현재 계약과 배포 경계

## 로컬 실행

```bash
npx supabase@latest start
npx supabase@latest db reset
cp supabase/functions/.env.example supabase/functions/.env.local
npx supabase@latest functions serve --env-file supabase/functions/.env.local
```

`supabase/functions/.env.local`에는 실제 `OPENAI_API_KEY`가 필요하며 커밋하지 않습니다. 모델은 `gpt-5.6-luna`, 추론 강도는 `high`로 고정됩니다.

## 운영 적용

```bash
npx supabase@latest link --project-ref <project-ref>
npx supabase@latest db push
npx supabase@latest secrets set --env-file supabase/functions/.env.production
npx supabase@latest functions deploy organize-experience
npx supabase@latest functions deploy cleanup-storage-outbox
```

운영 `APP_ORIGINS`, Auth URL, scheduler는 실제 도메인과 프로젝트가 정해진 뒤 설정합니다.
