import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchFreshnessStatus, checkSourceFreshness } from '../api/client';
import { Spinner } from '../components/ui/Loading';
import {
  RefreshCw, CheckCircle2, XCircle, AlertTriangle, Clock,
  Database, Info
} from 'lucide-react';

function formatAge(seconds: number | null): string {
  if (!seconds) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)}h`;
  return `${(seconds / 86400).toFixed(1)}d`;
}

export default function Freshness() {
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['freshness-status'],
    queryFn: fetchFreshnessStatus,
  });

  const handleCheck = async () => {
    setChecking(true);
    try {
      await checkSourceFreshness();
      queryClient.invalidateQueries({ queryKey: ['freshness-status'] });
    } finally {
      setChecking(false);
    }
  };

  if (isLoading) {
    return (
      <div className="page-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
        <Spinner />
      </div>
    );
  }

  const isNotConfigured = data?.not_configured;

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Source Freshness</h2>
          <p>Monitor when your source tables were last updated</p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={handleCheck} disabled={checking}>
          {checking ? <><Spinner size={14} /> Checking...</> : <><RefreshCw size={14} /> Run Freshness Check</>}
        </button>
      </div>

      <div className="page-body">
        {/* Not Configured State */}
        {isNotConfigured && (
          <div className="card" style={{ padding: 40, textAlign: 'center', maxWidth: 640, margin: '0 auto' }}>
            <Info size={48} style={{ color: 'var(--accent-primary)', opacity: 0.4, marginBottom: 16 }} />
            <h3 style={{ marginBottom: 8 }}>Source Freshness Not Configured</h3>
            <p className="text-sm text-muted" style={{ lineHeight: 1.7, marginBottom: 20, maxWidth: 500, margin: '0 auto 20px' }}>
              {data?.message || 'Add freshness criteria to your source definitions in schema.yml to enable monitoring.'}
            </p>
            <div className="card" style={{ textAlign: 'left', padding: 16, background: 'var(--bg-tertiary)', fontSize: 12 }}>
              <div className="text-xs text-muted mb-sm" style={{ fontWeight: 600 }}>Example schema.yml:</div>
              <pre style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', margin: 0, whiteSpace: 'pre-wrap' }}>{`sources:
  - name: raw_data
    freshness:
      warn_after: {count: 12, period: hour}
      error_after: {count: 24, period: hour}
    loaded_at_field: _loaded_at
    tables:
      - name: orders
      - name: customers`}</pre>
            </div>
            <button className="btn btn-secondary mt-md" onClick={handleCheck} disabled={checking} title="Attempt to run dbt source freshness even without explicit configuration">
              {checking ? <><Spinner size={14} /> Checking...</> : <><RefreshCw size={14} /> Run Freshness Check</>}
            </button>
          </div>
        )}

        {/* Results */}
        {!isNotConfigured && data && (
          <>
            {/* Summary cards */}
            <div className="stats-grid mb-md">
              <div className="stat-card">
                <div className="stat-icon success"><CheckCircle2 size={18} /></div>
                <div className="stat-content">
                  <h3>{data.fresh}</h3>
                  <p>Fresh</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" style={{ background: 'var(--warning-soft)' }}><AlertTriangle size={18} style={{ color: 'var(--warning)' }} /></div>
                <div className="stat-content">
                  <h3>{data.warning}</h3>
                  <p>Warning</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon error"><XCircle size={18} /></div>
                <div className="stat-content">
                  <h3>{data.error}</h3>
                  <p>Error</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon primary"><Clock size={18} /></div>
                <div className="stat-content">
                  <h3>{data.total}</h3>
                  <p>Total Sources</p>
                </div>
              </div>
            </div>

            {/* Checked at */}
            <div className="text-xs text-muted mb-md">
              Last checked: {data.checked_at ? new Date(data.checked_at).toLocaleString() : 'Never'}
            </div>

            {/* Results table */}
            <div className="card">
              <div className="card-header">
                <span className="card-title">Source Tables</span>
              </div>
              <div className="table-container" style={{ border: 'none' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Source</th>
                      <th>Table</th>
                      <th>Last Loaded</th>
                      <th>Age</th>
                      <th>Warn After</th>
                      <th>Error After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.results.length === 0 ? (
                      <tr><td colSpan={7} style={{ textAlign: 'center', padding: 30, color: 'var(--text-tertiary)' }}>
                        No source freshness results. Run a check first.
                      </td></tr>
                    ) : data.results.map(r => (
                      <tr key={r.unique_id}>
                        <td>
                          {r.status === 'pass' ? <CheckCircle2 size={14} color="var(--success)" /> :
                           r.status === 'warn' ? <AlertTriangle size={14} color="var(--warning)" /> :
                           <XCircle size={14} color="var(--error)" />}
                        </td>
                        <td className="text-sm">
                          <div className="flex items-center gap-xs">
                            <Database size={12} color="var(--text-tertiary)" />
                            {r.source_name}
                          </div>
                        </td>
                        <td className="text-sm font-semibold text-mono">{r.table_name}</td>
                        <td className="text-sm text-muted">
                          {r.max_loaded_at ? new Date(r.max_loaded_at).toLocaleString() : '—'}
                        </td>
                        <td>
                          <span style={{
                            color: r.status === 'pass' ? 'var(--success)' : r.status === 'warn' ? 'var(--warning)' : 'var(--error)',
                            fontWeight: 600, fontSize: 13,
                          }}>
                            {formatAge(r.age_seconds)}
                          </span>
                        </td>
                        <td className="text-sm text-muted">{r.criteria_warn_after || '—'}</td>
                        <td className="text-sm text-muted">{r.criteria_error_after || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
