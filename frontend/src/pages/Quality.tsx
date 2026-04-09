import { useQuery } from '@tanstack/react-query';
import { fetchQualitySummary } from '../api/client';
import { Spinner } from '../components/ui/Loading';
import {
  ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2, XCircle,
  FileText, Columns3, Search
} from 'lucide-react';
import { useState } from 'react';

function CoverageGauge({ value, label, color }: { value: number; label: string; color: string }) {
  const r = 40;
  const circ = 2 * Math.PI * r;
  const offset = circ - (value / 100) * circ;
  return (
    <div style={{ textAlign: 'center' }}>
      <svg width="100" height="100" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--border)" strokeWidth="8" />
        <circle
          cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="8"
          strokeDasharray={circ} strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transform: 'rotate(-90deg)', transformOrigin: 'center', transition: 'stroke-dashoffset 0.6s ease' }}
        />
        <text x="50" y="50" textAnchor="middle" dy="5" fill="var(--text-primary)" fontSize="16" fontWeight="700">
          {value}%
        </text>
      </svg>
      <div className="text-xs text-muted" style={{ marginTop: 4 }}>{label}</div>
    </div>
  );
}

export default function Quality() {
  const [testFilter, setTestFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['quality-summary'],
    queryFn: fetchQualitySummary,
  });

  if (isLoading) {
    return (
      <div className="page-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
        <Spinner />
      </div>
    );
  }

  if (!data) {
    return (
      <>
        <div className="page-header">
          <div>
            <h2>Data Quality</h2>
            <p>Test coverage, documentation health, and quality metrics</p>
          </div>
        </div>
        <div className="page-body">
          <div className="empty-state">
            <ShieldAlert size={48} style={{ opacity: 0.3 }} />
            <h3>No Quality Data</h3>
            <p>Parse your dbt project first to see test coverage data.</p>
          </div>
        </div>
      </>
    );
  }

  const filteredTests = data.tests.filter(t => {
    if (testFilter && !t.name.toLowerCase().includes(testFilter.toLowerCase()) && !t.model_name.toLowerCase().includes(testFilter.toLowerCase())) return false;
    if (statusFilter && t.last_status !== statusFilter) return false;
    return true;
  });

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Data Quality</h2>
          <p>Test coverage, documentation health, and quality metrics</p>
        </div>
      </div>

      <div className="page-body">
        {/* Gauges */}
        <div className="stats-grid mb-md">
          <div className="stat-card" style={{ justifyContent: 'center', alignItems: 'center', padding: 20 }}>
            <CoverageGauge
              value={data.test_coverage_pct}
              label="Test Coverage"
              color={data.test_coverage_pct >= 80 ? 'var(--success)' : data.test_coverage_pct >= 50 ? 'var(--warning)' : 'var(--error)'}
            />
          </div>
          <div className="stat-card" style={{ justifyContent: 'center', alignItems: 'center', padding: 20 }}>
            <CoverageGauge
              value={data.doc_coverage_pct}
              label="Doc Coverage"
              color={data.doc_coverage_pct >= 80 ? 'var(--success)' : data.doc_coverage_pct >= 50 ? 'var(--warning)' : 'var(--error)'}
            />
          </div>
          <div className="stat-card" style={{ justifyContent: 'center', alignItems: 'center', padding: 20 }}>
            <CoverageGauge
              value={data.column_doc_pct}
              label="Column Docs"
              color={data.column_doc_pct >= 60 ? 'var(--success)' : data.column_doc_pct >= 30 ? 'var(--warning)' : 'var(--error)'}
            />
          </div>
          <div className="stat-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="flex items-center gap-sm">
                <CheckCircle2 size={14} color="var(--success)" />
                <span className="text-sm">{data.tests_passing} passing</span>
              </div>
              <div className="flex items-center gap-sm">
                <XCircle size={14} color="var(--error)" />
                <span className="text-sm">{data.tests_failing} failing</span>
              </div>
              <div className="flex items-center gap-sm">
                <AlertTriangle size={14} color="var(--warning)" />
                <span className="text-sm">{data.tests_warning} warnings</span>
              </div>
              <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                {data.total_tests} total tests
              </div>
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="flex gap-md mb-md">
          <div className="card" style={{ flex: 1, padding: '16px 20px' }}>
            <div className="flex items-center gap-sm mb-sm">
              <ShieldCheck size={16} color="var(--success)" />
              <span className="font-semibold text-sm">Models with Tests</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>
              {data.models_with_tests} <span className="text-sm text-muted">/ {data.total_models}</span>
            </div>
            <div className="progress-micro">
              <div className="progress-micro-fill success" style={{ width: `${data.total_models > 0 ? (data.models_with_tests / data.total_models * 100) : 0}%` }} />
            </div>
          </div>
          <div className="card" style={{ flex: 1, padding: '16px 20px' }}>
            <div className="flex items-center gap-sm mb-sm">
              <FileText size={16} color="var(--accent-primary)" />
              <span className="font-semibold text-sm">Documented Models</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>
              {data.models_with_descriptions} <span className="text-sm text-muted">/ {data.total_models}</span>
            </div>
            <div className="progress-micro">
              <div className="progress-micro-fill primary" style={{ width: `${data.total_models > 0 ? (data.models_with_descriptions / data.total_models * 100) : 0}%` }} />
            </div>
          </div>
          <div className="card" style={{ flex: 1, padding: '16px 20px' }}>
            <div className="flex items-center gap-sm mb-sm">
              <Columns3 size={16} color="var(--text-secondary)" />
              <span className="font-semibold text-sm">Documented Columns</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>
              {data.documented_columns} <span className="text-sm text-muted">/ {data.total_columns}</span>
            </div>
            <div className="progress-micro">
              <div className="progress-micro-fill info" style={{ width: `${data.total_columns > 0 ? (data.documented_columns / data.total_columns * 100) : 0}%` }} />
            </div>
          </div>
        </div>

        {/* Untested Models Warning */}
        {data.untested_models.length > 0 && (
          <div className="card mb-md" style={{ borderLeft: '3px solid var(--warning)', padding: '16px 20px' }}>
            <div className="flex items-center gap-sm mb-sm">
              <ShieldAlert size={16} color="var(--warning)" />
              <span className="font-semibold text-sm">Untested Models ({data.untested_models.length})</span>
            </div>
            <div className="flex gap-xs" style={{ flexWrap: 'wrap' }}>
              {data.untested_models.slice(0, 20).map(m => (
                <span key={m} className="badge" style={{ background: 'var(--bg-tertiary)', fontSize: 11 }}>{m}</span>
              ))}
              {data.untested_models.length > 20 && (
                <span className="text-xs text-muted">+{data.untested_models.length - 20} more</span>
              )}
            </div>
          </div>
        )}

        {/* Tests Table */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">All Tests</span>
            <div className="flex gap-sm">
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  className="form-input"
                  placeholder="Search tests..."
                  value={testFilter}
                  onChange={e => setTestFilter(e.target.value)}
                  style={{ paddingLeft: 28, width: 180, fontSize: 12 }}
                />
              </div>
              <select className="form-input" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ width: 120, fontSize: 12 }}>
                <option value="">All Status</option>
                <option value="pass">Passing</option>
                <option value="fail">Failing</option>
                <option value="error">Error</option>
                <option value="warn">Warning</option>
              </select>
            </div>
          </div>
          <div className="table-container" style={{ border: 'none' }}>
            <table>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Test Name</th>
                  <th>Type</th>
                  <th>Model</th>
                  <th>Column</th>
                  <th>Severity</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {filteredTests.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: 30, color: 'var(--text-tertiary)' }}>
                    No tests found.
                  </td></tr>
                ) : filteredTests.map(t => (
                  <tr key={t.unique_id}>
                    <td>
                      {t.last_status === 'pass' ? <CheckCircle2 size={14} color="var(--success)" /> :
                       t.last_status === 'fail' || t.last_status === 'error' ? <XCircle size={14} color="var(--error)" /> :
                       t.last_status === 'warn' ? <AlertTriangle size={14} color="var(--warning)" /> :
                       <span className="text-muted">—</span>}
                    </td>
                    <td className="text-sm font-semibold">{t.name}</td>
                    <td><span className="badge badge-info" style={{ fontSize: 10 }}>{t.test_type}</span></td>
                    <td className="text-sm text-mono">{t.model_name}</td>
                    <td className="text-sm text-muted">{t.column_name || '—'}</td>
                    <td>
                      <span className={`badge ${t.severity === 'ERROR' ? 'badge-error' : 'badge-warning'}`} style={{ fontSize: 10 }}>
                        {t.severity}
                      </span>
                    </td>
                    <td className="text-sm text-mono">{t.last_execution_time != null ? `${t.last_execution_time.toFixed(1)}s` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
