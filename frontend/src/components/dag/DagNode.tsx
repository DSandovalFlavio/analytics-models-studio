import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Hexagon, Diamond, Circle, CheckCircle2, Eye, BarChart3 } from 'lucide-react';

const TYPE_CONFIG: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
  model:    { color: '#6366f1', icon: <Hexagon size={12} />, label: 'Model' },
  source:   { color: '#10b981', icon: <Diamond size={12} />, label: 'Source' },
  seed:     { color: '#f59e0b', icon: <Circle size={12} />, label: 'Seed' },
  snapshot: { color: '#f97316', icon: <Diamond size={12} />, label: 'Snapshot' },
  test:     { color: '#a855f7', icon: <CheckCircle2 size={12} />, label: 'Test' },
  exposure: { color: '#ec4899', icon: <Eye size={12} />, label: 'Exposure' },
  metric:   { color: '#06b6d4', icon: <BarChart3 size={12} />, label: 'Metric' },
};

const EXEC_STATUS_COLORS: Record<string, string> = {
  pass: '#10b981',
  success: '#10b981',
  fail: '#ef4444',
  error: '#ef4444',
  skip: '#6b7280',
  warn: '#f59e0b',
};

export interface DagNodeData {
  label: string;
  resourceType: string;
  materialization: string;
  schemaName: string;
  description: string;
  path: string;
  tags: string[];
  dependsOnCount: number;
  dependedByCount: number;
  isHighlighted: boolean;
  isDimmed: boolean;
  isSelected: boolean;
  executionStatus?: string;
  [key: string]: unknown;
}

function DagNode({ data }: NodeProps) {
  const nodeData = data as unknown as DagNodeData;
  const config = TYPE_CONFIG[nodeData.resourceType] || TYPE_CONFIG.model;
  const isHighlighted = nodeData.isHighlighted;
  const isDimmed = nodeData.isDimmed;
  const execColor = nodeData.executionStatus ? EXEC_STATUS_COLORS[nodeData.executionStatus] : undefined;

  return (
    <div
      className={`dag-node ${nodeData.resourceType} ${isHighlighted ? 'highlighted' : ''} ${isDimmed ? 'dimmed' : ''} ${nodeData.isSelected ? 'selected' : ''}`}
      style={{
        '--node-color': config.color,
        borderLeftColor: execColor || undefined,
        borderLeftWidth: execColor ? 3 : undefined,
      } as React.CSSProperties}
    >
      <Handle type="target" position={Position.Left} className="dag-handle" />

      <div className="dag-node-header">
        <span className="dag-node-icon" style={{ color: config.color, display: 'flex', alignItems: 'center' }}>{config.icon}</span>
        <span className="dag-node-type">{config.label}</span>
        {/* Execution status dot */}
        {execColor && (
          <span
            style={{
              width: 7, height: 7, borderRadius: '50%',
              background: execColor, marginLeft: 'auto', flexShrink: 0,
            }}
            title={`Last run: ${nodeData.executionStatus}`}
          />
        )}
      </div>

      <div className="dag-node-name">{nodeData.label}</div>

      {nodeData.materialization && nodeData.resourceType === 'model' && (
        <div className="dag-node-badge" style={{ background: `${config.color}22`, color: config.color }}>
          {nodeData.materialization}
        </div>
      )}

      <Handle type="source" position={Position.Right} className="dag-handle" />
    </div>
  );
}

export default memo(DagNode);
