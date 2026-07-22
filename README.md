# CQ Achievement Platform — Frontend Draft

대학생의 공부·놀이·커뮤니티 활동을 **경험 카드 → 업적 카드 → 칭호·가이드**로 연결하는 React 기반 프론트엔드 초안입니다.

## 폴더 구조

```text
cq-achievement-platform/
├─ backend/                 # 향후 API 서버가 들어갈 자리(현재는 문서만 포함)
├─ frontend/                # React + TypeScript + Vite 프론트엔드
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

## 추가 문서

- `docs/open-questions.md`: 서비스 정책 확정이 필요한 항목
- `docs/design-notes.md`: 디자인 수정 위치와 이미지 필드 안내
