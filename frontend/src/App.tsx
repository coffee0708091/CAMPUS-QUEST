import { AppShell } from './components/layout/AppShell';
import { ExperienceCardModal } from './components/achievements/ExperienceCardModal';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { useApp } from './contexts/AppContext';
import { useAuth } from './contexts/AuthContext';
import { AchievementsPage } from './pages/AchievementsPage';
import { ArchivePage } from './pages/ArchivePage';
import { CrewPage } from './pages/CrewPage';
import { GuidePage } from './pages/GuidePage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RankingPage } from './pages/RankingPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignUpPage } from './pages/SignUpPage';

export default function App() {
  const { configured, loading, user } = useAuth();
  const {
    currentPage,
    isExperienceModalOpen,
    setExperienceModalOpen,
    isOnboardingOpen,
    setOnboardingOpen,
  } = useApp();

  if (!configured) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <h1>Supabase 연결이 필요합니다.</h1>
          <p><code>VITE_SUPABASE_URL</code>과 <code>VITE_SUPABASE_ANON_KEY</code>를 설정해주세요.</p>
        </section>
      </main>
    );
  }
  if (loading) {
    return <main className="auth-page"><p>로그인 상태를 확인하고 있습니다…</p></main>;
  }
  if (!user) {
    return currentPage === 'signup' ? <SignUpPage /> : <LoginPage />;
  }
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
