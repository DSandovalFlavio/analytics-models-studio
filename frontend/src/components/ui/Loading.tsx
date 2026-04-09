/**
 * Loading skeleton and spinner components.
 */

export function Spinner({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={{ animation: 'spin 1s linear infinite' }}
    >
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      <circle cx="12" cy="12" r="10" stroke="var(--border-light)" strokeWidth="3" fill="none" />
      <path
        d="M12 2 A10 10 0 0 1 22 12"
        stroke="var(--accent-primary)"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SkeletonLine({ width = '100%', height = 14 }: { width?: string | number; height?: number }) {
  return (
    <div
      style={{
        width,
        height,
        borderRadius: 'var(--radius-sm)',
        background: 'linear-gradient(90deg, var(--bg-tertiary) 25%, var(--bg-card-hover) 50%, var(--bg-tertiary) 75%)',
        backgroundSize: '200% 100%',
        animation: 'shimmer 1.5s infinite',
      }}
    >
      <style>{`@keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }`}</style>
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <SkeletonLine width="40%" height={16} />
      <SkeletonLine width="60%" />
      <SkeletonLine width="80%" />
      <SkeletonLine width="30%" />
    </div>
  );
}

export function PageLoader({ message = 'Loading...' }: { message?: string }) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100%',
      gap: '16px',
      opacity: 0.7,
    }}>
      <Spinner size={32} />
      <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>{message}</span>
    </div>
  );
}

export function StatsSkeletonGrid() {
  return (
    <div className="stats-grid">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="stat-card" style={{ gap: '16px' }}>
          <SkeletonLine width={44} height={44} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <SkeletonLine width="50%" height={28} />
            <SkeletonLine width="70%" height={12} />
          </div>
        </div>
      ))}
    </div>
  );
}
