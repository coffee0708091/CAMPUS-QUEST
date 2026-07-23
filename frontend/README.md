# Frontend

React + TypeScript + Vite 기반의 CQ 프론트엔드 프로토타입입니다.

## 실행

```bash
npm install
npm run dev
```

## 주요 설계

- 별도 라우터 없이 `AppContext`의 `currentPage`로 화면 전환
- `localStorage`에 프로필, 경험 카드, 크루, 목표 저장
- 업적 계산: `src/services/achievementEngine.ts`
- 활동 추천: `src/services/recommendationEngine.ts`
- 향후 API 교체 지점: `src/services/api.ts`
- 디자인 토큰: `src/styles/globals.css`
- 화면별 세부 스타일: `src/styles/components.css`
- UI 구현 정리: `docs/UI_IMPLEMENTATION_SUMMARY.md`
- 디자인 수정 안내: `docs/design-notes.md`
- 제품 정책 미확정 항목: `docs/open-questions.md`

## 환경 변수

백엔드가 연결되면 `frontend/.env`를 만들고 아래 값을 설정할 수 있습니다.

```env
VITE_API_BASE_URL=http://localhost:3000/api
```
