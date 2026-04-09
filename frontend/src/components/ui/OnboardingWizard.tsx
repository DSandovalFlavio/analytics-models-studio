import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { fetchSetupStatus, installAdapter, setupBigQuery, setupGit } from '../../api/client';
import { Spinner } from './Loading';
import { Zap, Database, Key, GitBranch, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useAppStore } from '../../store/appStore';

interface OnboardingWizardProps {
  onComplete: () => void;
}

export default function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const { addToast } = useAppStore();
  const { data: status, isLoading: statusLoading, refetch } = useQuery({ 
    queryKey: ['setup-status'], 
    queryFn: fetchSetupStatus 
  });

  // Step 1: Adapter
  const [selectedAdapter, setSelectedAdapter] = useState<string | null>(null);
  
  // Step 2: Credentials (BigQuery)
  const [bqProject, setBqProject] = useState('');
  const [bqDataset, setBqDataset] = useState('');
  const [bqKeyfile, setBqKeyfile] = useState<File | null>(null);

  // Step 3: Git
  const [isNewProject, setIsNewProject] = useState(false);
  const [projectName, setProjectName] = useState('my_dbt_project');
  const [gitUrl, setGitUrl] = useState('');
  const [gitToken, setGitToken] = useState('');

  const installAdapterMut = useMutation({
    mutationFn: installAdapter,
    onSuccess: () => {
      addToast('success', `Installed dbt-${selectedAdapter} successfully`);
      refetch();
      setStep(2);
    },
    onError: (e: any) => addToast('error', e.message || 'Failed to install adapter')
  });

  const setupBqMut = useMutation({
    mutationFn: setupBigQuery,
    onSuccess: () => {
      addToast('success', 'Credentials saved and encrypted locally');
      setStep(3);
    },
    onError: (e: any) => addToast('error', e.message || 'Failed to setup BigQuery')
  });

  const setupGitMut = useMutation({
    mutationFn: setupGit,
    onSuccess: () => {
      addToast('success', isNewProject ? 'Created new project' : 'Successfully cloned project');
      onComplete(); // Finish!
    },
    onError: (e: any) => addToast('error', e.message || 'Failed to setup project')
  });

  if (statusLoading) {
    return (
      <div style={{ position: 'fixed', inset: 0, background: 'var(--bg-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 5000 }}>
        <Spinner size={32} />
      </div>
    );
  }

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'var(--bg-primary)',
      display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
      zIndex: 5000,
      overflowY: 'auto'
    }}>
      <div style={{
        width: '100%', maxWidth: '640px', padding: '60px 40px',
        textAlign: 'center',
      }}>
        {/* Logo */}
        <div style={{
          width: 72, height: 72, borderRadius: 'var(--radius-lg)',
          background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 24px', boxShadow: '0 0 40px rgba(99,102,241,0.3)',
        }}>
          <Zap size={32} color="white" fill="white" />
        </div>

        <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-1px', marginBottom: 8 }}>
          Welcome to AMS
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: 15, marginBottom: 36 }}>
          Let's securely set up your dbt Core environment.
        </p>

        {/* --- STEP 0: Welcome --- */}
        {step === 0 && (
          <div className="card" style={{ padding: 24, textAlign: 'left' }}>
            <h3 style={{ fontSize: 18, marginBottom: 16 }}>Welcome!</h3>
            <p style={{ marginBottom: 16, color: 'var(--text-secondary)' }}>
              Analytics Models Studio (AMS) runs locally on your machine or server. We will guide you through:
            </p>
            <ul style={{ paddingLeft: 24, marginBottom: 24, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              <li>Installing a <b>dbt adapter</b> (e.g. BigQuery, Postgres).</li>
              <li>Configuring your <b>Database Credentials</b> (encrypted securely on your machine).</li>
              <li>Initializing a <b>new project</b> or pulling an <b>existing repository</b>.</li>
            </ul>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <button className="btn btn-secondary" onClick={onComplete}>Skip Setup</button>
              <button className="btn btn-primary" onClick={() => setStep(1)}>Get Started <ArrowRight size={14} /></button>
            </div>
          </div>
        )}

        {/* --- STEP 1: Adapter --- */}
        {step === 1 && (
          <div className="card" style={{ padding: 24, textAlign: 'left' }}>
            <h3 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Database size={20} /> Select your Data Warehouse
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 24 }}>
              {['bigquery', 'postgres', 'snowflake', 'redshift'].map(adapter => (
                <div 
                  key={adapter}
                  onClick={() => setSelectedAdapter(adapter)}
                  style={{
                    padding: 16, border: `1.5px solid ${selectedAdapter === adapter ? 'var(--accent-primary)' : 'var(--border)'}`,
                    borderRadius: 'var(--radius-md)', cursor: 'pointer',
                    background: selectedAdapter === adapter ? 'var(--accent-soft)' : 'var(--bg-primary)',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                  }}
                >
                  <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>dbt-{adapter}</span>
                  {status?.adapters.includes(adapter) && <span style={{ fontSize: 12, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 4 }}><CheckCircle2 size={12}/> Installed</span>}
                </div>
              ))}
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button className="btn btn-ghost" onClick={() => setStep(0)}>Back</button>
              <button 
                className="btn btn-primary" 
                disabled={!selectedAdapter || installAdapterMut.isPending}
                onClick={() => {
                  if (status?.adapters.includes(selectedAdapter!)) {
                    setStep(2);
                  } else {
                    installAdapterMut.mutate(selectedAdapter!);
                  }
                }}
              >
                {installAdapterMut.isPending ? <Spinner size={16} /> : (status?.adapters.includes(selectedAdapter!) ? 'Continue' : 'Install & Continue')}
              </button>
            </div>
          </div>
        )}

        {/* --- STEP 2: Credentials (BigQuery specific for now) --- */}
        {step === 2 && (
          <div className="card" style={{ padding: 24, textAlign: 'left' }}>
            <h3 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Key size={20} /> Configure Credentials
            </h3>
            {selectedAdapter === 'bigquery' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 24 }}>
                <div style={{ background: 'var(--bg-tertiary)', padding: 12, borderRadius: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
                  Your JSON key will be <b>encrypted locally</b> using AES-128 (Fernet) and stored securely in your local AMS data directory.
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>GCP Project ID</label>
                  <input type="text" className="input" placeholder="e.g. my-company-data" value={bqProject} onChange={e => setBqProject(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Target Dataset</label>
                  <input type="text" className="input" placeholder="e.g. analytical_layer" value={bqDataset} onChange={e => setBqDataset(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Service Account JSON</label>
                  <input 
                    type="file" 
                    accept=".json" 
                    onChange={e => setBqKeyfile(e.target.files ? e.target.files[0] : null)}
                    style={{ fontSize: 13 }}
                  />
                </div>
              </div>
            ) : (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                Please manually configure profiles.yml for {selectedAdapter} later in Settings.
              </div>
            )}
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button className="btn btn-ghost" onClick={() => setStep(1)}>Back</button>
              <button 
                className="btn btn-primary" 
                disabled={setupBqMut.isPending || (selectedAdapter === 'bigquery' && (!bqProject || !bqDataset || !bqKeyfile))}
                onClick={() => {
                  if (selectedAdapter === 'bigquery') {
                    const fd = new FormData();
                    fd.append('project_id', bqProject);
                    fd.append('dataset', bqDataset);
                    fd.append('keyfile', bqKeyfile!);
                    setupBqMut.mutate(fd);
                  } else {
                    setStep(3);
                  }
                }}
              >
                {setupBqMut.isPending ? <Spinner size={16} /> : 'Save & Continue'}
              </button>
            </div>
          </div>
        )}

        {/* --- STEP 3: Source Control --- */}
        {step === 3 && (
          <div className="card" style={{ padding: 24, textAlign: 'left' }}>
            <h3 style={{ fontSize: 18, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <GitBranch size={20} /> Project Source
            </h3>
            
            <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
              <button 
                className={`btn ${!isNewProject ? 'btn-primary' : 'btn-secondary'} flex-1`}
                onClick={() => setIsNewProject(false)}
              >Clone Existing Repo</button>
              <button 
                className={`btn ${isNewProject ? 'btn-primary' : 'btn-secondary'} flex-1`}
                onClick={() => setIsNewProject(true)}
              >Create New Project</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 24 }}>
              {isNewProject ? (
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Project Name</label>
                  <input type="text" className="input" value={projectName} onChange={e => setProjectName(e.target.value)} />
                </div>
              ) : (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Repository URL</label>
                    <input type="text" className="input" placeholder="https://github.com/org/repo.git" value={gitUrl} onChange={e => setGitUrl(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Personal Access Token (PAT)</label>
                    <input type="password" className="input" placeholder="ghp_..." value={gitToken} onChange={e => setGitToken(e.target.value)} />
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Required for private repositories. Will be encrypted locally.</span>
                  </div>
                </>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button className="btn btn-ghost" onClick={() => setStep(2)}>Back</button>
              <button 
                className="btn btn-primary" 
                disabled={setupGitMut.isPending || (!isNewProject && !gitUrl)}
                onClick={() => {
                  setupGitMut.mutate({
                    is_new_project: isNewProject,
                    url: gitUrl,
                    token: gitToken,
                    project_name: projectName
                  });
                }}
              >
                {setupGitMut.isPending ? <Spinner size={16} /> : 'Finish Setup'}
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
