import {
  Archive,
  BookOpenCheck,
  ChevronRight,
  Home,
  Menu,
  Trophy,
  Users,
  ChevronLeft,
} from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import type { PageId } from '../../types';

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
];

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { state, currentPage, setCurrentPage } = useApp();

  return (
    <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''}`}>
      <button className="sidebar-toggle" onClick={onToggle} aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'}>
        {collapsed ? <Menu size={20} /> : <ChevronLeft size={20} />}
      </button>
      <button
        className="brand"
        onClick={() => setCurrentPage('home')}
        aria-label="홈으로 이동"
      >
        <span className="brand-mark">C<span>•</span>Q</span>
        <span className="brand-name">Campus<br />Quest</span>
      </button>

      <nav className="sidebar-nav" aria-label="주요 메뉴">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={`sidebar-nav__item ${currentPage === id || (id === 'achievements' && currentPage === 'ranking') ? 'is-active' : ''}`}
            onClick={() => setCurrentPage(id)}
            aria-current={currentPage === id || (id === 'achievements' && currentPage === 'ranking') ? 'page' : undefined}
          >
            <Icon size={18} strokeWidth={1.9} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <button className="profile-link" onClick={() => setCurrentPage('settings')} aria-label={`${state.profile.nickname} 프로필 설정 열기`}>
        <div className="avatar avatar--profile">{state.profile.nickname.slice(0, 1)}</div>
        <span><strong>{state.profile.nickname}</strong><small>{state.profile.major} · {state.profile.grade}</small></span>
        <ChevronRight className="sidebar-expanded-only" size={17} />
      </button>
    </aside>
  );
}
