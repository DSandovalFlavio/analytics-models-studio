import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate } from 'react-router-dom';
import { fetchExecution, fetchExecutionLog, cancelExecution, triggerJob, getWsBaseUrl } from '../api/client';
import { useAppStore } from '../store/appStore';
import { useState, useEffect, useRef } from 'react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ChevronLeft, ClipboardList, Puzzle, ScrollText, XCircle, RotateCcw, GanttChart } from 'lucide-react';

function classifyLine(line: string): string {
  if (line.startsWith('[AMS]')) return 'ams';
  const lower = line.toLowerCase();
  if (lower.includes('error') || lower.includes('fail')) return 'error';
  if (lower.includes('warn')) return 'warning';
  if (lower.includes('ok ') || lower.includes('pass') || lower.includes('success')) return 'success';
  return '';
}

export default function ExecutionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useAppStore();
  const [tab, setTab] = useState<'summary' | 'models' | 'log' | 'gantt'>('summary');
  const [logContent, setLogContent] = useState('');
  const [wsLines, setWsLines] = useState<string[]>([]);
  const logRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  const { data: exec, refetch } = useQuery({
    queryKey: ['execution', id],
    queryFn: () => fetchExecution(id!),
    refetchInterval: (query) => query.state.data?.status === 'running' ? 3000 : false,
  });

  // WebSocket for live logs
  useEffect(() => {
    if (!exec || exec.status !== 'running') return;
    const ws = new WebSocket(`${getWsBaseUrl()}/ws/logs/${id}`);
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'log_line') {
        setWsLines(prev => [...prev, data.payload.line]);
      }
    };
    ws.onerror = () => {};
    return () => ws.close();
  }, [id, exec?.status]);

  // Load log file for completed executions
  useEffect(() => {
    if (exec && exec.status !== 'running' && exec.status !== 'pending' && tab === 'log') {
      fetchExecutionLog(id!).then(d => setLogContent(d.log)).catch(() => {});
    }
  }, [id, exec?.status, tab]);

  // Auto-scroll
  useEffect(() => {
    if (autoScroll && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [wsLines, logContent, autoScroll]);

  if (!exec) return <div className="page-body"><p>Loading...</p></div>;

  const isLive = exec.status === 'running';
  const modelResults = exec.model_results || [];
  const logLines = isLive ? wsLines : logContent.split('\n');

  return (
    <>
      <div className="page-header">
        <div className="flex items-center gap-md">
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/executions')}><ChevronLeft size={14} /> Back</button>
          <div>
            <div className="flex items-center gap-sm">
              <h2>{exec.job_name || 'Execution'}</h2>
              <StatusBadge status={exec.status} />
              {isLive && <span className="log-live-badge"><span className="dot" /> LIVE</span>}
            </div>
            <p className="text-xs text-muted text-mono">{exec.id}</p>
          </div>
        </div>
        <div className="flex gap-sm">
          {exec.status === 'error' && exec.job_id && (
            <button className="btn btn-primary btn-sm" onClick={async () => {
              try { await triggerJob(exec.job_id!); addToast('success', 'Job re-triggered'); } catch { addToast('error', 'Failed to retry'); }
            }}><RotateCcw size={14} /> Retry Job</button>
          )}
          {(exec.status === 'running' || exec.status === 'pending') && (
            <button className="btn btn-danger" onClick={async () => {
              try { await cancelExecution(id!); addToast('success', 'Cancelled'); refetch(); } catch { addToast('error', 'Failed'); }
            }}>Stop Execution</button>
          )}
        </div>
      </div>
      <div className="page-body">
        {/* Tabs */}
        <div className="flex gap-sm mb-md">
          <button className={`btn ${tab === 'summary' ? 'btn-primary' : 'btn-secondary'} btn-sm`} onClick={() => setTab('summary')}>
            <ClipboardList size={14} /> Summary
          </button>
          <button className={`btn ${tab === 'models' ? 'btn-primary' : 'btn-secondary'} btn-sm`} onClick={() => setTab('models')}>
            <Puzzle size={14} /> Models ({modelResults.length})
          </button>
          <button className={`btn ${tab === 'log' ? 'btn-primary' : 'btn-secondary'} btn-sm`} onClick={() => setTab('log')}>
            <ScrollText size={14} /> Log
          </button>
          {modelResults.length > 0 && (
            <button className={`btn ${tab === 'gantt' ? 'btn-primary' : 'btn-secondary'} btn-sm`} onClick={() => setTab('gantt')}>
              <GanttChart size={14} /> Gantt
            </button>
          )}
        </div>

        {/* Summary Tab */}
        {tab === 'summary' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="card">
              <div className="card-header"><span className="card-title">Execution Info</span></div>
              <div style={{ display: 'grid', gap: '12px' }}>
                {[
                  ['Status', exec.status],
                  ['Trigger', exec.trigger_type],
                  ['Command', exec.dbt_command_full],
                  ['Started', exec.started_at ? new Date(exec.started_at).toLocaleString() : '—'],
                  ['Finished', exec.finished_at ? new Date(exec.finished_at).toLocaleString() : '—'],
                  ['Duration', exec.duration_secs ? `${Math.round(exec.duration_secs)}s` : '—'],
                  ['dbt Version', exec.dbt_version || '—'],
                ].map(([label, value]) => (
                  <div key={label as string} className="flex justify-between">
                    <span className="text-sm text-muted">{label}</span>
                    <span className="text-sm text-mono">{value}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="card">
              <div className="card-header"><span className="card-title">Git & Models</span></div>
              <div style={{ display: 'grid', gap: '12px' }}>
                {[
                  ['Branch', exec.git_branch || '—'],
                  ['Commit', exec.git_commit_sha?.slice(0, 7) || '—'],
                  ['Author', exec.git_commit_author || '—'],
                  ['Message', exec.git_commit_msg || '—'],
                  ['Total Models', exec.models_total ?? '—'],
                  ['Success', exec.models_success ?? '—'],
                  ['Errors', exec.models_error ?? '—'],
                  ['Skipped', exec.models_skipped ?? '—'],
                ].map(([label, value]) => (
                  <div key={label as string} className="flex justify-between">
                    <span className="text-sm text-muted">{label}</span>
                    <span className="text-sm text-mono">{String(value)}</span>
                  </div>
                ))}
              </div>
              {exec.error_summary && (
                <div style={{ marginTop: '16px', padding: '12px', background: 'var(--error-soft)', borderRadius: 'var(--radius-md)', fontSize: '13px', color: 'var(--error)' }}>
                  <XCircle size={14} style={{ flexShrink: 0 }} /> {exec.error_summary}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Models Tab */}
        {tab === 'models' && (
          <div className="table-container">
            <table>
              <thead>
                <tr><th>Status</th><th>Model Name</th><th>Type</th><th>Duration</th><th>Rows</th><th>Error</th></tr>
              </thead>
              <tbody>
                {modelResults.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No model results available</td></tr>
                ) : (
                  modelResults.map(m => (
                    <tr key={m.id}>
                      <td>
                        <StatusBadge status={m.status === 'pass' ? 'success' : m.status === 'fail' || m.status === 'error' ? 'error' : m.status === 'skip' ? 'cancelled' : 'warning'} />
                      </td>
                      <td className="font-semibold text-sm">{m.model_name}</td>
                      <td className="text-xs">{m.resource_type}</td>
                      <td className="text-mono text-sm">{m.execution_time_secs ? `${m.execution_time_secs.toFixed(1)}s` : '—'}</td>
                      <td className="text-sm">{m.rows_affected ?? '—'}</td>
                      <td className="text-xs" style={{ color: 'var(--error)', maxWidth: '300px' }}>{m.error_message || ''}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Log Tab */}
        {tab === 'log' && (
          <>
            <div className="flex items-center justify-between mb-md">
              {isLive && <span className="log-live-badge"><span className="dot" /> LIVE</span>}
              <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input type="checkbox" checked={autoScroll} onChange={e => setAutoScroll(e.target.checked)} />
                Auto-scroll
              </label>
            </div>
            <div className="log-viewer" ref={logRef} style={{ maxHeight: 'calc(100vh - 280px)' }}>
              {logLines.map((line, i) => (
                <div key={i} className={`log-line ${classifyLine(line)}`}>{line}</div>
              ))}
              {logLines.length === 0 && <span style={{ color: 'var(--text-muted)' }}>No log output available.</span>}
            </div>
          </>
        )}

        {/* Gantt Tab */}
        {tab === 'gantt' && (
          <div className="card">
            <div className="card-header">
              <span className="card-title">Execution Timeline</span>
              <span className="text-xs text-muted">{modelResults.length} items</span>
            </div>
            <div style={{ padding: 16 }}>
              {(() => {
                const sorted = [...modelResults]
                  .filter(m => (m.execution_time_secs || 0) > 0)
                  .sort((a, b) => (b.execution_time_secs || 0) - (a.execution_time_secs || 0));
                const maxTime = sorted.length > 0 ? (sorted[0].execution_time_secs || 1) : 1;
                return sorted.map(m => {
                  const pct = Math.max(3, ((m.execution_time_secs || 0) / maxTime) * 100);
                  const color = m.status === 'pass' || m.status === 'success' ? 'var(--success)' :
                                m.status === 'error' || m.status === 'fail' ? 'var(--error)' :
                                m.status === 'warn' ? 'var(--warning)' : 'var(--text-muted)';
                  return (
                    <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span className="text-xs text-mono" style={{ width: 160, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flexShrink: 0 }}>
                        {m.model_name}
                      </span>
                      <div style={{ flex: 1, height: 18, background: 'var(--bg-tertiary)', borderRadius: 3, overflow: 'hidden' }}>
                        <div
                          title={`${m.model_name}: ${m.execution_time_secs?.toFixed(2)}s (${m.status})${m.rows_affected ? ` — ${m.rows_affected} rows` : ''}`}
                          style={{
                            width: `${pct}%`, height: '100%',
                            background: color, borderRadius: 3,
                            transition: 'width 0.3s ease',
                            opacity: 0.85,
                          }}
                        />
                      </div>
                      <span className="text-xs text-mono" style={{ width: 52, textAlign: 'right', flexShrink: 0, color }}>
                        {(m.execution_time_secs || 0).toFixed(1)}s
                      </span>
                    </div>
                  );
                });
              })()}
              {modelResults.filter(m => (m.execution_time_secs || 0) > 0).length === 0 && (
                <div className="text-sm text-muted" style={{ textAlign: 'center', padding: 20 }}>
                  No timing data available for this execution.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
