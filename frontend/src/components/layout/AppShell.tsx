import { useState, type ReactNode } from 'react';
import { useApp } from '../../contexts/AppContext';
import '../../styles/layout-enhancements.css';
import '../../styles/design-alignment.css';
import { FloatingControls } from './FloatingControls';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

const SIDEBAR_STORAGE_KEY = 'cq-sidebar-expanded-v1';

export function AppShell({ children }: { children: ReactNode }) {
  const { currentPage } = useApp();
  const [isSidebarExpanded, setSidebarExpanded] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });

  const updateSidebar = (expanded: boolean) => {
    setSidebarExpanded(expanded);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(expanded));
    } catch {
      // The layout still works when storage is unavailable (for example private mode).
    }
  };

  const usesImmersiveHeader = [
    'home',
    'archive',
    'crew',
    'achievements',
    'ranking',
    'guide',
    'settings',
  ].includes(currentPage);

  return (
    <div
      className={`app-frame ${isSidebarExpanded ? '' : 'is-sidebar-collapsed'} ${currentPage === 'home' ? 'is-home' : ''}`}
    >
      <Sidebar
        collapsed={!isSidebarExpanded}
        onToggle={() => updateSidebar(!isSidebarExpanded)}
      />
      <div className={`app-main ${usesImmersiveHeader ? 'app-main--immersive' : ''}`}>
        {!usesImmersiveHeader && <Header />}
        <main className="page-content">{children}</main>
      </div>
      <FloatingControls />
      <MobileNav />
    </div>
  );
}
