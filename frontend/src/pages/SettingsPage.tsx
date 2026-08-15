import { LogOut, MonitorCog, Moon, Plus, RotateCcw, Save, SlidersHorizontal, Sun, Target, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/common/Button';
import { CreateGoalModal } from '../components/guide/CreateGoalModal';
import { GoalPlanner } from '../components/guide/GoalPlanner';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useAchievementsQuery, useGoalsQuery } from '../hooks/useCampusData';
import { achievementCountsBySurface } from '../services/achievementPresentation';
import type { UserProfile } from '../types';
import '../styles/settings-theme.css';

type SettingsTab = 'personal' | 'goals' | 'display';

interface DisplayPreferences {
  theme: 'light' | 'dark';
  density: 'comfortable' | 'compact';
  motion: 'full' | 'reduced';
  contrast: 'default' | 'high';
}

const DISPLAY_PREFERENCES_KEY = 'cq-display-preferences-v1';
const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  theme: 'light',
  density: 'comfortable',
  motion: 'full',
  contrast: 'default',
};

function readDisplayPreferences(): DisplayPreferences {
  try {
    const saved = window.localStorage.getItem(DISPLAY_PREFERENCES_KEY);
    return saved
      ? { ...DEFAULT_DISPLAY_PREFERENCES, ...JSON.parse(saved) as Partial<DisplayPreferences> }
      : DEFAULT_DISPLAY_PREFERENCES;
  } catch {
    return DEFAULT_DISPLAY_PREFERENCES;
  }
}

