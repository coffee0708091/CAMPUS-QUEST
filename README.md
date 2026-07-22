# CQ Achievement Platform — Frontend Draft

대학생의 공부·놀이·커뮤니티 활동을 **경험 카드 → 업적 카드 → 칭호·가이드**로 연결하는 React 기반 프론트엔드 초안입니다.

## 폴더 구조

```text
cq-achievement-platform/
├─ backend/                 # 백엔드 진입 안내와 초기 API 초안
├─ frontend/                # React + TypeScript + Vite 프론트엔드
├─ supabase/                # DB·RLS·Storage 정책·Edge Function
├─ docs/backend-mvp-design.md # 백엔드 설계와 실제 계약
└─ docs/reference-ui.png    # 제공된 디자인 참고 이미지
```

## 실행

```bash
cd frontend
npm install
npm run dev
```

프로덕션 빌드 검증:

```bash
npm run build
```

## 현재 구현 범위

- 첫 시작 프로필 입력: 닉네임, 학년, 학번, 취미, Study/Play 비율
- Study 비율이 일정 기준 이상일 때 전공·취업 관련 입력 항목 표시
- 경험 카드 등록·검색·필터링·공개 범위 설정
- 경험 카드 수와 조합을 바탕으로 업적 카드 자동 생성
- 누적 점수 기반 티어 표시
- 공개/비공개 크루, 활동 제안, 크루 랭크
- 기존 경험을 바탕으로 목표별 필수/선택 활동 가이드
- localStorage 기반 데모 데이터 유지
- 반응형 데스크톱/태블릿/모바일 레이아웃

## 백엔드 연동 지점

`frontend/src/services/api.ts`에 API 교체 지점을 모아 두었습니다. 현재는 모든 데이터가 프론트엔드 상태와 localStorage에서 동작합니다.

백엔드 MVP는 Supabase Auth, PostgreSQL, Storage, Edge Function으로 구현되어 있습니다. 아직 현재 Vite 프론트엔드와 연결되지는 않았습니다.

```bash
supabase start
supabase db reset
supabase functions serve organize-experience \
  --env-file supabase/functions/.env.local
```

환경변수 예시는 `supabase/functions/.env.example`, 세부 계약과 배포 절차는 `docs/backend-mvp-design.md`에서 확인할 수 있습니다.

## 추가 문서

- `docs/open-questions.md`: 서비스 정책 확정이 필요한 항목
- `docs/design-notes.md`: 디자인 수정 위치와 이미지 필드 안내
- `docs/backend-mvp-design.md`: Supabase 백엔드 MVP 설계와 운영 경계
