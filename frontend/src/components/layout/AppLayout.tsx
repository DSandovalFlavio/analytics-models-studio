import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAppStore } from '../../store/appStore';
import {
  LayoutDashboard, Briefcase, History, Settings,
  Monitor, BookOpen, Network, Zap, CheckCircle2, XCircle,
  AlertTriangle, Info, PanelLeftClose, PanelLeftOpen, FileText, ChevronRight,
  Database, ShieldCheck, Droplets
} from 'lucide-react';
import CommandPalette from '../ui/CommandPalette';
import ErrorBoundary from '../ui/ErrorBoundary';

const NAV_ITEMS = [
  { section: 'Overview', items: [
    { to: '/', end: true, icon: <LayoutDashboard size={18} />, label: 'Dashboard' },
  ]},
  { section: 'Management', items: [
    { to: '/jobs', icon: <Briefcase size={18} />, label: 'Jobs' },
    { to: '/executions', icon: <History size={18} />, label: 'Executions' },
    { to: '/lineage', icon: <Network size={18} />, label: 'Lineage' },
    { to: '/docs', icon: <BookOpen size={18} />, label: 'dbt Docs' },
  ]},
  { section: 'Governance', items: [
    { to: '/catalog', icon: <Database size={18} />, label: 'Data Catalog' },
    { to: '/quality', icon: <ShieldCheck size={18} />, label: 'Data Quality' },
    { to: '/freshness', icon: <Droplets size={18} />, label: 'Freshness' },
  ]},
  { section: 'Configuration', items: [
    { to: '/settings', icon: <Settings size={18} />, label: 'Settings' },
    { to: '/system', icon: <Monitor size={18} />, label: 'System Info' },
    { to: '/guide', icon: <FileText size={18} />, label: 'User Guide' },
  ]},
];

const BREADCRUMB_MAP: Record<string, string> = {
  '/jobs': 'Jobs',
  '/jobs/new': 'New Job',
  '/executions': 'Executions',
  '/lineage': 'Lineage',
  '/docs': 'dbt Docs',
  '/settings': 'Settings',
  '/system': 'System Info',
  '/guide': 'User Guide',
  '/catalog': 'Data Catalog',
  '/quality': 'Data Quality',
  '/freshness': 'Source Freshness',
};

function Breadcrumbs() {
  const location = useLocation();
  const parts = location.pathname.split('/').filter(Boolean);
  if (parts.length <= 1) return null;

  const crumbs: { label: string; path: string }[] = [];
  let path = '';
  for (const p of parts) {
    path += `/${p}`;
    const label = BREADCRUMB_MAP[path] || p;
    crumbs.push({ label, path });
  }

  return (
    <div className="breadcrumbs">
      {crumbs.map((c, i) => (
        <span key={c.path} className="breadcrumb-item">
          {i > 0 && <ChevronRight size={12} className="breadcrumb-sep" />}
          <span className={i === crumbs.length - 1 ? 'breadcrumb-current' : 'breadcrumb-link'}>
            {c.label}
          </span>
        </span>
      ))}
    </div>
  );
}

export default function AppLayout() {
  const { toasts, removeToast, sidebarCollapsed, toggleSidebar } = useAppStore();

  // Keyboard shortcut for sidebar
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (e.key === '[' && !e.ctrlKey && !e.metaKey && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        toggleSidebar();
      }
    }, { once: false });
  }

  return (
    <div className="app-layout">
      <CommandPalette />

      {/* Sidebar */}
      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">
            <Zap size={20} color="white" fill="white" />
          </div>
          {!sidebarCollapsed && (
            <div>
              <h1>AMS</h1>
              <span>Analytics Models Studio</span>
            </div>
          )}
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(group => (
            <div key={group.section}>
              {!sidebarCollapsed && <div className="nav-section-label">{group.section}</div>}
              {group.items.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  <span className="nav-item-icon">{item.icon}</span>
                  {!sidebarCollapsed && item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            className="sidebar-collapse-btn"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            {!sidebarCollapsed && <span>Collapse</span>}
          </button>
          {!sidebarCollapsed && <div className="sidebar-version">AMS v0.1.0</div>}
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        <Breadcrumbs />
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      {/* Toast Notifications */}
      <div className="toast-container">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.type}`} onClick={() => removeToast(toast.id)}>
            <span style={{ display: 'flex', alignItems: 'center' }}>
              {toast.type === 'success' ? <CheckCircle2 size={16} /> :
               toast.type === 'error' ? <XCircle size={16} /> :
               toast.type === 'warning' ? <AlertTriangle size={16} /> :
               <Info size={16} />}
            </span>
            <span className="toast-message">{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
