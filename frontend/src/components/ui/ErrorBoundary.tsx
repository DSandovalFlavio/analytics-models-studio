import { Component, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface State { hasError: boolean; error?: Error; }

export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          height: '100%', padding: '60px', gap: '16px', color: 'var(--text-secondary)',
        }}>
          <AlertTriangle size={48} color="var(--warning)" />
          <h2 style={{ fontSize: '20px', fontWeight: 700 }}>Something went wrong</h2>
          <p style={{ fontSize: '13px', maxWidth: '400px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
            An unexpected error occurred in this section. Try refreshing the page.
          </p>
          <code style={{
            fontSize: '12px', background: 'var(--bg-tertiary)', padding: '8px 12px',
            borderRadius: 'var(--radius-sm)', color: 'var(--error)', maxWidth: '500px',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {this.state.error?.message}
          </code>
          <button className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