export function SettingsPage() {
  const { profile: serverProfile, updateProfile, refreshServerData, setOnboardingOpen } = useApp();
  const { data: achievements = [] } = useAchievementsQuery();
  const { data: goals = [] } = useGoalsQuery();
  const { signOut } = useAuth();
  const [profile, setProfile] = useState<UserProfile>(serverProfile);
  const [hobbies, setHobbies] = useState(serverProfile.hobbies.join(', '));
  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>('personal');
  const [displayPreferences, setDisplayPreferences] = useState<DisplayPreferences>(readDisplayPreferences);
  const [displaySaved, setDisplaySaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const achievementCount = achievementCountsBySurface(achievements).profile;

  useEffect(() => {
    setProfile(serverProfile);
    setHobbies(serverProfile.hobbies.join(', '));
  }, [serverProfile]);

  useEffect(() => {
    document.documentElement.dataset.cqTheme = displayPreferences.theme;
    document.documentElement.dataset.cqDensity = displayPreferences.density;
    document.documentElement.dataset.cqMotion = displayPreferences.motion;
    document.documentElement.dataset.cqContrast = displayPreferences.contrast;
  }, [displayPreferences]);

  const update = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => {
    setProfile((previous) => ({ ...previous, [key]: value }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await updateProfile({
        ...profile,
        hobbies: hobbies.split(',').map((item) => item.trim()).filter(Boolean),
      });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '프로필을 저장하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const logout = async () => {
    setError('');
    try {
      await signOut();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '로그아웃하지 못했습니다.');
    }
  };

  const saveDisplayPreferences = (event: FormEvent) => {
    event.preventDefault();
    window.localStorage.setItem(DISPLAY_PREFERENCES_KEY, JSON.stringify(displayPreferences));
    document.documentElement.dataset.cqTheme = displayPreferences.theme;
    document.documentElement.dataset.cqDensity = displayPreferences.density;
    document.documentElement.dataset.cqMotion = displayPreferences.motion;
    document.documentElement.dataset.cqContrast = displayPreferences.contrast;
    setDisplaySaved(true);
    window.setTimeout(() => setDisplaySaved(false), 1800);
  };

  return (
    <div className="settings-page">
      <header className="settings-page-intro">
        <div className="settings-page-intro__copy">
          <h1>Settings</h1>
          <p>프로필과 기록 자가진단 기준을 관리하세요.</p>
        </div>
      </header>

      <section className="settings-page-shell">
        <nav className="settings-primary-tabs" role="tablist" aria-label="설정 메뉴">
          {([
            ['personal', '개인정보'],
            ['goals', '목표설정'],
            ['display', '화면설정'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className={activeTab === id ? 'is-active' : ''}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        {activeTab === 'personal' && (
          <div className="settings-layout settings-layout--home-aligned settings-tab-panel" role="tabpanel">
            <section className="settings-profile-card">
              <span className="settings-profile-kicker">MY PROFILE</span>
              <div className="avatar avatar--xl">{profile.nickname.slice(0, 1)}</div>
              <h2>{profile.nickname}</h2>
              <p>{profile.bio || '한 줄 소개를 작성해보세요.'}</p>
              <div>
                <span>{profile.university}</span>
                <strong>{profile.major || '전공 미설정'}</strong>
              </div>
              <div>
                <span>해제 업적</span>
                <strong data-achievement-count="profile">{achievementCount}개</strong>
              </div>
              <Button variant='ghost' icon={<LogOut size={17} />} onClick={() => void logout()}>로그아웃</Button>
              <Button variant="secondary" onClick={() => setOnboardingOpen(true)}>시작 설정 다시 보기</Button>
            </section>

            <section className="settings-form-card">
              <header>
                <span className="settings-section-icon"><UserRound size={20} /></span>
                <div><h2>개인정보</h2><p>활동 예시, 업적, 크루 프로필에 사용되는 기본 정보입니다.</p></div>
              </header>
              <form className="form-grid" onSubmit={submit}>
                <label className="field"><span>닉네임</span><input maxLength={24} value={profile.nickname} onChange={(e) => update('nickname', e.target.value)} /></label>
                <label className="field"><span>학년</span><select value={profile.grade} onChange={(e) => update('grade', e.target.value)}><option>1학년</option><option>2학년</option><option>3학년</option><option>4학년</option><option>5학년</option><option>6학년</option></select></label>
                <label className="field"><span>학번</span><input maxLength={30} value={profile.studentId} onChange={(e) => update('studentId', e.target.value)} /></label>
                <label className="field"><span>학교</span><input maxLength={120} value={profile.university} onChange={(e) => update('university', e.target.value)} /></label>
                <label className="field field--wide"><span>전공</span><input maxLength={60} value={profile.major} onChange={(e) => update('major', e.target.value)} /></label>
                <label className="field field--wide"><span>취미 · 관심사</span><input value={hobbies} onChange={(e) => setHobbies(e.target.value)} /></label>
                <label className="field field--wide"><span>한 줄 소개</span><textarea rows={4} maxLength={300} value={profile.bio} onChange={(e) => update('bio', e.target.value)} /></label>
                <label className="field field--wide"><span>랭킹 공개</span><input type="checkbox" checked={profile.rankingVisible} onChange={(e) => update('rankingVisible', e.target.checked)} /> 다른 사용자에게 내 닉네임과 점수를 공개합니다.</label>

                <div className="settings-actions field--wide">
                  <span className={saved ? 'save-message is-visible' : 'save-message'}>저장되었습니다.</span>
                  <Button type="submit" icon={<Save size={17} />} disabled={submitting}>{submitting ? '저장 중…' : '개인정보 저장'}</Button>
                </div>
                {error && <p className="form-error field--wide" role="alert">{error}</p>}
              </form>
            </section>

            <section className="settings-danger-card">
              <div><RotateCcw size={20} /><div><h3>서버 데이터 새로고침</h3><p>Supabase에 저장된 최신 프로필과 활동을 다시 불러옵니다.</p></div></div>
              <Button variant="secondary" onClick={() => void refreshServerData()}>새로고침</Button>
            </section>
          </div>
        )}

        {activeTab === 'goals' && (
          <div className="settings-layout settings-layout--home-aligned settings-tab-panel" role="tabpanel">
            <section className="settings-profile-card settings-goal-summary-card">
              <span className="settings-profile-kicker">MY DIRECTION</span>
              <span className="settings-summary-icon"><Target size={27} /></span>
              <h2>현재 목표</h2>
              <strong>{profile.careerInterest || '목표 미설정'}</strong>
              <p>경험 기록과 활동 아이디어 예시를 살펴볼 때 참고하는 목표입니다.</p>
              <div><span>Study / Play</span><strong>{profile.studyRatio}:{100 - profile.studyRatio}</strong></div>
            </section>

            <section className="settings-form-card">
              <header>
                <span className="settings-section-icon"><Target size={20} /></span>
                <div><h2>목표설정</h2><p>진로 방향과 자가진단 참고 비율을 조정하세요.</p></div>
              </header>
              <form className="form-grid" onSubmit={submit}>
                <label className="field field--wide"><span>관심 직무 · 진로</span><input maxLength={120} value={profile.careerInterest} onChange={(e) => update('careerInterest', e.target.value)} placeholder="예: 데이터 분석, UX 디자인" /></label>
                <label className="field field--wide"><span>활동 예시에 참고할 관심사</span><input value={hobbies} onChange={(e) => setHobbies(e.target.value)} placeholder="쉼표로 구분해 입력하세요" /></label>
                <div className="ratio-setting field--wide">
                  <div><SlidersHorizontal size={18} /><span>Study / Play 비율</span><strong>{profile.studyRatio}:{100 - profile.studyRatio}</strong></div>
                  <input type="range" min="0" max="100" step="5" value={profile.studyRatio} onChange={(e) => update('studyRatio', Number(e.target.value))} />
                </div>
                <div className="settings-actions field--wide">
                  <span className={saved ? 'save-message is-visible' : 'save-message'}>저장되었습니다.</span>
                  <Button type="submit" icon={<Save size={17} />} disabled={submitting}>{submitting ? '저장 중…' : '목표 저장'}</Button>
                </div>
                {error && <p className="form-error field--wide" role="alert">{error}</p>}
              </form>
              <section className="settings-goal-planners" aria-label="실행 목표">
                <header>
                  <div><h3>실행 목표</h3><p>목표별 할 일을 서버에 저장하고 완료 상태를 관리합니다.</p></div>
                  <Button type="button" icon={<Plus size={16} />} onClick={() => setGoalModalOpen(true)}>목표 추가</Button>
                </header>
                {goals.length > 0
                  ? <div className="goal-list">{goals.map((goal) => <GoalPlanner key={goal.id} goal={goal} />)}</div>
                  : <p className="settings-goal-empty">아직 실행 목표가 없습니다.</p>}
              </section>
            </section>
          </div>
        )}

        {activeTab === 'display' && (
          <div className="settings-layout settings-layout--home-aligned settings-tab-panel" role="tabpanel">
            <section className="settings-profile-card settings-display-summary-card">
              <span className="settings-profile-kicker">DISPLAY PREVIEW</span>
              <span className="settings-summary-icon"><MonitorCog size={27} /></span>
              <h2>화면 환경</h2>
              <p>집중하기 편한 화면 모드와 밀도, 움직임, 대비를 선택할 수 있어요.</p>
              <div><span>현재 화면 모드</span><strong>{displayPreferences.theme === 'dark' ? '다크 모드' : '일반 모드'}</strong></div>
            </section>

            <section className="settings-form-card">
              <header>
                <span className="settings-section-icon"><MonitorCog size={20} /></span>
                <div><h2>화면설정</h2><p>표시 밀도와 움직임 효과를 내 사용 환경에 맞게 설정하세요.</p></div>
              </header>
              <form className="form-grid settings-display-form" onSubmit={saveDisplayPreferences}>
                <div className="field field--wide settings-theme-setting">
                  <span>화면 모드</span>
                  <div className="settings-theme-options">
                    <button
                      type="button"
                      className={displayPreferences.theme === 'light' ? 'is-selected' : ''}
                      aria-pressed={displayPreferences.theme === 'light'}
                      onClick={() => setDisplayPreferences((current) => ({ ...current, theme: 'light' }))}
                    >
                      <Sun size={21} />
                      <span><strong>일반 모드</strong><small>밝고 편안한 기본 화면</small></span>
                    </button>
                    <button
                      type="button"
                      className={displayPreferences.theme === 'dark' ? 'is-selected' : ''}
                      aria-pressed={displayPreferences.theme === 'dark'}
                      onClick={() => setDisplayPreferences((current) => ({ ...current, theme: 'dark' }))}
                    >
                      <Moon size={21} />
                      <span><strong>다크 모드</strong><small>눈부심을 줄인 어두운 화면</small></span>
                    </button>
                  </div>
                </div>
                <label className="field field--wide"><span>화면 밀도</span><select value={displayPreferences.density} onChange={(e) => setDisplayPreferences((current) => ({ ...current, density: e.target.value as DisplayPreferences['density'] }))}><option value="comfortable">여유롭게</option><option value="compact">간결하게</option></select></label>
                <label className="field field--wide"><span>모션 효과</span><select value={displayPreferences.motion} onChange={(e) => setDisplayPreferences((current) => ({ ...current, motion: e.target.value as DisplayPreferences['motion'] }))}><option value="full">기본 효과</option><option value="reduced">움직임 줄이기</option></select></label>
                <label className="field field--wide"><span>화면 대비</span><select value={displayPreferences.contrast} onChange={(e) => setDisplayPreferences((current) => ({ ...current, contrast: e.target.value as DisplayPreferences['contrast'] }))}><option value="default">기본 대비</option><option value="high">높은 대비</option></select></label>
                <div className="settings-actions field--wide">
                  <span className={displaySaved ? 'save-message is-visible' : 'save-message'}>적용되었습니다.</span>
                  <Button type="submit" icon={<Save size={17} />}>화면설정 적용</Button>
                </div>
              </form>
            </section>
          </div>
        )}
      </section>
      <CreateGoalModal open={goalModalOpen} onClose={() => setGoalModalOpen(false)} />
    </div>
  );
}
