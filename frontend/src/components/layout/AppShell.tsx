import type { ReactNode } from 'react';
import { useState } from 'react';
import { useApp } from '../../contexts/AppContext';
import { FloatingControls } from './FloatingControls';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: ReactNode }) {
  const { currentPage } = useApp();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className={`app-frame ${sidebarCollapsed ? 'is-sidebar-collapsed' : ''} ${currentPage === 'home' ? 'is-home' : ''}`}>
      <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((value) => !value)} />
      <div className="app-main">
        {currentPage !== 'home' && <Header />}
        <main className="page-content">{children}</main>
      </div>
      <FloatingControls />
      <MobileNav />
    </div>
  );
}
