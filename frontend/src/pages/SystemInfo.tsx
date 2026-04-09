import { useQuery } from '@tanstack/react-query';
import { fetchSystemInfo, fetchDbtProject } from '../api/client';
import { Monitor, FolderOpen, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { Spinner } from '../components/ui/Loading';

export default function SystemInfo() {
  const { data: info } = useQuery({ queryKey: ['system-info'], queryFn: fetchSystemInfo });
  const { data: project } = useQuery({ queryKey: ['dbt-project'], queryFn: fetchDbtProject });

  if (!info) return (
    <>
      <div className="page-header">
        <div><h2>System Information</h2><p>Environment detection and dbt project details</p></div>
      </div>
      <div className="page-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
        <Spinner />
      </div>
    </>
  );

  return (
    <>
      <div className="page-header">
        <div><h2>System Information</h2><p>Environment detection and dbt project details</p></div>
      </div>
      <div className="page-body">
        {/* Health Summary Banner */}
        <div className="health-summary">
          <span className={`health-summary-item ${info.dbt_version ? 'ok' : 'err'}`}>
            {info.dbt_version ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
            dbt {info.dbt_version || 'Not found'}
          </span>
          <span className={`health-summary-item ${info.git_version ? 'ok' : 'err'}`}>
            {info.git_version ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
            Git {info.git_version || 'Not found'}
          </span>
          <span className={`health-summary-item ${info.python_version ? 'ok' : 'warn'}`}>
            {info.python_version ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
            Python {info.python_version || 'Not found'}
          </span>
        </div>

        <div className="grid-2-col grid-stretch">
          {/* Environment */}
          <div className="card">
            <div className="card-header"><span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Monitor size={16} /> Environment</span></div>
            <div style={{ display: 'grid', gap: '14px' }}>
              {[
                ['OS', `${info.os_name} ${info.os_version}`, null],
                ['Python', info.python_version || 'Not found', !!info.python_version],
                ['Python Path', info.python_path, null],
                ['dbt', info.dbt_version || 'Not found', !!info.dbt_version],
                ['dbt Path', info.dbt_path || '—', null],
                ['Git', info.git_version || 'Not found', !!info.git_version],
                ['Git Path', info.git_path || '—', null],
                ['AMS Version', info.ams_version, null],
                ['Data Directory', info.ams_data_dir, null],
              ].map(([k, v, ok]) => (
                <div key={k as string} className="flex justify-between" style={{ gap: '16px' }}>
                  <span className="text-sm text-muted" style={{ minWidth: '110px' }}>{k as string}</span>
                  <span className="text-sm text-mono truncate" style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {ok === true && <CheckCircle2 size={14} color="var(--success)" />}
                    {ok === false && <XCircle size={14} color="var(--error)" />}
                    {v as string}
                  </span>
                </div>
              ))}
            </div>
            {info.dbt_adapters.length > 0 && (
              <div style={{ marginTop: '16px' }}>
                <div className="card-title mb-md">Installed Adapters</div>
                <div className="flex gap-sm" style={{ flexWrap: 'wrap' }}>
                  {info.dbt_adapters.map(a => (
                    <span key={a.name} className="badge badge-info">{a.name} {a.version}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* dbt Project */}
          <div className="card">
            <div className="card-header"><span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FolderOpen size={16} /> dbt Project</span></div>
            {project ? (
              <div style={{ display: 'grid', gap: '14px' }}>
                {[
                  ['Project Name', project.name],
                  ['Version', project.version || '—'],
                  ['Profile', project.profile],
                  ['Model Paths', project.model_paths?.join(', ')],
                  ['Test Paths', project.test_paths?.join(', ')],
                  ['Seed Paths', project.seed_paths?.join(', ')],
                  ['Target Path', project.target_path],
                  ['Models', String(project.models_count || 0)],
                  ['Tests', String(project.tests_count || 0)],
                  ['Seeds', String(project.seeds_count || 0)],
                  ['Snapshots', String(project.snapshots_count || 0)],
                ].map(([k, v]) => (
                  <div key={k as string} className="flex justify-between">
                    <span className="text-sm text-muted">{k}</span>
                    <span className="text-sm text-mono">{v as string}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted text-sm">No dbt project configured or dbt_project.yml not found.</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
