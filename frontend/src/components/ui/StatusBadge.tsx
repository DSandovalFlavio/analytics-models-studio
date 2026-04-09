

const classMap: Record<string, string> = {
  success: 'badge-success',
  error: 'badge-error',
  running: 'badge-running',
  pending: 'badge-pending',
  cancelled: 'badge-warning',
};

export function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span className="badge badge-pending"><span className="badge-dot" />none</span>;
  return (
    <span className={`badge ${classMap[status] || 'badge-info'}`}>
      <span className="badge-dot" />
      {status}
    </span>
  );
}
