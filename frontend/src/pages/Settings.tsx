import { useQuery } from '@tanstack/react-query';
import { fetchGitStatus, fetchCommits, pullRepository, fetchProfiles } from '../api/client';
import { useAppStore } from '../store/appStore';
import { GitBranch, RefreshCw, CheckCircle2, AlertTriangle, FileText, GitCommit, Lock } from 'lucide-react';

import { useState } from 'react';
import OnboardingWizard from '../components/ui/OnboardingWizard';

export default function Settings() {
  const { addToast } = useAppStore();
  const [showSetup, setShowSetup] = useState(false);
  const { data: gitStatus, refetch: refetchGit } = useQuery({ queryKey: ['git-status'], queryFn: fetchGitStatus });
  const { data: commits } = useQuery({ queryKey: ['git-commits'], queryFn: () => fetchCommits(10) });
  const { data: profiles } = useQuery({ queryKey: ['profiles'], queryFn: fetchProfiles });

  const handlePull = async () => {
    try {
      const result = await pullRepository();
      addToast(result.success ? 'success' : 'error', result.message || 'Pull completed');
      refetchGit();
    } catch { addToast('error', 'Git pull failed'); }
  };

  return (
    <>
      {showSetup && <OnboardingWizard onComplete={() => setShowSetup(false)} />}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div><h2>Settings</h2><p>Configure Git, environment, and profiles</p></div>
        <button className="btn btn-primary" onClick={() => setShowSetup(true)}>
          Run Setup Wizard
        </button>
      </div>
      <div className="page-body">
        <div className="grid-2-col grid-stretch">
          {/* Git Status */}
          <div className="card">
            <div className="card-header">
              <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><GitBranch size={16} /> Git Repository</span>
              <button className="btn btn-secondary btn-sm" onClick={handlePull}><RefreshCw size={14} /> Pull</button>
            </div>
            {gitStatus?.is_git_repo ? (
              <div style={{ display: 'grid', gap: '12px' }}>
                {[
                  ['Remote', gitStatus.remote_url || '—'],
                  ['Branch', gitStatus.current_branch || '—'],
                  ['Clean', gitStatus.is_clean ? 'Yes' : 'Uncommitted changes'],
                  ['Ahead', String(gitStatus.ahead)],
                  ['Behind', String(gitStatus.behind)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-sm text-muted">{k}</span>
                    <span className="text-sm text-mono" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {k === 'Clean' && (gitStatus.is_clean ? <CheckCircle2 size={14} color="var(--success)" /> : <AlertTriangle size={14} color="var(--warning)" />)}
                      {v}
                    </span>
                  </div>
                ))}
                {gitStatus.last_commit && (
                  <div style={{ marginTop: '8px', padding: '12px', background: 'var(--bg-primary)', borderRadius: 'var(--radius-md)' }}>
                    <div className="text-xs text-muted">Latest Commit</div>
                    <div className="text-sm font-semibold mt-sm">{gitStatus.last_commit.message}</div>
                    <div className="text-xs text-dimmed mt-sm">
                      {gitStatus.last_commit.short_sha} · {gitStatus.last_commit.author} · {new Date(gitStatus.last_commit.date).toLocaleString()}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-muted text-sm">Not a git repository.</p>
            )}
          </div>

          {/* Profiles */}
          <div className="card">
            <div className="card-header"><span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FileText size={16} /> profiles.yml</span></div>
            {profiles ? (
              <div style={{ display: 'grid', gap: '12px' }}>
                {[
                  ['Directory', profiles.profiles_dir],
                  ['Profile', profiles.profile_name || '—'],
                  ['Default Target', profiles.default_target || '—'],
                  ['Adapter', profiles.adapter_type || '—'],
                  ['Targets', (profiles.targets || []).join(', ') || '—'],
                ].map(([k, v]) => (
                  <div key={k as string} className="flex justify-between">
                    <span className="text-sm text-muted">{k}</span>
                    <span className="text-sm text-mono">{v as string}</span>
                  </div>
                ))}
              </div>
            ) : <p className="text-muted text-sm">Loading...</p>}
            <div className="flex items-center gap-sm" style={{ marginTop: 12 }}>
              <span className="badge-readonly"><Lock size={10} /> Read-only</span>
              <span className="text-xs text-dimmed">Editing will be available in future versions</span>
            </div>
          </div>
        </div>

        {/* Recent Commits */}
        {commits && commits.commits.length > 0 && (
          <div className="card mt-lg">
            <div className="card-header"><span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><GitCommit size={16} /> Recent Commits</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {commits.commits.map((c) => (
                <div key={c.sha} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span className="text-mono text-xs" style={{ color: 'var(--accent-primary)', minWidth: '60px' }}>{c.short_sha}</span>
                  <span className="text-sm truncate" style={{ flex: 1 }}>{c.message}</span>
                  <span className="text-xs text-muted">{c.author}</span>
                  <span className="text-xs text-dimmed">{new Date(c.date).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
