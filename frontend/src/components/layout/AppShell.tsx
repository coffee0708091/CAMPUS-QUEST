import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../../contexts/AppContext';
import '../../styles/layout-enhancements.css';
import '../../styles/design-alignment.css';
import { FloatingControls } from './FloatingControls';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

const SIDEBAR_STORAGE_KEY = 'cq-sidebar-expanded-v1';
const DISPLAY_PREFERENCES_KEY = 'cq-display-preferences-v1';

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

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [currentPage]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DISPLAY_PREFERENCES_KEY);
      const preferences = saved ? JSON.parse(saved) as Record<string, string> : {};
      document.documentElement.dataset.cqTheme = preferences.theme === 'dark' ? 'dark' : 'light';
      document.documentElement.dataset.cqDensity = preferences.density === 'compact' ? 'compact' : 'comfortable';
      document.documentElement.dataset.cqMotion = preferences.motion === 'reduced' ? 'reduced' : 'full';
      document.documentElement.dataset.cqContrast = preferences.contrast === 'high' ? 'high' : 'default';
    } catch {
      document.documentElement.dataset.cqTheme = 'light';
    }
  }, []);

  const usesImmersiveHeader = ['home', 'archive', 'crew', 'achievements', 'ranking', 'guide', 'settings'].includes(currentPage);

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
