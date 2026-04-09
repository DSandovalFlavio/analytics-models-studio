import type { DagNode as DagNodeType } from '../../api/client';
import { Code2, Search, ArrowUp, ArrowDown } from 'lucide-react';
interface DagPanelProps {
  node: DagNodeType | null;
  allNodes: DagNodeType[];
  edges: { source: string; target: string }[];
  onClose: () => void;
  onHighlightLineage: (nodeId: string) => void;
  onNavigateToNode: (nodeId: string) => void;
  onOpenCode: (node: DagNodeType) => void;
}

export default function DagPanel({ node, allNodes, edges, onClose, onHighlightLineage, onNavigateToNode, onOpenCode }: DagPanelProps) {
  if (!node) return null;

  // Find upstream (parents) and downstream (children)
  const upstream = edges
    .filter(e => e.target === node.id)
    .map(e => allNodes.find(n => n.id === e.source))
    .filter(Boolean) as DagNodeType[];

  const downstream = edges
    .filter(e => e.source === node.id)
    .map(e => allNodes.find(n => n.id === e.target))
    .filter(Boolean) as DagNodeType[];

  const TYPE_COLORS: Record<string, string> = {
    model: '#6366f1',
    source: '#10b981',
    seed: '#f59e0b',
    snapshot: '#f97316',
    test: '#a855f7',
    exposure: '#ec4899',
    metric: '#06b6d4',
  };

  const color = TYPE_COLORS[node.resource_type] || '#6366f1';

  return (
    <div className="dag-panel">
      <div className="dag-panel-header">
        <div>
          <span className="dag-panel-type" style={{ color }}>{node.resource_type}</span>
          <h3 className="dag-panel-title">{node.name}</h3>
        </div>
        <button className="dag-panel-close" onClick={onClose}>✕</button>
      </div>

      <div className="dag-panel-body">
        {/* Info Section */}
        <div className="dag-panel-section">
          <div className="dag-panel-row">
            <span className="dag-panel-label">Schema</span>
            <span className="dag-panel-value">{node.schema_name || '—'}</span>
          </div>
          {node.materialization && (
            <div className="dag-panel-row">
              <span className="dag-panel-label">Materialization</span>
              <span className="dag-panel-value">{node.materialization}</span>
            </div>
          )}
          <div className="dag-panel-row">
            <span className="dag-panel-label">File</span>
            <span className="dag-panel-value dag-panel-path">{node.path || '—'}</span>
          </div>
          {node.package_name && (
            <div className="dag-panel-row">
              <span className="dag-panel-label">Package</span>
              <span className="dag-panel-value">{node.package_name}</span>
            </div>
          )}
        </div>

        {/* Description */}
        {node.description && (
          <div className="dag-panel-section">
            <h4 className="dag-panel-section-title">Description</h4>
            <p className="dag-panel-description">{node.description}</p>
          </div>
        )}

        {/* Tags */}
        {node.tags.length > 0 && (
          <div className="dag-panel-section">
            <h4 className="dag-panel-section-title">Tags</h4>
            <div className="dag-panel-tags">
              {node.tags.map(tag => (
                <span key={tag} className="dag-panel-tag">{tag}</span>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="dag-panel-section">
          {node.raw_code && (
            <button
              className="btn btn-secondary"
              style={{ width: '100%', marginBottom: '8px' }}
              onClick={() => onOpenCode(node)}
            >
              <Code2 size={14} /> View Code
            </button>
          )}
          <button
            className="btn btn-primary"
            style={{ width: '100%', marginBottom: '8px', background: color }}
            onClick={() => onHighlightLineage(node.id)}
          >
            <Search size={14} /> Highlight Lineage
          </button>
        </div>

        {/* Upstream */}
        <div className="dag-panel-section">
          <h4 className="dag-panel-section-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ArrowUp size={14} /> Upstream ({upstream.length})
          </h4>
          {upstream.length === 0 ? (
            <p className="dag-panel-empty">No upstream dependencies</p>
          ) : (
            <div className="dag-panel-deps">
              {upstream.map(dep => (
                <button
                  key={dep.id}
                  className="dag-panel-dep"
                  onClick={() => onNavigateToNode(dep.id)}
                >
                  <span className="dag-panel-dep-dot" style={{ background: TYPE_COLORS[dep.resource_type] || '#888' }} />
                  <span className="dag-panel-dep-name">{dep.name}</span>
                  <span className="dag-panel-dep-type">{dep.resource_type}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Downstream */}
        <div className="dag-panel-section">
          <h4 className="dag-panel-section-title" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ArrowDown size={14} /> Downstream ({downstream.length})
          </h4>
          {downstream.length === 0 ? (
            <p className="dag-panel-empty">No downstream dependents</p>
          ) : (
            <div className="dag-panel-deps">
              {downstream.map(dep => (
                <button
                  key={dep.id}
                  className="dag-panel-dep"
                  onClick={() => onNavigateToNode(dep.id)}
                >
                  <span className="dag-panel-dep-dot" style={{ background: TYPE_COLORS[dep.resource_type] || '#888' }} />
                  <span className="dag-panel-dep-name">{dep.name}</span>
                  <span className="dag-panel-dep-type">{dep.resource_type}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
