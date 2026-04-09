import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { fetchExecutions, cancelExecution, fetchUpcomingExecutions } from '../api/client';
import { useAppStore } from '../store/appStore';
import { useState, useMemo } from 'react';
import { Activity, ChevronLeft, ChevronRight, Clock, Timer, Search, Zap, TrendingUp, BarChart3, CalendarDays, List, Maximize2, X } from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';

function formatDuration(s: number | null): string {
  if (!s) return '—';
  if (s < 60) return `${Math.round(s)}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${Math.round(s % 60)}s`;
}


function formatDate(d: string | null): string {
  if (!d) return '—';
  return new Date(d).toLocaleString(undefined, {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function formatTimeAgo(d: string | null): string {
  if (!d) return '';
  const diffMs = Date.now() - new Date(d).getTime();
  if (diffMs < 0) return 'just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}


export function NextScheduledRuns() {
  const navigate = useNavigate();
  const [view, setView] = useState<'list' | 'week' | 'month'>('week');
  const { data } = useQuery({ queryKey: ['upcoming-runs'], queryFn: fetchUpcomingExecutions });

  const runs = data?.runs || [];

  const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const groupedByDay = daysOfWeek.map(() => [] as typeof runs);
  
  // Distribute over week
  runs.forEach(run => {
    const d = new Date(run.run_at);
    groupedByDay[d.getDay()].push(run);
  });

  // Calculate month view (simple 5 week grid for current month)
  const today = new Date();
  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
  const offset = firstDay.getDay();
  const monthDays = Array.from({ length: 35 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), i - offset + 1);
    const dayRuns = runs.filter(run => new Date(run.run_at).toDateString() === d.toDateString());
    return { date: d, runs: dayRuns };
  });

  return (
    <>
      <div className="card mb-md">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={16} /> Next Scheduled Runs
          </span>
          <div className="flex gap-xs">
            <button className={`btn btn-sm ${view === 'list' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('list')}><List size={14} /></button>
            <button className={`btn btn-sm ${view === 'week' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setView('week')}><CalendarDays size={14} /></button>
            <button className="btn btn-sm btn-ghost" onClick={() => setView('month')}><Maximize2 size={14} /></button>
          </div>
        </div>
      <div style={{ padding: '16px' }}>
        {runs.length === 0 ? (
          <div className="text-muted text-sm" style={{ padding: '20px', textAlign: 'center' }}>No upcoming scheduled runs found.</div>
        ) : view === 'week' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px' }}>
            {daysOfWeek.map((dayName, idx) => (
              <div key={dayName} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'center', textTransform: 'uppercase' }}>{dayName}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minHeight: '60px', background: 'var(--bg-primary)', padding: '6px', borderRadius: 'var(--radius-md)' }}>
                  {groupedByDay[idx].map((run, i) => (
                    <div key={i} title={new Date(run.run_at).toLocaleString()} onClick={() => navigate(`/jobs/${run.job_id}`)} style={{ fontSize: '10px', padding: '4px', background: 'var(--bg-elevated)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', borderLeft: '2px solid var(--accent-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {run.job_name}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '180px', overflowY: 'auto' }}>
            {runs.slice(0, 10).map((run, i) => {
              const d = new Date(run.run_at);
              const isToday = d.toDateString() === new Date().toDateString();
              return (
                <div key={i} className="flex justify-between items-center" style={{ padding: '8px', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)' }}>
                  <span className="font-semibold text-sm" onClick={() => navigate(`/jobs/${run.job_id}`)} style={{ cursor: 'pointer' }}>{run.job_name}</span>
                  <span className="text-xs text-muted">
                    {isToday ? `Today at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>

    {view === 'month' && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px', backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '100%', maxWidth: '1000px', height: '100%', maxHeight: '800px', display: 'flex', flexDirection: 'column' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="card-title">Monthly Run Schedule</span>
              <button className="btn btn-ghost btn-sm btn-icon" onClick={() => setView('week')}><X size={18} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 1, background: 'var(--border)', flex: 1 }}>
              {daysOfWeek.map(d => (
                <div key={d} style={{ background: 'var(--bg-card)', padding: '12px', fontWeight: 600, textAlign: 'center', color: 'var(--text-muted)' }}>{d}</div>
              ))}
              {monthDays.map((md, i) => (
                <div key={i} style={{ background: 'var(--bg-primary)', padding: '8px', display: 'flex', flexDirection: 'column', gap: '4px', minHeight: '100px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 500, color: md.date.getMonth() === today.getMonth() ? 'var(--text-primary)' : 'var(--text-tertiary)', textAlign: 'right' }}>
                    {md.date.getDate()}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto', flex: 1, paddingRight: '4px' }}>
                    {md.runs.slice(0, 4).map((r, ri) => (
                      <div key={ri} title={new Date(r.run_at).toLocaleTimeString()} onClick={() => navigate(`/jobs/${r.job_id}`)} style={{ fontSize: '10px', background: 'var(--bg-elevated)', borderLeft: '2px solid var(--accent-primary)', padding: '4px', borderRadius: '2px', cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {new Date(r.run_at).getHours()}:{new Date(r.run_at).getMinutes().toString().padStart(2, '0')} {r.job_name}
                      </div>
                    ))}
                    {md.runs.length > 4 && (
                      <div style={{ fontSize: '10px', textAlign: 'center', color: 'var(--accent-primary)', cursor: 'pointer' }} onClick={() => setView('week')}>
                        +{md.runs.length - 4} more
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export default function Executions() {
  const navigate = useNavigate();
  const { addToast } = useAppStore();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: executionsData, refetch: refetchExecutions } = useQuery({
    queryKey: ['executions', { page, status: statusFilter || undefined }],
    queryFn: () => fetchExecutions({ page, page_size: 20, status: statusFilter || undefined }),
    refetchInterval: 10000,
  });



  const executions = executionsData?.executions || [];
  const total = executionsData?.total || 0;
  const totalPages = Math.ceil(total / 20);

  // Compute stats
  const stats = useMemo(() => {
    const allExecs = executions;
    const successCount = allExecs.filter(e => e.status === 'success').length;
    const runningCount = allExecs.filter(e => e.status === 'running').length;
    const avgDuration = allExecs.length > 0
      ? allExecs.reduce((sum, e) => sum + (e.duration_secs || 0), 0) / allExecs.length
      : 0;
    const successRate = allExecs.length > 0
      ? Math.round((successCount / allExecs.length) * 100)
      : 0;
    return { total, successRate, avgDuration, runningCount };
  }, [executions, total]);

  // Filter executions by search
  const filteredExecutions = useMemo(() => {
    if (!searchQuery.trim()) return executions;
    const q = searchQuery.toLowerCase();
    return executions.filter(e =>
      (e.job_name || '').toLowerCase().includes(q) ||
      (e.status || '').toLowerCase().includes(q)
    );
  }, [executions, searchQuery]);

  const handleCancel = async (id: string) => {
    try {
      await cancelExecution(id);
      addToast('success', 'Execution cancelled');
      refetchExecutions();
    } catch { addToast('error', 'Failed to cancel'); }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Executions</h2>
          <p>History of all dbt pipeline runs</p>
        </div>
        <div className="flex gap-sm">
          <select className="form-input" style={{ width: 'auto' }} value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            <option value="success">Success</option>
            <option value="error">Error</option>
            <option value="running">Running</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>
      <div className="page-body">

        {/* Stat Cards */}
        <div className="exec-stats-grid">
          <div className="exec-stat-card">
            <div className="exec-stat-icon" style={{ background: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}>
              <BarChart3 size={20} />
            </div>
            <div>
              <div className="exec-stat-value">{stats.total}</div>
              <div className="exec-stat-label">Total Runs</div>
            </div>
          </div>
          <div className="exec-stat-card">
            <div className="exec-stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
              <TrendingUp size={20} />
            </div>
            <div>
              <div className="exec-stat-value">{stats.successRate}%</div>
              <div className="exec-stat-label">Success Rate</div>
            </div>
          </div>
          <div className="exec-stat-card">
            <div className="exec-stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
              <Timer size={20} />
            </div>
            <div>
              <div className="exec-stat-value">{formatDuration(stats.avgDuration)}</div>
              <div className="exec-stat-label">Avg Duration</div>
            </div>
          </div>
          <div className="exec-stat-card">
            <div className="exec-stat-icon" style={{ background: stats.runningCount > 0 ? 'var(--warning-soft)' : 'rgba(100,116,139,0.1)', color: stats.runningCount > 0 ? 'var(--warning)' : 'var(--text-tertiary)' }}>
              <Zap size={20} />
            </div>
            <div>
              <div className="exec-stat-value">{stats.runningCount}</div>
              <div className="exec-stat-label">Running Now</div>
            </div>
          </div>
        </div>

        {/* Next Scheduled Runs Dashboard */}
        <NextScheduledRuns />

        {/* Search Bar */}
        <div className="exec-search-bar">
          <div className="exec-search-wrapper">
            <Search size={14} />
            <input
              type="text"
              className="exec-search-input"
              placeholder="Search by job name..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Execution History Table */}
        {filteredExecutions.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Activity size={32} /></div>
            <h3>No executions found</h3>
            <p>{statusFilter || searchQuery ? 'Try a different filter.' : 'Run a job to see execution history.'}</p>
          </div>
        ) : (
          <>
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Job</th>
                    <th>Type</th>
                    <th>Started</th>
                    <th>Duration</th>
                    <th>Models</th>
                    <th>Commit</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExecutions.map((exec) => (
                    <tr
                      key={exec.id}
                      className={`status-${exec.status}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate(`/executions/${exec.id}`)}
                    >
                      <td><StatusBadge status={exec.status} /></td>
                      <td className="font-semibold text-sm">{exec.job_name || '—'}</td>
                      <td>
                        <span className={`badge ${exec.trigger_type === 'scheduled' ? 'badge-info' : 'badge-pending'}`}>
                          {exec.trigger_type}
                        </span>
                      </td>
                      <td>
                        <div className="exec-table-date">
                          <span className="exec-table-date-primary">{formatDate(exec.started_at)}</span>
                          <span className="exec-table-date-relative">{formatTimeAgo(exec.started_at)}</span>
                        </div>
                      </td>
                      <td className="text-mono text-sm">{formatDuration(exec.duration_secs)}</td>
                      <td className="text-sm">
                        {exec.models_total != null ? (
                          <span>
                            <span style={{ color: 'var(--success)' }}>{exec.models_success || 0}</span>
                            {(exec.models_error || 0) > 0 && <> / <span style={{ color: 'var(--error)' }}>{exec.models_error}</span></>}
                            <span className="text-muted"> / {exec.models_total}</span>
                          </span>
                        ) : '—'}
                      </td>
                      <td className="text-mono text-xs text-muted">{exec.git_commit_sha?.slice(0, 7) || '—'}</td>
                      <td onClick={e => e.stopPropagation()}>
                        {(exec.status === 'running' || exec.status === 'pending') && (
                          <button className="btn btn-danger btn-sm" onClick={() => handleCancel(exec.id)}>Cancel</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="exec-pagination">
                <span className="exec-pagination-info">Showing {filteredExecutions.length} of {total} executions</span>
                <div className="exec-pagination-controls">
                  <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft size={16} /> Prev</button>
                  <span className="exec-pagination-page">Page {page} / {totalPages}</span>
                  <button className="btn btn-secondary btn-sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next <ChevronRight size={16} /></button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
