import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchDbtDocsStatus, generateDbtDocs, getDbtDocsUrl } from '../api/client';
import { useAppStore } from '../store/appStore';
import { useState } from 'react';
import { Spinner } from '../components/ui/Loading';
import { RefreshCw, ExternalLink, BookOpen, FileText } from 'lucide-react';

export default function DbtDocs() {
  const { addToast } = useAppStore();
  const queryClient = useQueryClient();
  const [generating, setGenerating] = useState(false);
  const [showIframe, setShowIframe] = useState(false);

  const { data: docsStatus, isLoading } = useQuery({
    queryKey: ['dbt-docs-status'],
    queryFn: fetchDbtDocsStatus,
  });

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const result = await generateDbtDocs();
      if (result.success) {
        addToast('success', 'dbt docs generated successfully!');
        queryClient.invalidateQueries({ queryKey: ['dbt-docs-status'] });
      } else {
        addToast('error', `Generation failed: ${result.message}`);
      }
    } catch (err: any) {
      addToast('error', err?.response?.data?.detail || 'Failed to generate docs');
    } finally {
      setGenerating(false);
    }
  };

  const docsUrl = getDbtDocsUrl();

  return (
    <>
      <div className="page-header">
        <div>
          <h2>dbt Documentation</h2>
          <p>Generate and browse your dbt project documentation</p>
        </div>
        <div className="flex gap-sm">
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleGenerate}
            disabled={generating}
          >
            {generating ? <Spinner size={14} /> : <RefreshCw size={14} />}
            {generating ? 'Generating...' : 'Generate Docs'}
          </button>
          {docsStatus?.generated && (
            <a
              href={docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              <ExternalLink size={14} /> Open in New Tab
            </a>
          )}
        </div>
      </div>

      <div className="page-body">
        {/* Status Card */}
        <div className="card mb-md" style={{ display: 'flex', alignItems: 'center', gap: '20px', padding: '20px 24px' }}>
          <div style={{
            width: 48, height: 48, borderRadius: 'var(--radius-md)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 24,
            background: docsStatus?.generated ? 'var(--success-soft)' : 'var(--warning-soft)',
          }}>
            <BookOpen size={24} style={{ color: docsStatus?.generated ? 'var(--success)' : 'var(--warning)' }} />
          </div>
          <div style={{ flex: 1 }}>
            <div className="font-semibold text-sm">
              {isLoading ? 'Checking status...' : docsStatus?.generated ? 'Documentation Available' : 'Documentation Not Generated'}
            </div>
            <div className="text-xs text-muted mt-sm">
              {docsStatus?.generated && docsStatus.last_generated
                ? `Last generated: ${new Date(docsStatus.last_generated).toLocaleString()}`
                : 'Click "Generate Docs" to create your project documentation.'}
            </div>
          </div>
          {!docsStatus?.generated && !generating && (
            <button className="btn btn-primary" onClick={handleGenerate}>
              Generate Now
            </button>
          )}
        </div>

        {/* Generating State */}
        {generating && (
          <div className="card" style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', padding: '60px', gap: '16px',
          }}>
            <Spinner size={40} />
            <div className="font-semibold">Generating documentation...</div>
            <div className="text-sm text-muted">
              Running <code className="text-mono">dbt docs generate</code> — this may take a moment.
            </div>
          </div>
        )}

        {/* Docs Iframe */}
        {docsStatus?.generated && !generating && (
          <>
            <div className="flex items-center justify-between mb-md">
              <div className="flex gap-sm">
                <button
                  className={`btn ${showIframe ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setShowIframe(!showIframe)}
                >
                  {showIframe ? 'Hide Preview' : 'Show Preview'}
                </button>
              </div>
              <span className="text-xs text-dimmed">
                Tip: Open in a new tab for the best experience
              </span>
            </div>

            {showIframe && (
              <div style={{
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
                border: '1px solid var(--border)',
                height: 'calc(100vh - 320px)',
              }}>
                <iframe
                  src={docsUrl}
                  style={{
                    width: '100%',
                    height: '100%',
                    border: 'none',
                    background: 'white',
                  }}
                  title="dbt Documentation"
                />
              </div>
            )}

            {!showIframe && (
              <div className="card" style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', padding: '60px', gap: '16px',
              }}>
                <FileText size={48} color="var(--text-muted)" style={{ opacity: 0.4 }} />
                <h3 style={{ color: 'var(--text-secondary)' }}>Documentation Ready</h3>
                <p className="text-sm text-muted" style={{ maxWidth: 400, textAlign: 'center' }}>
                  Your dbt documentation has been generated. Click "Show Preview" to view it inline,
                  or open it in a new tab for the full experience.
                </p>
                <div className="flex gap-sm mt-md">
                  <button className="btn btn-primary" onClick={() => setShowIframe(true)}>
                    Show Preview
                  </button>
                  <a href={docsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                    <ExternalLink size={14} /> New Tab
                  </a>
                </div>
              </div>
            )}
          </>
        )}

        {/* No Project State */}
        {!isLoading && !docsStatus?.generated && !generating && (
          <div className="card">
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', padding: '50px', gap: '12px', textAlign: 'center',
            }}>
              <BookOpen size={48} color="var(--text-muted)" style={{ opacity: 0.3 }} />
              <h3 style={{ color: 'var(--text-secondary)' }}>No Documentation Yet</h3>
              <p className="text-sm text-muted" style={{ maxWidth: 440 }}>
                Generate your dbt project documentation to get a complete catalog of your models,
                sources, tests, and their relationships — all queryable from this interface.
              </p>
              <div className="flex gap-sm mt-md">
                <button className="btn btn-primary" onClick={handleGenerate}>
                  <RefreshCw size={14} /> Generate Docs
                </button>
              </div>
              <div className="text-xs text-dimmed mt-md">
                Requires: <code className="text-mono">dbt-core</code> installed and a valid dbt project
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
