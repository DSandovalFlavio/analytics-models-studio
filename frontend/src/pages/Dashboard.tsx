import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  fetchDashboardStats, fetchExecutions, fetchGitStatus, pullRepository,
  fetchCalendarHeatmap
} from '../api/client';
import { useAppStore } from '../store/appStore';
import { ExecutionTrendChart, SuccessRateGauge } from '../components/ui/Charts';
import { StatsSkeletonGrid, Spinner } from '../components/ui/Loading';
import { StatusBadge } from '../components/ui/StatusBadge';
import {
  GitBranch, BarChart2, Activity, Clock, Zap, CheckCircle2,
  XCircle, ArrowRight, RefreshCw, CalendarDays
} from 'lucide-react';

function formatDuration(seconds: number | null): string {
  if (!seconds) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}m ${secs}s`;
}

function formatTimeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = (now.getTime() - date.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function CalendarHeatmapCard() {
  const { data } = useQuery({
    queryKey: ['calendar-heatmap'],
    queryFn: () => fetchCalendarHeatmap(90),
    staleTime: 60000,
  });

  if (!data || data.days.length === 0) return null;

  const days = data.days;
  const maxTotal = Math.max(...days.map(d => d.total), 1);

  // Build a map for quick lookup
  const dayMap = new Map(days.map(d => [d.date, d]));

  // Generate 90 days grid
  const today = new Date();
  const cells: { date: string; total: number; success: number; errors: number }[] = [];
  for (let i = 89; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split('T')[0];
    cells.push(dayMap.get(key) || { date: key, total: 0, success: 0, errors: 0 });
  }

  const getColor = (cell: typeof cells[0]) => {
    if (cell.total === 0) return 'var(--bg-tertiary)';
    if (cell.errors > 0) return cell.errors >= cell.success ? '#ef444480' : '#f59e0b60';
    const intensity = Math.min(cell.total / maxTotal, 1);
    return `rgba(16, 185, 129, ${0.2 + intensity * 0.6})`;
  };

  return (
    <div className="card">
      <div className="card-header">
        <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <CalendarDays size={14} /> Execution Calendar (90d)
        </span>
      </div>
      <div style={{ padding: '24px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.ceil(cells.length / 7)}, 12px)`, gridTemplateRows: 'repeat(7, 12px)', gap: 3, gridAutoFlow: 'column' }}>
          {cells.map(cell => (
            <div
              key={cell.date}
              title={`${cell.date}: ${cell.total} runs (${cell.success} ok, ${cell.errors} errors)`}
              style={{
                width: 12, height: 12, borderRadius: 2,
                background: getColor(cell),
                cursor: 'default',
              }}
            />
          ))}
        </div>
        <div className="flex gap-md" style={{ marginTop: '24px', fontSize: 10, color: 'var(--text-tertiary)' }}>
          <span className="flex items-center gap-sm">
            <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--bg-tertiary)' }} /> {days.reduce((a, d) => a + d.total, 0)} total
          </span>
          <span className="flex items-center gap-sm">
            <span style={{ width: 8, height: 8, borderRadius: 2, background: 'rgba(16,185,129,0.5)' }} /> Success
          </span>
          <span className="flex items-center gap-sm">
            <span style={{ width: 8, height: 8, borderRadius: 2, background: '#ef444480' }} /> Errors
          </span>
        </div>
      </div>
    </div>
  );
}



