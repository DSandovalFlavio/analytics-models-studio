import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchCatalogModels, fetchModelPerformance, type CatalogModel } from '../api/client';
import { Spinner } from '../components/ui/Loading';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
  Search, Database, Table2, Layers,
  ArrowUpRight, ArrowDownLeft, ShieldCheck, ShieldAlert,
  FileText, TrendingUp, X
} from 'lucide-react';

const TYPE_COLORS: Record<string, string> = {
  model: '#818cf8', source: '#34d399', seed: '#fbbf24',
  snapshot: '#f472b6', test: '#fb923c', exposure: '#a78bfa', metric: '#38bdf8',
};

const MAT_LABELS: Record<string, string> = {
  view: 'View', table: 'Table', incremental: 'Incremental',
  ephemeral: 'Ephemeral', materialized_view: 'Mat. View',
};

export default function Catalog() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<CatalogModel | null>(null);
  const [codeTab, setCodeTab] = useState<'raw' | 'compiled'>('raw');
  const [detailTab, setDetailTab] = useState<'columns' | 'code' | 'performance'>('columns');

  const { data, isLoading, error } = useQuery({
    queryKey: ['catalog-models', typeFilter, search, tagFilter],
    queryFn: () => fetchCatalogModels({
      resource_type: typeFilter || undefined,
      search: search || undefined,
      tag: tagFilter || undefined,
    }),
  });

  const { data: perfData } = useQuery({
    queryKey: ['model-performance', selectedModel?.unique_id],
    queryFn: () => fetchModelPerformance(selectedModel!.unique_id),
    enabled: !!selectedModel && detailTab === 'performance',
  });

  const models = data?.models || [];
  const allTags = [...new Set(models.flatMap(m => m.tags))].sort();

  if (isLoading) {
    return (
      <div className="page-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
        <Spinner />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Data Catalog</h2>
          <p>Explore all models, sources, and assets in your dbt project</p>
        </div>
        {data && (
          <div className="flex gap-sm" style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            <span><strong>{data.total_models}</strong> models</span>
            <span>·</span>
            <span><strong>{data.models_with_tests}</strong> tested</span>
            <span>·</span>
            <span><strong>{data.total_columns}</strong> columns ({data.documented_columns} documented)</span>
          </div>
        )}
      </div>

      <div className="page-body">
        {/* Toolbar */}
        <div className="flex gap-sm mb-md" style={{ flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              className="form-input"
              placeholder="Search models..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: 32, width: '100%' }}
            />
          </div>
          <select className="form-input" value={typeFilter} onChange={e => setTypeFilter(e.target.value)} style={{ width: 140 }}>
            <option value="">All Types</option>
            <option value="model">Models</option>
            <option value="source">Sources</option>
            <option value="seed">Seeds</option>
            <option value="snapshot">Snapshots</option>
          </select>
          {allTags.length > 0 && (
            <select className="form-input" value={tagFilter} onChange={e => setTagFilter(e.target.value)} style={{ width: 140 }}>
              <option value="">All Tags</option>
              {allTags.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
        </div>

        {/* Table */}
        <div>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Schema</th>
                  <th>Mat.</th>
                  <th>Tests</th>
                  <th>Cols</th>
                  <th>Tags</th>
                </tr>
              </thead>
              <tbody>
                {models.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: 40, color: 'var(--text-tertiary)' }}>
                    {error ? 'Failed to load catalog. Parse the dbt project first.' : 'No models found matching filters.'}
                  </td></tr>
                ) : models.map(m => (
                  <tr
                    key={m.unique_id}
                    onClick={() => setSelectedModel(m)}
                    style={{
                      cursor: 'pointer',
                      backgroundColor: selectedModel?.unique_id === m.unique_id ? 'rgba(99,102,241,0.08)' : undefined,
                    }}
                  >
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span className="font-semibold text-sm">{m.name}</span>
                        {m.description && (
                          <span className="text-xs text-muted" style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {m.description}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="badge" style={{
                        background: `${TYPE_COLORS[m.resource_type] || '#666'}20`,
                        color: TYPE_COLORS[m.resource_type] || '#666',
                        border: `1px solid ${TYPE_COLORS[m.resource_type] || '#666'}40`,
                      }}>
                        {m.resource_type}
                      </span>
                    </td>
                    <td className="text-sm text-muted text-mono">{m.schema_name}</td>
                    <td className="text-sm">{MAT_LABELS[m.materialization] || m.materialization || '—'}</td>
                    <td>
                      {m.test_count > 0 ? (
                        <span style={{ color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <ShieldCheck size={13} /> {m.test_count}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>
                          <ShieldAlert size={13} />
                        </span>
                      )}
                    </td>
                    <td className="text-sm text-muted">{m.columns.length || '—'}</td>
                    <td>
                      <div className="flex gap-xs" style={{ flexWrap: 'wrap' }}>
                        {m.tags.slice(0, 2).map(t => (
                          <span key={t} className="badge badge-info" style={{ fontSize: 10 }}>{t}</span>
                        ))}
                        {m.tags.length > 2 && <span className="text-xs text-muted">+{m.tags.length - 2}</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Detail Modal */}
          {selectedModel && (
            <div style={{
              position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
              background: 'rgba(0,0,0,0.7)', zIndex: 100,
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, backdropFilter: 'blur(2px)'
            }}>
              <div
                className="card"
                onClick={e => e.stopPropagation()}
                style={{
                  width: '100%', maxWidth: 900, maxHeight: '90vh',
                  display: 'flex', flexDirection: 'column',
                  overflow: 'hidden', padding: 0
                }}
              >
                <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', background: 'var(--bg-secondary)', position: 'sticky', top: 0, zIndex: 10 }}>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 600 }}>{selectedModel.name}</h3>
                  <span className="text-xs text-muted text-mono">{selectedModel.unique_id}</span>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => setSelectedModel(null)}>
                  <X size={14} />
                </button>
              </div>
                <div style={{ overflowY: 'auto', padding: '20px 24px', flex: 1 }}>
                  {selectedModel.description ? (
                    <p className="text-sm" style={{ color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 16 }}>
                      {selectedModel.description}
                    </p>
                  ) : (
                    <p className="text-xs" style={{ color: 'var(--warning)', marginBottom: 16, fontStyle: 'italic' }}>
                      ⚠ No description — consider adding one to schema.yml
                    </p>
                  )}

                  {/* Meta badges */}
                  <div className="flex gap-sm mb-md" style={{ flexWrap: 'wrap', fontSize: 11 }}>
                    <span className="badge badge-info" style={{ gap: 4 }}><Database size={11} /> {selectedModel.schema_name}</span>
                    {selectedModel.materialization && (
                      <span className="badge" style={{ background: 'var(--bg-tertiary)' }}><Layers size={11} /> {selectedModel.materialization}</span>
                    )}
                    <span className="badge" style={{ background: 'var(--bg-tertiary)' }}>
                      <ArrowDownLeft size={11} /> {selectedModel.depends_on_count} deps
                    </span>
                    <span className="badge" style={{ background: 'var(--bg-tertiary)' }}>
                      <ArrowUpRight size={11} /> {selectedModel.depended_by_count} dependents
                    </span>
                  </div>

                  {/* Tabs */}
                  <div className="flex gap-sm mb-md" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
                    {(['columns', 'code', 'performance'] as const).map(tab => (
                      <button
                        key={tab}
                        className={`btn btn-ghost btn-sm ${detailTab === tab ? 'active' : ''}`}
                        onClick={() => setDetailTab(tab)}
                        style={{ fontWeight: detailTab === tab ? 600 : 400, borderBottom: detailTab === tab ? '2px solid var(--accent-primary)' : 'none', borderRadius: 0, marginBottom: -9 }}
                      >
                        {tab === 'columns' && <><Table2 size={13} /> Columns ({selectedModel.columns.length})</>}
                        {tab === 'code' && <><FileText size={13} /> Code</>}
                        {tab === 'performance' && <><TrendingUp size={13} /> Performance</>}
                      </button>
                    ))}
                  </div>

                  {/* Columns Tab */}
                  {detailTab === 'columns' && (
                    <div>
                      {selectedModel.columns.length === 0 ? (
                        <div className="text-sm text-muted" style={{ padding: 20, textAlign: 'center', fontStyle: 'italic' }}>
                          No columns documented. Add column definitions to your schema.yml file.
                        </div>
                      ) : (
                        <table style={{ fontSize: 12 }}>
                          <thead>
                            <tr>
                              <th>Column</th>
                              <th>Type</th>
                              <th>Description</th>
                              <th>Tests</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedModel.columns.map(col => (
                              <tr key={col.name}>
                                <td className="text-mono font-semibold">{col.name}</td>
                                <td className="text-muted">{col.data_type || '—'}</td>
                                <td style={{ maxWidth: 200 }}>
                                  {col.description || <span style={{ color: 'var(--warning)', fontStyle: 'italic', fontSize: 11 }}>undocumented</span>}
                                </td>
                                <td>
                                  {col.tests.length > 0 ? (
                                    <div className="flex gap-xs" style={{ flexWrap: 'wrap' }}>
                                      {col.tests.map((t, i) => (
                                        <span key={i} className="badge badge-success" style={{ fontSize: 10 }}>{t}</span>
                                      ))}
                                    </div>
                                  ) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}

                  {/* Code Tab */}
                  {detailTab === 'code' && (
                    <div>
                      <div className="flex gap-sm mb-sm">
                        <button className={`btn btn-sm ${codeTab === 'raw' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setCodeTab('raw')}>Raw SQL</button>
                        <button className={`btn btn-sm ${codeTab === 'compiled' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setCodeTab('compiled')}>Compiled SQL</button>
                      </div>
                      <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                        <SyntaxHighlighter
                          language="sql"
                          style={vscDarkPlus}
                          customStyle={{ margin: 0, fontSize: 12, padding: 16 }}
                        >
                          {(codeTab === 'raw' ? selectedModel.raw_code : selectedModel.compiled_code) || '-- No code available'}
                        </SyntaxHighlighter>
                      </div>
                    </div>
                  )}

                  {/* Performance Tab */}
                  {detailTab === 'performance' && (
                    <div>
                      {perfData && perfData.total_runs > 0 ? (
                        <div>
                          <div className="flex gap-md mb-md">
                            <div className="card" style={{ flex: 1, padding: '12px 16px', textAlign: 'center' }}>
                              <div className="text-xs text-muted">Avg</div>
                              <div className="font-semibold">{perfData.avg_time}s</div>
                            </div>
                            <div className="card" style={{ flex: 1, padding: '12px 16px', textAlign: 'center' }}>
                              <div className="text-xs text-muted">Max</div>
                              <div className="font-semibold">{perfData.max_time}s</div>
                            </div>
                            <div className="card" style={{ flex: 1, padding: '12px 16px', textAlign: 'center' }}>
                              <div className="text-xs text-muted">Runs</div>
                              <div className="font-semibold">{perfData.total_runs}</div>
                            </div>
                          </div>
                          {/* Simple bar chart */}
                          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 120, padding: '0 4px' }}>
                            {perfData.points.map((p, i) => {
                              const maxH = perfData.max_time || 1;
                              const h = Math.max(4, (p.execution_time_secs / maxH) * 100);
                              return (
                                <div
                                  key={i}
                                  title={`${new Date(p.date).toLocaleDateString()}: ${p.execution_time_secs}s (${p.status})`}
                                  style={{
                                    flex: 1,
                                    height: `${h}%`,
                                    background: p.status === 'pass' ? 'var(--success)' : p.status === 'error' || p.status === 'fail' ? 'var(--error)' : 'var(--text-muted)',
                                    borderRadius: '2px 2px 0 0',
                                    opacity: 0.8,
                                    minWidth: 4,
                                  }}
                                />
                              );
                            })}
                          </div>
                          <div className="text-xs text-muted mt-sm" style={{ textAlign: 'center' }}>
                            Last {perfData.total_runs} executions
                          </div>
                        </div>
                      ) : (
                        <div className="text-sm text-muted" style={{ padding: 20, textAlign: 'center' }}>
                          No execution history yet for this model.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
