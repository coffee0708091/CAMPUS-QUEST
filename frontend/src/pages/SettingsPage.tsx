import { LogOut, RotateCcw, Save, SlidersHorizontal, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/common/Button';
import { useApp } from '../contexts/AppContext';
import { logoutLocalAccount } from '../services/localAuth';
import type { UserProfile } from '../types';

export function SettingsPage() {
  const { state, updateProfile, resetDemo, setOnboardingOpen, setCurrentPage } = useApp();
  const [profile, setProfile] = useState<UserProfile>(state.profile);
  const [hobbies, setHobbies] = useState(state.profile.hobbies.join(', '));
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setProfile(state.profile);
    setHobbies(state.profile.hobbies.join(', '));
  }, [state.profile]);

  const update = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => {
    setProfile((previous) => ({ ...previous, [key]: value }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    updateProfile({ ...profile, hobbies: hobbies.split(',').map((item) => item.trim()).filter(Boolean) });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const logout = () => {
    logoutLocalAccount();
    setCurrentPage('login');
  };

  return (
    <div className="settings-layout settings-layout--home-aligned">
      <section className="settings-profile-card">
        <div className="avatar avatar--xl">{profile.nickname.slice(0, 1)}</div>
        <h2>{profile.nickname}</h2>
        <p>{profile.bio || '한 줄 소개를 작성해보세요.'}</p>
        <div>
          <span>{profile.university}</span>
          <strong>{profile.major || '전공 미설정'}</strong>
        </div>
        <Button variant='ghost' icon={<LogOut size={17} />} onClick={logout}>로그아웃</Button>
        <Button variant="secondary" onClick={() => setOnboardingOpen(true)}>시작 설정 다시 보기</Button>
      </section>

      <section className="settings-form-card">
        <header>
          <UserRound size={20} />
          <div><h2>기본 프로필</h2><p>추천, 업적, 크루 프로필에 사용됩니다.</p></div>
        </header>
        <form className="form-grid" onSubmit={submit}>
          <label className="field"><span>닉네임</span><input value={profile.nickname} onChange={(e) => update('nickname', e.target.value)} /></label>
          <label className="field"><span>학년</span><select value={profile.grade} onChange={(e) => update('grade', e.target.value)}><option>1학년</option><option>2학년</option><option>3학년</option><option>4학년</option><option>대학원</option><option>기타</option></select></label>
          <label className="field"><span>학번</span><input value={profile.studentId} onChange={(e) => update('studentId', e.target.value)} /></label>
          <label className="field"><span>학교</span><input value={profile.university} onChange={(e) => update('university', e.target.value)} /></label>
          <label className="field field--wide"><span>전공</span><input value={profile.major} onChange={(e) => update('major', e.target.value)} /></label>
          <label className="field field--wide"><span>관심 직무 · 진로</span><input value={profile.careerInterest} onChange={(e) => update('careerInterest', e.target.value)} /></label>
          <label className="field field--wide"><span>취미 · 관심사</span><input value={hobbies} onChange={(e) => setHobbies(e.target.value)} /></label>
          <label className="field field--wide"><span>한 줄 소개</span><textarea rows={4} value={profile.bio} onChange={(e) => update('bio', e.target.value)} /></label>

          <div className="ratio-setting field--wide">
            <div><SlidersHorizontal size={18} /><span>Study / Play 비율</span><strong>{profile.studyRatio}:{100 - profile.studyRatio}</strong></div>
            <input type="range" min="0" max="100" step="5" value={profile.studyRatio} onChange={(e) => update('studyRatio', Number(e.target.value))} />
          </div>

          <div className="settings-actions field--wide">
            <span className={saved ? 'save-message is-visible' : 'save-message'}>저장되었습니다.</span>
            <Button type="submit" icon={<Save size={17} />}>변경사항 저장</Button>
          </div>
        </form>
      </section>

      <section className="settings-danger-card">
        <div><RotateCcw size={20} /><div><h3>데모 데이터 초기화</h3><p>모든 로컬 변경 내용을 지우고 처음 제공된 샘플 상태로 되돌립니다.</p></div></div>
        <Button variant="danger" onClick={() => { if (window.confirm('데모 데이터를 초기화할까요?')) resetDemo(); }}>초기화</Button>
      </section>
    </div>
  );
}
