import { AppShell } from './components/layout/AppShell';
import { ExperienceCardModal } from './components/achievements/ExperienceCardModal';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { useApp } from './contexts/AppContext';
import { AchievementsPage } from './pages/AchievementsPage';
import { ArchivePage } from './pages/ArchivePage';
import { CrewPage } from './pages/CrewPage';
import { GuidePage } from './pages/GuidePage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RankingPage } from './pages/RankingPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignUpPage } from './pages/SignUpPage';

/**
 * 라우터 라이브러리를 쓰지 않은 단일 페이지 프로토타입입니다.
 * URL 공유가 필요해지면 currentPage를 React Router 경로로 교체하면 됩니다.
 */
export default function App() {
  const {
    currentPage,
    isExperienceModalOpen,
    setExperienceModalOpen,
    isOnboardingOpen,
    setOnboardingOpen,
  } = useApp();

  if (currentPage === 'login') return <LoginPage />;
  if (currentPage === 'signup') return <SignUpPage />;

  const page = {
    home: <HomePage />,
    archive: <ArchivePage />,
    crew: <CrewPage />,
    achievements: <AchievementsPage />,
    ranking: <RankingPage />,
    guide: <GuidePage />,
    settings: <SettingsPage />,
  }[currentPage];

  return (
    <>
      <AppShell>{page}</AppShell>
      <ExperienceCardModal
        open={isExperienceModalOpen}
        onClose={() => setExperienceModalOpen(false)}
      />
      <OnboardingModal
        open={isOnboardingOpen}
        onClose={() => setOnboardingOpen(false)}
      />
    </>
  );
}
