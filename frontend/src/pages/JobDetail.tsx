import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchJob, createJob, updateJob } from '../api/client';
import { useAppStore } from '../store/appStore';

import { Play, Calendar, GitBranch, ShieldCheck, Clock, Settings2 } from 'lucide-react';

const DBT_COMMANDS = ['dbt run', 'dbt test', 'dbt build', 'dbt seed', 'dbt snapshot', 'dbt run-operation'];

const CRON_PRESETS = [
  { label: 'Every hour', value: '0 * * * *', icon: <Clock size={16} /> },
  { label: 'Every 6 hours', value: '0 */6 * * *', icon: <Clock size={16} /> },
  { label: 'Daily at 2:00 AM', value: '0 2 * * *', icon: <Calendar size={16} /> },
  { label: 'Daily at 6:00 AM', value: '0 6 * * *', icon: <Calendar size={16} /> },
  { label: 'Weekdays at 3:00 AM', value: '0 3 * * 1-5', icon: <Calendar size={16} /> },
  { label: 'Weekly Sunday', value: '0 0 * * 0', icon: <Calendar size={16} /> },
  { label: 'Custom', value: 'custom', icon: <Settings2 size={16} /> },
];

export default function JobDetail() {
  const { id } = useParams();
  const isNew = id === 'new' || !id;
  const navigate = useNavigate();
  const { addToast } = useAppStore();

  const { data: existingJob } = useQuery({
    queryKey: ['job', id],
    queryFn: () => fetchJob(id!),
    enabled: !isNew,
  });

  const [form, setForm] = useState({
    name: '', description: '', dbt_command: 'dbt run', dbt_args: '', dbt_select: '', dbt_exclude: '',
    git_branch: 'main', git_auto_pull: true, cron_expression: '', is_active: true,
    run_tests_after: false, timeout_minutes: 120,
  });
  const [cronPreset, setCronPreset] = useState('custom');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existingJob) {
      setForm({
        name: existingJob.name,
        description: existingJob.description || '',
        dbt_command: existingJob.dbt_command,
        dbt_args: existingJob.dbt_args || '',
        dbt_select: existingJob.dbt_select || '',
        dbt_exclude: existingJob.dbt_exclude || '',
        git_branch: existingJob.git_branch,
        git_auto_pull: existingJob.git_auto_pull,
        cron_expression: existingJob.cron_expression || '',
        is_active: existingJob.is_active,
        run_tests_after: existingJob.run_tests_after,
        timeout_minutes: existingJob.timeout_minutes,
      });
      const preset = CRON_PRESETS.find(p => p.value === existingJob.cron_expression);
      setCronPreset(preset ? preset.value : 'custom');
    }
  }, [existingJob]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isNew) {
        await createJob(form);
        addToast('success', `Job "${form.name}" created successfully`);
      } else {
        await updateJob(id!, form);
        addToast('success', `Job "${form.name}" updated successfully`);
      }
      navigate('/jobs');
    } catch (err: any) {
      addToast('error', err?.response?.data?.detail || 'Failed to save job');
    } finally {
      setSaving(false);
    }
  };

  const update = (field: string, value: any) => setForm(prev => ({ ...prev, [field]: value }));

  const compiledCommand = [
    form.dbt_command,
    form.dbt_select ? `--select ${form.dbt_select}` : '',
    form.dbt_exclude ? `--exclude ${form.dbt_exclude}` : '',
    form.dbt_args
  ].filter(Boolean).join(' ');

  return (
    <>
      <div className="page-header">
        <div>
          <h2>{isNew ? 'Create New Job' : `Edit: ${form.name}`}</h2>
          <p>{isNew ? 'Configure a new scheduled dbt pipeline job' : 'Modify job configuration'}</p>
        </div>
      </div>
      <div className="page-body" style={{ display: 'flex', gap: '24px', alignItems: 'flex-start' }}>
        <form onSubmit={handleSubmit} style={{ flex: 1, minWidth: '400px' }}>
          {/* Basic Info */}
          <div className="card mb-md">
            <div className="card-header"><span className="card-title">Basic Information</span></div>
            <div className="form-group">
              <label className="form-label">Job Name *</label>
              <input className="form-input" value={form.name} onChange={e => update('name', e.target.value)} placeholder="e.g. Daily Production Load" required />
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea className="form-input" value={form.description} onChange={e => update('description', e.target.value)} placeholder="What does this job do?" />
            </div>
          </div>

          {/* dbt Command */}
          <div className="card mb-md">
            <div className="card-header"><span className="card-title">dbt Command</span></div>
            <div className="form-group">
              <label className="form-label">Command</label>
              <select className="form-input" value={form.dbt_command} onChange={e => update('dbt_command', e.target.value)}>
                {DBT_COMMANDS.map(cmd => <option key={cmd} value={cmd}>{cmd}</option>)}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-group">
                <label className="form-label">Model Selector (--select)</label>
                <input className="form-input" value={form.dbt_select} onChange={e => update('dbt_select', e.target.value)} placeholder="e.g. tag:daily" />
              </div>
              <div className="form-group">
                <label className="form-label">Exclude (--exclude)</label>
                <input className="form-input" value={form.dbt_exclude} onChange={e => update('dbt_exclude', e.target.value)} placeholder="e.g. tag:wip" />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Additional Arguments</label>
              <input className="form-input" value={form.dbt_args} onChange={e => update('dbt_args', e.target.value)} placeholder="e.g. --target prod --full-refresh" />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
              <input type="checkbox" checked={form.run_tests_after} onChange={e => update('run_tests_after', e.target.checked)} />
              Run dbt test after execution
            </label>
          </div>

          {/* Schedule */}
          <div className="card mb-md">
            <div className="card-header"><span className="card-title">Schedule</span></div>
            <div className="form-group">
              <label className="form-label mb-sm">Schedule Preset</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '16px' }}>
                {CRON_PRESETS.map(p => (
                  <button
                    key={p.value}
                    type="button"
                    className={`btn ${cronPreset === p.value ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ justifyContent: 'flex-start', padding: '8px 12px' }}
                    onClick={() => {
                      setCronPreset(p.value);
                      if (p.value !== 'custom') update('cron_expression', p.value);
                    }}
                  >
                    {p.icon} {p.label}
                  </button>
                ))}
              </div>
            </div>
            {cronPreset === 'custom' && (
              <div className="form-group">
                <label className="form-label">Cron Expression</label>
                <input className="form-input text-mono" value={form.cron_expression} onChange={e => update('cron_expression', e.target.value)} placeholder="0 2 * * *" />
                <p className="text-xs text-muted mt-sm">Format: minute hour day month weekday</p>
              </div>
            )}
          </div>

          {/* Git */}
          <div className="card mb-md">
            <div className="card-header"><span className="card-title">Git Configuration</span></div>
            <div className="form-group">
              <label className="form-label">Branch</label>
              <input className="form-input" value={form.git_branch} onChange={e => update('git_branch', e.target.value)} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px' }}>
              <input type="checkbox" checked={form.git_auto_pull} onChange={e => update('git_auto_pull', e.target.checked)} />
              Auto-pull before execution (recommended)
            </label>
          </div>

          {/* Options */}
          <div className="card mb-md">
            <div className="card-header"><span className="card-title">Options</span></div>
            <div className="form-group">
              <label className="form-label">Timeout (minutes)</label>
              <input className="form-input" type="number" value={form.timeout_minutes} onChange={e => update('timeout_minutes', parseInt(e.target.value))} min={1} max={1440} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '14px' }}>Active Status</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Enable or disable scheduled executions for this job</div>
              </div>
              <label className="switch">
                <input type="checkbox" checked={form.is_active} onChange={e => update('is_active', e.target.checked)} />
                <span className="slider round"></span>
              </label>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-sm">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : isNew ? 'Create Job' : 'Save Changes'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/jobs')}>Cancel</button>
          </div>
        </form>

        {/* Preview Panel */}
        <div style={{ flex: '0 0 320px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card">
            <div className="card-header"><span className="card-title">Job Preview</span></div>
            
            <div style={{ padding: '16px' }}>
              <div className="text-xs text-muted mb-xs font-semibold">COMPILED COMMAND</div>
              <div className="text-mono text-sm" style={{ padding: '10px', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-md)', color: 'var(--accent-primary)' }}>
                {compiledCommand}
              </div>

              <div className="text-xs text-muted mb-xs mt-md font-semibold">CONFIGURATION SUMMARY</div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <li style={{ display: 'flex', gap: '8px', color: 'var(--text-secondary)' }}><GitBranch size={16} /> Branch <strong className="text-primary">{form.git_branch}</strong> {form.git_auto_pull && '(Auto-pull)'}</li>
                <li style={{ display: 'flex', gap: '8px', color: 'var(--text-secondary)' }}><Calendar size={16} /> {form.cron_expression ? <code>{form.cron_expression}</code> : 'No schedule'}</li>
                {form.run_tests_after && <li style={{ display: 'flex', gap: '8px', color: 'var(--success)' }}><ShieldCheck size={16} /> Runs tests after completion</li>}
              </ul>

              {!form.is_active && (
                <div style={{ marginTop: '16px', padding: '10px', background: 'var(--warning-soft)', color: 'var(--warning)', borderRadius: 'var(--radius-md)', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Play size={16} /> Job is currently paused
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
