import { Archive, Home, Trophy } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import type { PageId } from '../../types';

const items: Array<{ id: PageId; label: string; icon: typeof Home }> = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'archive', label: '기록', icon: Archive },
  { id: 'achievements', label: '업적', icon: Trophy },
];

export function MobileNav() {
  const { currentPage, setCurrentPage } = useApp();

  return (
    <nav className="mobile-nav" aria-label="모바일 메뉴">
      {items.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          className={currentPage === id ? 'is-active' : ''}
          onClick={() => setCurrentPage(id)}
        >
          <Icon size={20} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