export default function Dashboard() {
  const navigate = useNavigate();
  const { addToast } = useAppStore();

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: fetchDashboardStats,
    refetchInterval: 20000,
  });
  const { data: execData } = useQuery({
    queryKey: ['executions', { page: 1, page_size: 10 }],
    queryFn: () => fetchExecutions({ page: 1, page_size: 10 }),
    refetchInterval: 15000,
  });
  const { data: gitData } = useQuery({
    queryKey: ['git-status'],
    queryFn: fetchGitStatus,
    refetchInterval: 60000,
  });

  const executions = execData?.executions || [];
  const recentExecs = executions.slice(0, 5);



  const handlePull = async () => {
    try {
      const result = await pullRepository();
      addToast(result.success ? 'success' : 'error', result.message || 'Git pull completed');
    } catch {
      addToast('error', 'Git pull failed');
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Dashboard</h2>
          <p>Overview of your dbt pipeline health</p>
        </div>
        <div className="flex gap-sm">
          {stats?.running_now ? (
            <span className="badge badge-running" style={{ padding: '6px 14px', fontSize: 13 }}>
              <span className="badge-dot" /> {stats.running_now} running
            </span>
          ) : null}
          <button className="btn btn-secondary btn-sm" onClick={handlePull}>
            <RefreshCw size={14} /> Sync Repo
          </button>
        </div>
      </div>

      <div className="page-body">
        {/* Stats Cards */}
        {statsLoading ? (
          <StatsSkeletonGrid />
        ) : (
          <div className="stats-grid">
            <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/jobs')}>
              <div className="stat-icon primary"><Clock size={18} /></div>
              <div className="stat-content">
                <h3>{stats?.active_jobs || 0}<span className="text-xs text-muted"> / {stats?.total_jobs || 0}</span></h3>
                <p>Active Jobs</p>
              </div>
            </div>
            <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/executions')}>
              <div className="stat-icon info"><Zap size={18} /></div>
              <div className="stat-content">
                <h3>{stats?.executions_24h || 0}</h3>
                <p>Executions (24h)</p>
              </div>
            </div>
            <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/executions?status=success')}>
              <div className="stat-icon success"><CheckCircle2 size={18} /></div>
              <div className="stat-content">
                <h3>{stats?.success_rate_24h ?? 100}%</h3>
                <p>Success Rate (24h)</p>
              </div>
            </div>
            <div className="stat-card" style={{ cursor: 'pointer' }} onClick={() => navigate('/executions?status=error')}>
              <div className="stat-icon error"><XCircle size={18} /></div>
              <div className="stat-content">
                <h3>{stats?.errors_24h || 0}</h3>
                <p>Errors (24h)</p>
              </div>
            </div>
          </div>
        )}

        {/* Git Status Bar */}
        {gitData && gitData.is_git_repo && (
          <div className="card mb-md" style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '14px 20px' }}>
            <span style={{ fontSize: '18px', color: 'var(--text-secondary)' }}><GitBranch size={18} /></span>
            <div style={{ flex: 1 }}>
              <div className="flex items-center gap-sm">
                <span className="font-semibold text-sm">{gitData.current_branch}</span>
                {gitData.last_commit && (
                  <span className="text-xs text-dimmed text-mono">{gitData.last_commit.short_sha}</span>
                )}
              </div>
              {gitData.last_commit && (
                <span className="text-xs text-muted truncate" style={{ maxWidth: 400, display: 'inline-block' }}>
                  {gitData.last_commit.message}
                </span>
              )}
            </div>
            {gitData.behind > 0 && (
              <span className="badge badge-warning">{gitData.behind} behind</span>
            )}
            {gitData.is_clean && <span className="badge badge-success">clean</span>}
          </div>
        )}

        {/* Charts Row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px', marginBottom: '24px' }}>
          {/* Trend Chart */}
          <div className="card" style={{ height: '100%' }}>
            <div className="card-header">
              <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><BarChart2 size={16} /> Execution Trend (14d)</span>
              <span className="text-xs text-muted">avg {formatDuration(stats?.avg_duration_7d || 0)}</span>
            </div>
            {stats?.trend.daily ? (
              <ExecutionTrendChart data={stats.trend.daily} height={220} />
            ) : (
              <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Spinner size={24} />
              </div>
            )}
          </div>

          {/* Success Rate Gauge + Quick Stats (Flex-Row style) */}
          <div className="card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div className="card-header"><span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Activity size={16} /> 7-Day Health</span></div>
            <div style={{ display: 'flex', flex: 1, padding: '16px', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
                <div style={{ padding: '16px', background: 'var(--success-soft)', color: 'var(--success)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <CheckCircle2 size={24} />
                  <div>
                    <div className="font-bold" style={{ fontSize: '20px', lineHeight: 1 }}>{stats?.trend.total_success || 0}</div>
                    <div className="text-xs" style={{ opacity: 0.8, marginTop: '4px' }}>successful runs</div>
                  </div>
                </div>
                <div style={{ padding: '16px', background: 'var(--error-soft)', color: 'var(--error)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <XCircle size={24} />
                  <div>
                    <div className="font-bold" style={{ fontSize: '20px', lineHeight: 1 }}>{stats?.trend.total_error || 0}</div>
                    <div className="text-xs" style={{ opacity: 0.8, marginTop: '4px' }}>failed runs</div>
                  </div>
                </div>
              </div>
              <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                <SuccessRateGauge rate={stats?.success_rate_7d ?? 100} size={150} />
              </div>
            </div>
          </div>

          {/* Calendar Heatmap */}
          <CalendarHeatmapCard />
        </div>

        {/* Bottom Row: Recent Executions */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">Recent Executions</span>
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/executions')}>View All <ArrowRight size={12} /></button>
          </div>
          {recentExecs.length === 0 ? (
            <div className="empty-state" style={{ padding: '40px 20px' }}>
              <div className="empty-state-icon" style={{ color: 'var(--text-tertiary)' }}><Activity size={32} /></div>
              <h3>No executions yet</h3>
              <p>Create a job and run it to see execution history here.</p>
              <button className="btn btn-primary" onClick={() => navigate('/jobs/new')}>Create First Job</button>
            </div>
          ) : (
            <div className="table-container" style={{ border: 'none' }}>
              <table>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Job</th>
                    <th>Duration</th>
                    <th>Models</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {recentExecs.map((exec) => (
                    <tr key={exec.id} className={`status-${exec.status}`} style={{ cursor: 'pointer' }} onClick={() => navigate(`/executions/${exec.id}`)}>
                      <td><StatusBadge status={exec.status} /></td>
                      <td className="font-semibold text-sm">{exec.job_name || '—'}</td>
                      <td className="text-mono text-sm">{formatDuration(exec.duration_secs)}</td>
                      <td className="text-sm">
                        {exec.models_total != null ? (
                          <>
                            <span style={{ color: 'var(--success)' }}>{exec.models_success || 0}</span>
                            {(exec.models_error || 0) > 0 && <> / <span style={{ color: 'var(--error)' }}>{exec.models_error}</span></>}
                            <span className="text-muted"> / {exec.models_total}</span>
                          </>
                        ) : '—'}
                      </td>
                      <td className="text-xs text-muted">{exec.started_at ? formatTimeAgo(exec.started_at) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
