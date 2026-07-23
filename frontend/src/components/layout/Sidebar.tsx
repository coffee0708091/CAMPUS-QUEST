import {
  Archive,
  Home,
  Trophy,
  ChevronLeft,
  LogOut,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { useAuth } from '../../contexts/AuthContext';
import type { PageId } from '../../types';

const navItems: Array<{
  id: PageId;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'archive', label: '아카이브', icon: Archive },
  { id: 'achievements', label: '업적', icon: Trophy },
];

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { state, currentPage, setCurrentPage, achievements } = useApp();
  const { user, signOut } = useAuth();
  const unlocked = achievements.filter((badge) => badge.unlocked).length;
  const userLabel = user?.email?.split('@')[0] || 'Campus Quester';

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
          {userLabel.slice(0, 1).toUpperCase()}
        </div>
        <div>
          <strong>{userLabel}</strong>
          <span>내 경험은 비공개로 저장됩니다.</span>
          <small>{user?.email}</small>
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

      <button className="profile-link" onClick={() => void signOut()}>
        <div className="avatar avatar--profile"><LogOut size={16} /></div>
        <span><strong>로그아웃</strong><small>{user?.email}</small></span>
      </button>
    </aside>
  );
}
