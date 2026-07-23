# 디자인 수정 안내

## 가장 먼저 수정할 곳

- 전체 색상: `frontend/src/styles/globals.css`의 `:root` 변수
- 전체 레이아웃: `frontend/src/styles/components.css`의 `1. APP LAYOUT`
- 좌측 메뉴: `components/layout/Sidebar.tsx`
- 상단 헤더: `components/layout/Header.tsx`
- 업적 메인 화면: `pages/AchievementsPage.tsx`
- 업적 카드 모양: `components/achievements/AchievementCard.tsx`
- 경험 등록 화면: `components/achievements/ExperienceCardModal.tsx`
- 시작 정보 화면: `components/onboarding/OnboardingModal.tsx`

## 이미지 처리

현재 프로토타입은 외부 이미지 주소에 의존하지 않고 CSS 그래픽과 아이콘으로 구성했습니다. 실제 서비스에서는 다음 필드를 추가하는 것이 좋습니다.

- `ExperienceCard.coverImageUrl`
- `UserProfile.avatarUrl`
- `Crew.coverImageUrl`
- `AchievementBadge.imageUrl`

## 화면 전환

빠른 프로토타입을 위해 URL 라우팅 없이 `currentPage` 상태로 화면을 전환합니다. URL 공유와 브라우저 뒤로가기가 필요해지면 React Router를 추가하세요.
