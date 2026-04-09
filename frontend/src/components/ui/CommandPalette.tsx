import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Briefcase, History, Settings,
  Monitor, BookOpen, Network, Search, FileText, Plus,
  Database, ShieldCheck, Droplets
} from 'lucide-react';

interface Command {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  action: () => void;
  keywords?: string[];
  section: string;
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const commands: Command[] = useMemo(() => [
    { id: 'dash', label: 'Go to Dashboard', icon: <LayoutDashboard size={16} />, action: () => navigate('/'), keywords: ['home', 'overview', 'stats'], section: 'Navigation' },
    { id: 'jobs', label: 'Go to Jobs', icon: <Briefcase size={16} />, action: () => navigate('/jobs'), keywords: ['pipeline', 'schedule'], section: 'Navigation' },
    { id: 'new-job', label: 'Create New Job', icon: <Plus size={16} />, action: () => navigate('/jobs/new'), keywords: ['add', 'create', 'schedule'], section: 'Actions' },
    { id: 'exec', label: 'Go to Executions', icon: <History size={16} />, action: () => navigate('/executions'), keywords: ['runs', 'history', 'log'], section: 'Navigation' },
    { id: 'lineage', label: 'Go to Lineage', icon: <Network size={16} />, action: () => navigate('/lineage'), keywords: ['dag', 'graph', 'dependency'], section: 'Navigation' },
    { id: 'catalog', label: 'Go to Data Catalog', icon: <Database size={16} />, action: () => navigate('/catalog'), keywords: ['models', 'explorer', 'columns', 'schema'], section: 'Navigation' },
    { id: 'quality', label: 'Go to Data Quality', icon: <ShieldCheck size={16} />, action: () => navigate('/quality'), keywords: ['tests', 'coverage', 'assertions'], section: 'Navigation' },
    { id: 'freshness', label: 'Go to Source Freshness', icon: <Droplets size={16} />, action: () => navigate('/freshness'), keywords: ['sources', 'stale', 'loaded'], section: 'Navigation' },
    { id: 'docs', label: 'Go to dbt Docs', icon: <BookOpen size={16} />, action: () => navigate('/docs'), keywords: ['documentation'], section: 'Navigation' },
    { id: 'guide', label: 'Go to User Guide', icon: <FileText size={16} />, action: () => navigate('/guide'), keywords: ['help', 'documentation', 'manual'], section: 'Navigation' },
    { id: 'settings', label: 'Go to Settings', icon: <Settings size={16} />, action: () => navigate('/settings'), keywords: ['git', 'config', 'profiles'], section: 'Navigation' },
    { id: 'system', label: 'Go to System Info', icon: <Monitor size={16} />, action: () => navigate('/system'), keywords: ['environment', 'health', 'status'], section: 'Navigation' },
  ], [navigate]);

  const filtered = useMemo(() => {
    if (!query) return commands;
    const q = query.toLowerCase();
    return commands.filter(c =>
      c.label.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q) ||
      c.keywords?.some(k => k.includes(q))
    );
  }, [query, commands]);

  const sections = useMemo(() => {
    const map = new Map<string, Command[]>();
    filtered.forEach(c => {
      if (!map.has(c.section)) map.set(c.section, []);
      map.get(c.section)!.push(c);
    });
    return map;
  }, [filtered]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(v => !v);
        setQuery('');
        setSelectedIndex(0);
      }
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const executeCommand = useCallback((cmd: Command) => {
    setOpen(false);
    cmd.action();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(i => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        executeCommand(filtered[selectedIndex]);
      }
    }
  };

  useEffect(() => { setSelectedIndex(0); }, [query]);

  if (!open) return null;

  let flatIndex = -1;

  return (
    <div className="cmd-overlay" onClick={() => setOpen(false)}>
      <div className="cmd-palette" onClick={e => e.stopPropagation()}>
        <div className="cmd-input-wrapper">
          <Search size={16} className="cmd-search-icon" />
          <input
            ref={inputRef}
            className="cmd-input"
            placeholder="Type a command or search..."
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <kbd className="cmd-kbd">ESC</kbd>
        </div>
        <div className="cmd-list" ref={listRef}>
          {filtered.length === 0 && (
            <div className="cmd-empty">No results for "{query}"</div>
          )}
          {Array.from(sections.entries()).map(([section, cmds]) => (
            <div key={section}>
              <div className="cmd-section-label">{section}</div>
              {cmds.map(cmd => {
                flatIndex++;
                const idx = flatIndex;
                return (
                  <button
                    key={cmd.id}
                    className={`cmd-item ${idx === selectedIndex ? 'selected' : ''}`}
                    onClick={() => executeCommand(cmd)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                  >
                    <span className="cmd-item-icon">{cmd.icon}</span>
                    <span className="cmd-item-label">{cmd.label}</span>
                    {cmd.description && <span className="cmd-item-desc">{cmd.description}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="cmd-footer">
          <span><kbd>↑↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Select</span>
          <span><kbd>Esc</kbd> Close</span>
        </div>
      </div>
    </div>
  );
}
