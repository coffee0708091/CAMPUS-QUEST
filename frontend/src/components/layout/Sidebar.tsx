import {
  Archive,
  BookOpenCheck,
  ChevronRight,
  Home,
  Settings,
  Trophy,
  Users,
  ChevronLeft,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import type { PageId } from '../../types';
import { ProgressBar } from '../common/ProgressBar';

const navItems: Array<{
  id: PageId;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'archive', label: '아카이브', icon: Archive },
  { id: 'crew', label: 'CREW', icon: Users },
  { id: 'achievements', label: '업적', icon: Trophy },
  { id: 'guide', label: 'PATHWAYS', icon: BookOpenCheck },
  { id: 'settings', label: '설정', icon: Settings },
];

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { state, currentPage, setCurrentPage, achievements } = useApp();
  const joinedCrew = state.crews.find((crew) => crew.joined);
  const unlocked = achievements.filter((badge) => badge.unlocked).length;

  return (
    <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''}`}>
      <button className="sidebar-toggle" onClick={onToggle} aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'}>
        <ChevronLeft size={20} />
      </button>
      <button
        className="brand"
        onClick={() => setCurrentPage('home')}
        aria-label="홈으로 이동"
      >
        <span className="brand-mark">C<span>•</span>Q</span>
        <span className="brand-name">Campus<br />Quest</span>
      </button>

      <section className="profile-compact sidebar-expanded-only">
        <div className="avatar avatar--lg" aria-hidden="true">
          {state.profile.nickname.slice(0, 1)}
        </div>
        <div>
          <strong>{state.profile.nickname}</strong>
          <span>{state.profile.university || '대학교 미설정'}</span>
          <small>{state.profile.major || '전공 미설정'}</small>
        </div>
      </section>

      <nav className="sidebar-nav" aria-label="주요 메뉴">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`sidebar-nav__item ${currentPage === id ? 'is-active' : ''}`}
            onClick={() => setCurrentPage(id)}
          >
            <Icon size={18} strokeWidth={1.9} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {joinedCrew && (
        <section className="sidebar-card sidebar-card--crew">
          <div className="sidebar-card__heading">
            <span>내 CREW</span>
            <span className="count-badge">{state.crews.filter((c) => c.joined).length}</span>
          </div>
          <div className="crew-mini">
            <div className="avatar avatar--stack">CQ</div>
            <div>
              <strong>{joinedCrew.name}</strong>
              <span>랭킹 {joinedCrew.rank}위</span>
            </div>
          </div>
          <ProgressBar
            value={joinedCrew.memberCount}
            max={joinedCrew.capacity}
            compact
            tone="orange"
          />
          <div className="sidebar-card__footer">
            <span>이번 주 활동</span>
            <strong>
              {joinedCrew.memberCount}/{joinedCrew.capacity}
            </strong>
          </div>
        </section>
      )}

      <section className="sidebar-card">
        <div className="sidebar-card__heading">
          <span>나의 배지</span>
          <button onClick={() => setCurrentPage('achievements')}>전체보기</button>
        </div>
        <div className="badge-summary">
          <div>
            <span className="badge-summary__icon badge-summary__icon--orange">✦</span>
            <strong>{state.experiences.filter((item) => item.category === 'play').length}</strong>
            <small>플레이</small>
          </div>
          <div>
            <span className="badge-summary__icon badge-summary__icon--blue">B</span>
            <strong>{state.experiences.filter((item) => item.category === 'study').length}</strong>
            <small>스터디</small>
          </div>
          <div>
            <span className="badge-summary__icon badge-summary__icon--gold">★</span>
            <strong>{unlocked}</strong>
            <small>업적</small>
          </div>
        </div>
      </section>

      <button className="profile-link" onClick={() => setCurrentPage('settings')}>
        <div className="avatar avatar--profile">{state.profile.nickname.slice(0, 1)}</div>
        <span><strong>{state.profile.nickname}</strong><small>{state.profile.major} · {state.profile.grade}</small></span>
        <ChevronRight className="sidebar-expanded-only" size={17} />
      </button>
    </aside>
  );
}
