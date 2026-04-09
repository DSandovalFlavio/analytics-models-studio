import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { fetchJobs, deleteJob, triggerJob, duplicateJob, type Job } from '../api/client';
import { useAppStore } from '../store/appStore';
import { useDialog } from '../components/ui/Dialog';
import { Play, Trash2, Copy, Pencil, Plus, Briefcase } from 'lucide-react';

function AirflowBlock({ status, tooltip }: { status: string; tooltip?: string }) {
  const colorMap: Record<string, string> = {
    success: 'var(--success)',
    error: 'var(--error)',
    running: 'var(--accent-primary)',
    pending: 'var(--text-tertiary)',
    cancelled: 'var(--warning)',
  };
  return (
    <div
      className="airflow-status-block"
      style={{ backgroundColor: colorMap[status] || 'var(--bg-tertiary)', width: 12, height: 12, borderRadius: 2 }}
      title={tooltip || `Status: ${status}`}
    />
  );
}

export default function Jobs() {
  const navigate = useNavigate();
  const { addToast } = useAppStore();
  const { confirm } = useDialog();
  const { data, refetch } = useQuery({ queryKey: ['jobs'], queryFn: fetchJobs });
  const jobs = data?.jobs || [];

  const handleTrigger = async (job: Job) => {
    const ok = await confirm({
      title: 'Run Job Now',
      message: `Are you sure you want to trigger "${job.name}" immediately?`,
      confirmLabel: 'Run Now',
    });
    if (!ok) return;
    try {
      await triggerJob(job.id);
      addToast('success', `Job "${job.name}" queued`);
      refetch();
    } catch { addToast('error', 'Failed to trigger job'); }
  };

  const handleDelete = async (job: Job) => {
    const ok = await confirm({
      title: 'Delete Job',
      message: `Delete job "${job.name}"? Execution history will be preserved.`,
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await deleteJob(job.id);
      addToast('success', `Job "${job.name}" deleted`);
      refetch();
    } catch { addToast('error', 'Failed to delete job'); }
  };

  const handleDuplicate = async (job: Job) => {
    try {
      await duplicateJob(job.id);
      addToast('success', `Job "${job.name}" duplicated`);
      refetch();
    } catch { addToast('error', 'Failed to duplicate job'); }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Jobs</h2>
          <p>Manage your scheduled dbt pipeline jobs</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/jobs/new')}>
          <Plus size={14} /> New Job
        </button>
      </div>
      <div className="page-body">
        {jobs.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Briefcase size={32} /></div>
            <h3>No jobs configured yet</h3>
            <p>Create your first scheduled dbt job to begin automating your data pipelines.</p>
            <button className="btn btn-primary" onClick={() => navigate('/jobs/new')}>Create First Job</button>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Name</th>
                  <th>Command</th>
                  <th>Schedule</th>
                  <th>Branch</th>
                  <th>Health (Recent)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id} style={{ cursor: 'pointer' }} onClick={(e) => {
                    // Prevent navigation if clicking buttons
                    if ((e.target as HTMLElement).closest('button')) return;
                    navigate(`/executions?job_id=${job.id}`);
                  }}>
                    <td>
                      {job.is_active ? (
                        <span className="badge badge-success" style={{ fontSize: 11 }}>● Active</span>
                      ) : (
                        <span className="badge" style={{ fontSize: 11, background: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}>○ Paused</span>
                      )}
                    </td>
                    <td>
                      <div>
                        <span className="font-semibold text-primary">{job.name}</span>
                        {job.description && <div className="text-xs text-muted" style={{ marginTop: 2 }}>{job.description}</div>}
                      </div>
                    </td>
                    <td><code className="text-mono text-xs">{job.dbt_command}</code></td>
                    <td className="text-sm">{job.cron_readable || <span className="text-muted">Manual only</span>}</td>
                    <td className="text-mono text-xs">{job.git_branch}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        {job.recent_executions && job.recent_executions.length > 0 ? (
                          [...job.recent_executions].reverse().slice(-7).map(ex => (
                            <AirflowBlock key={ex.id} status={ex.status} tooltip={new Date(ex.created_at).toLocaleString()} />
                          ))
                        ) : (
                          <span className="text-muted text-xs">No runs</span>
                        )}
                      </div>
                    </td>
                    <td onClick={e => e.stopPropagation()}>
                      <div className="flex gap-sm">
                        <button className="btn btn-secondary btn-sm btn-icon" onClick={() => handleTrigger(job)} title="Run now" style={{ color: 'var(--accent-primary)' }}><Play size={14} /></button>
                        <button className="btn btn-ghost btn-sm btn-icon" onClick={() => navigate(`/jobs/${job.id}`)} title="Edit Configuration"><Pencil size={14} /></button>
                        <button className="btn btn-ghost btn-sm btn-icon" onClick={() => handleDuplicate(job)} title="Duplicate"><Copy size={14} /></button>
                        <button className="btn btn-ghost btn-sm btn-icon" onClick={() => handleDelete(job)} title="Delete" style={{ color: 'var(--error)' }}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
