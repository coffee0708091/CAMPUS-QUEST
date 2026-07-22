import { Archive, BookOpenCheck, Home, Trophy, Users } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import type { PageId } from '../../types';

const items: Array<{ id: PageId; label: string; icon: typeof Home }> = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'archive', label: '기록', icon: Archive },
  { id: 'crew', label: '크루', icon: Users },
  { id: 'achievements', label: '업적', icon: Trophy },
  { id: 'guide', label: '가이드', icon: BookOpenCheck },
];

export function MobileNav() {
  const { currentPage, setCurrentPage } = useApp();

  return (
    <nav className="mobile-nav" aria-label="모바일 메뉴">
      {items.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          className={currentPage === id || (id === 'achievements' && currentPage === 'ranking') ? 'is-active' : ''}
          onClick={() => setCurrentPage(id)}
        >
          <Icon size={20} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
