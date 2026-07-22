import {
  Bell,
  Camera,
  Check,
  Eye,
  Flag,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UserRound,
  Users,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/common/Button';
import { useApp } from '../contexts/AppContext';
import type { UserProfile } from '../types';
import '../styles/profile-figma.css';

type ProfileTab = 'profile' | 'goals' | 'display';

const PROFILE_TABS: Array<{ id: ProfileTab; label: string }> = [
  { id: 'profile', label: '개인정보' },
  { id: 'goals', label: '목표 설정' },
  { id: 'display', label: '화면 설정' },
];

export function SettingsPage() {
  const { state, updateProfile, resetDemo, setOnboardingOpen } = useApp();
  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');
  const [profile, setProfile] = useState<UserProfile>(state.profile);
  const [hobbies, setHobbies] = useState(state.profile.hobbies.join(', '));
  const [saved, setSaved] = useState(false);
  const [notifications, setNotifications] = useState({ general: true, crew: true, activity: true });
  const [theme, setTheme] = useState<'light' | 'system' | 'dark'>('light');

  useEffect(() => {
    setProfile(state.profile);
    setHobbies(state.profile.hobbies.join(', '));
  }, [state.profile]);

  const update = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => {
    setProfile((previous) => ({ ...previous, [key]: value }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    updateProfile({
      ...profile,
      hobbies: hobbies.split(',').map((item) => item.trim()).filter(Boolean),
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="profile-page">
      <nav className="profile-tabs" role="tablist" aria-label="프로필 설정 메뉴">
        {PROFILE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'is-active' : ''}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <form className="profile-surface" onSubmit={submit}>
        <section className="profile-identity">
          <div className="profile-avatar" aria-hidden="true">
            {profile.nickname.slice(0, 1)}
            <span><Camera size={14} /></span>
          </div>
          <div className="profile-identity__name">
            <h1>{profile.nickname}</h1>
            <span>닉네임</span>
            <strong>{profile.nickname}</strong>
          </div>
          <dl>
            <div><dt>학과 / 학년</dt><dd>{profile.major || '전공 미설정'} {profile.grade}</dd></div>
            <div><dt>학교</dt><dd>{profile.university}</dd></div>
          </dl>
          <Button type="button" variant="secondary" size="sm" icon={<UserRound size={15} />} onClick={() => setOnboardingOpen(true)}>
            프로필 편집
          </Button>
        </section>

        {activeTab === 'profile' && (
          <div className="profile-grid" role="tabpanel">
            <section className="profile-card profile-card--form">
              <header><h2>개인 정보</h2><p>서비스에서 사용할 기본 정보를 관리합니다.</p></header>
              <div className="profile-fields">
                <label><span>이름</span><input value={profile.nickname} onChange={(e) => update('nickname', e.target.value)} /></label>
                <label><span>닉네임</span><input value={profile.nickname} onChange={(e) => update('nickname', e.target.value)} /></label>
                <label><span>학교</span><input value={profile.university} onChange={(e) => update('university', e.target.value)} /></label>
                <label><span>학과</span><input value={profile.major} onChange={(e) => update('major', e.target.value)} /></label>
                <label><span>학년</span><select value={profile.grade} onChange={(e) => update('grade', e.target.value)}><option>1학년</option><option>2학년</option><option>3학년</option><option>4학년</option><option>대학원</option><option>기타</option></select></label>
                <label className="profile-field--wide"><span>소개</span><textarea rows={3} value={profile.bio} maxLength={120} onChange={(e) => update('bio', e.target.value)} /><small>{profile.bio.length} / 120</small></label>
              </div>
            </section>

            <div className="profile-side-stack">
              <section className="profile-card">
                <header><h2>알림 설정</h2></header>
                {([
                  ['general', '알림 수신', '중요한 알림을 전체적으로 받아요.'],
                  ['crew', '크루 메시지 알림', '크루 채팅 및 멘션 알림을 받아요.'],
                  ['activity', '활동 리마인드', '목표 및 일정 관련 알림을 받아요.'],
                ] as const).map(([key, label, description]) => (
                  <label className="profile-setting-row" key={key}>
                    <span className="profile-setting-icon"><Bell size={15} /></span>
                    <span><strong>{label}</strong><small>{description}</small></span>
                    <input type="checkbox" checked={notifications[key]} onChange={(event) => setNotifications((current) => ({ ...current, [key]: event.target.checked }))} />
                  </label>
                ))}
              </section>
              <section className="profile-card">
                <header><h2>공개 설정</h2></header>
                <div className="profile-setting-row"><span className="profile-setting-icon"><ShieldCheck size={15} /></span><span><strong>프로필 공개 범위</strong><small>다른 사용자가 내 프로필을 볼 수 있는 범위</small></span><select><option>전체 공개</option><option>친구만</option></select></div>
                <div className="profile-setting-row"><span className="profile-setting-icon"><Eye size={15} /></span><span><strong>활동 기록 공개</strong><small>내 활동 기록을 볼 수 있는 범위</small></span><select><option>크루만</option><option>전체 공개</option></select></div>
                <div className="profile-setting-row"><span className="profile-setting-icon"><Users size={15} /></span><span><strong>검색 허용</strong><small>다른 사용자가 나를 검색할 수 있도록 허용</small></span><select><option>허용</option><option>비허용</option></select></div>
              </section>
            </div>
          </div>
        )}

        {activeTab === 'goals' && (
          <div className="profile-goals" role="tabpanel">
            <section className="profile-card profile-goal-hero">
              <span><Flag size={20} /></span><div><h2>나의 성장 목표</h2><p>Campus Quest가 추천과 Pathway를 구성할 때 사용하는 기준입니다.</p></div>
            </section>
            <section className="profile-card profile-card--form">
              <div className="profile-fields">
                <label className="profile-field--wide"><span>관심 직무 · 진로</span><input value={profile.careerInterest} onChange={(e) => update('careerInterest', e.target.value)} placeholder="예: Frontend Developer" /></label>
                <label className="profile-field--wide"><span>취미 · 관심사</span><input value={hobbies} onChange={(e) => setHobbies(e.target.value)} placeholder="쉼표로 구분해 입력하세요" /></label>
                <div className="profile-ratio profile-field--wide"><div><SlidersHorizontal size={17} /><span>Study / Play 비율</span><strong>{profile.studyRatio}:{100 - profile.studyRatio}</strong></div><input type="range" min="0" max="100" step="5" value={profile.studyRatio} onChange={(e) => update('studyRatio', Number(e.target.value))} /></div>
              </div>
            </section>
            <section className="profile-card profile-recommendation"><Sparkles size={20} /><div><strong>균형 잡힌 목표예요</strong><p>현재 설정은 전공 역량과 캠퍼스 경험을 함께 확장하는 데 적합합니다.</p></div></section>
          </div>
        )}

        {activeTab === 'display' && (
          <div className="profile-display" role="tabpanel">
            <section className="profile-card">
              <header><h2>테마</h2><p>Campus Quest 화면의 분위기를 선택하세요.</p></header>
              <div className="profile-theme-grid">
                {([
                  ['light', Sun, '라이트'],
                  ['system', Monitor, '시스템'],
                  ['dark', Moon, '다크'],
                ] as const).map(([value, Icon, label]) => (
                  <button type="button" key={value} className={theme === value ? 'is-active' : ''} onClick={() => setTheme(value)}><Icon size={24} /><strong>{label}</strong>{theme === value && <Check size={15} />}</button>
                ))}
              </div>
            </section>
            <section className="profile-card profile-reset-row"><div><RotateCcw size={18} /><span><strong>데모 데이터 초기화</strong><small>로컬 변경 내용을 초기 샘플 상태로 되돌립니다.</small></span></div><Button type="button" variant="danger" onClick={() => { if (window.confirm('데모 데이터를 초기화할까요?')) resetDemo(); }}>초기화</Button></section>
          </div>
        )}

        <footer className="profile-actions">
          <span className={saved ? 'is-visible' : ''}>저장되었습니다.</span>
          <Button type="button" variant="secondary" onClick={() => setProfile(state.profile)}>취소</Button>
          <Button type="submit" icon={<Save size={16} />}>저장하기</Button>
        </footer>
      </form>
    </div>
  );
}
