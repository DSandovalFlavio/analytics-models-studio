import { useState, useCallback, useMemo, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  useReactFlow,
  ReactFlowProvider,
  type Node,
  type Edge,
  MarkerType,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from '@dagrejs/dagre';
import { fetchDag, parseDbtProject, fetchLineageViews, createLineageView, deleteLineageView, fetchExecutionStatusOverlay, type DagResponse, type LineageView } from '../api/client';
import { toPng } from 'html-to-image';
import { Save, Image as ImageIcon, Trash2, Tag, Search, ArrowRight, ArrowDown, RefreshCw, X, Zap, Network } from 'lucide-react';
import { useDialog } from '../components/ui/Dialog';
import { useQueryClient } from '@tanstack/react-query';
import DagNodeComponent from '../components/dag/DagNode';
import DagPanel from '../components/dag/DagPanel';
import { Spinner } from '../components/ui/Loading';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

// ─── Layout ────────────────────────────────────────────

const NODE_WIDTH = 220;
const NODE_HEIGHT = 72;

function getLayoutedElements(
  nodes: Node[],
  edges: Edge[],
  direction: 'LR' | 'TB' = 'LR',
  loadedPositions: Record<string, {x: number, y: number}> | null = null
) {
  if (loadedPositions) {
     const layoutedNodes = nodes.map(node => ({
       ...node,
       position: loadedPositions[node.id] || node.position
     }));
     return { nodes: layoutedNodes, edges };
  }

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    ranksep: direction === 'LR' ? 80 : 60,
    nodesep: 30,
    edgesep: 20,
    marginx: 40,
    marginy: 40,
  });

  nodes.forEach((node) => {
    g.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });

  edges.forEach((edge) => {
    g.setEdge(edge.source, edge.target);
  });

  dagre.layout(g);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = g.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - NODE_WIDTH / 2,
        y: nodeWithPosition.y - NODE_HEIGHT / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}

// ─── Filter Config ──────────────────────────────────────

interface FilterState {
  model: boolean;
  source: boolean;
  seed: boolean;
  snapshot: boolean;
  test: boolean;
  exposure: boolean;
  metric: boolean;
}

const defaultFilters: FilterState = {
  model: true,
  source: true,
  seed: true,
  snapshot: true,
  test: false, // Tests hidden by default
  exposure: true,
  metric: true,
};

const TYPE_COLORS: Record<string, string> = {
  model: '#6366f1',
  source: '#10b981',
  seed: '#f59e0b',
  snapshot: '#f97316',
  test: '#a855f7',
  exposure: '#ec4899',
  metric: '#06b6d4',
};

// ─── Inner Component (needs ReactFlow context) ──────────

function LineageInner() {
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [activeTags, setActiveTags] = useState<Set<string>>(new Set());
  const [showTagFilter, setShowTagFilter] = useState(false);
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState<'LR' | 'TB'>('LR');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(new Set());
  const [codeModalNode, setCodeModalNode] = useState<{ id: string; name: string; raw_code: string; compiled_code: string } | null>(null);
  const [codeModalTab, setCodeModalTab] = useState<'raw' | 'compiled'>('raw');
  
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [loadedPositions, setLoadedPositions] = useState<Record<string, {x: number, y: number}> | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([] as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([] as Edge[]);

  const { fitView, setCenter, getZoom, getNodes } = useReactFlow();
  const { prompt, confirm } = useDialog();
  const queryClient = useQueryClient();
  
  const { data: views } = useQuery<LineageView[]>({
    queryKey: ['lineage-views'],
    queryFn: fetchLineageViews,
  });

  const { data: dagData, isLoading, error, refetch } = useQuery<DagResponse>({
    queryKey: ['lineage-dag'],
    queryFn: fetchDag,
    retry: false,
  });

  const parseMutation = useMutation({
    mutationFn: parseDbtProject,
    onSuccess: (data) => {
      if (data.success) {
        refetch();
      }
    },
  });

  // Flatten the raw API nodes for panel use
  const allApiNodes = useMemo(() => dagData?.nodes || [], [dagData]);
  const allApiEdges = useMemo(() => dagData?.edges || [], [dagData]);

  // Fetch execution status overlay
  const { data: execStatusData } = useQuery({
    queryKey: ['execution-status-overlay'],
    queryFn: fetchExecutionStatusOverlay,
    staleTime: 30000,
  });
  const execStatusMap = useMemo(() => {
    const map = new Map<string, string>();
    execStatusData?.forEach(s => map.set(s.unique_id, s.status));
    return map;
  }, [execStatusData]);

  // Build React Flow nodes/edges when data or filters change
  useEffect(() => {
    if (!dagData) return;

    const activeTypes = Object.entries(filters)
      .filter(([, v]) => v)
      .map(([k]) => k);

    // Filter nodes by type
    let filteredApiNodes = dagData.nodes.filter(n => activeTypes.includes(n.resource_type));

    // Filter nodes by tags (if any tags are active)
    if (activeTags.size > 0) {
      filteredApiNodes = filteredApiNodes.filter(n =>
        n.tags.length === 0 || n.tags.some(t => activeTags.has(t))
      );
    }

    const filteredIds = new Set(filteredApiNodes.map(n => n.id));

    // Filter edges (both ends must be visible)
    const filteredApiEdges = dagData.edges.filter(
      e => filteredIds.has(e.source) && filteredIds.has(e.target)
    );

    // Convert to React Flow format
    const rfNodes: Node[] = filteredApiNodes.map(n => ({
      id: n.id,
      type: 'dagNode',
      position: { x: 0, y: 0 },
      data: {
        label: n.name,
        resourceType: n.resource_type,
        materialization: n.materialization,
        schemaName: n.schema_name,
        description: n.description,
        path: n.path,
        tags: n.tags,
        dependsOnCount: n.depends_on_count,
        dependedByCount: n.depended_by_count,
        isHighlighted: highlightedIds.size === 0 || highlightedIds.has(n.id),
        isDimmed: highlightedIds.size > 0 && !highlightedIds.has(n.id),
        isSelected: n.id === selectedNodeId,
        executionStatus: execStatusMap.get(n.id) || undefined,
      },
    }));

    const rfEdges: Edge[] = filteredApiEdges.map((e, i) => ({
      id: `e-${i}`,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      animated: highlightedIds.size > 0 && highlightedIds.has(e.source) && highlightedIds.has(e.target),
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: '#64748b' },
      style: {
        stroke: highlightedIds.size > 0
          ? (highlightedIds.has(e.source) && highlightedIds.has(e.target) ? '#818cf8' : '#1e293b')
          : '#475569',
        strokeWidth: highlightedIds.size > 0 && highlightedIds.has(e.source) && highlightedIds.has(e.target) ? 2 : 1,
        opacity: highlightedIds.size > 0 && !(highlightedIds.has(e.source) && highlightedIds.has(e.target)) ? 0.15 : 0.6,
      },
    }));

    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(rfNodes, rfEdges, direction, loadedPositions);
    setNodes(layoutedNodes as Node[]);
    setEdges(layoutedEdges as Edge[]);

    setTimeout(() => fitView({ padding: 0.12, duration: 300 }), 50);
  }, [dagData, filters, activeTags, direction, highlightedIds, selectedNodeId, loadedPositions, execStatusMap]);

  // ─── Handlers ─────────────────────────────────────────

  const handleExportImage = useCallback(() => {
    const pane = document.querySelector('.react-flow__pane') as HTMLElement;
    if (!pane) return;
    toPng(pane, { backgroundColor: 'transparent' }).then((dataUrl) => {
      const a = document.createElement('a');
      a.setAttribute('download', 'lineage-export.png');
      a.setAttribute('href', dataUrl);
      a.click();
    });
  }, []);

  const handleSaveView = useCallback(async () => {
    const name = await prompt({
      title: 'Save Lineage View',
      message: 'Give this layout a name for quick access later.',
      placeholder: 'e.g. Finance Data Vault',
      confirmLabel: 'Save View',
    });
    if (!name) return;
    const currentNodes = getNodes();
    const positions: Record<string, {x: number, y: number}> = {};
    currentNodes.forEach(n => { positions[n.id] = n.position; });
    
    const state_json = JSON.stringify({
      filters,
      activeTags: Array.from(activeTags),
      direction,
      positions
    });
    
    try {
      await createLineageView(name, state_json);
      queryClient.invalidateQueries({ queryKey: ['lineage-views'] });
    } catch(e) {
      // toast would be better
    }
  }, [filters, activeTags, direction, getNodes, prompt, queryClient]);

  const handleLoadView = (vId: string) => {
     if (!vId) {
       setActiveViewId(null);
       setLoadedPositions(null);
       return;
     }
     const view = views?.find(v => v.id === vId);
     if (!view) return;
     const state = JSON.parse(view.state_json);
     setFilters(state.filters || defaultFilters);
     setActiveTags(new Set(state.activeTags || []));
     setDirection(state.direction || 'LR');
     setLoadedPositions(state.positions || null);
     setActiveViewId(vId);
  };
    
  const handleDeleteView = async () => {
    if (!activeViewId) return;
    const ok = await confirm({
      title: 'Delete View',
      message: 'Are you sure you want to delete this saved view?',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (ok) {
      await deleteLineageView(activeViewId);
      setActiveViewId(null);
      setLoadedPositions(null);
      queryClient.invalidateQueries({ queryKey: ['lineage-views'] });
    }
  };

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedNodeId(node.id);
  }, []);

  const handleClosePanel = useCallback(() => {
    setSelectedNodeId(null);
    setHighlightedIds(new Set());
  }, []);

  const handleHighlightLineage = useCallback((nodeId: string) => {
    if (!dagData) return;

    const ancestors = new Set<string>();
    const descendants = new Set<string>();

    // Walk upstream
    const walkUp = (id: string) => {
      dagData.edges.forEach(e => {
        if (e.target === id && !ancestors.has(e.source)) {
          ancestors.add(e.source);
          walkUp(e.source);
        }
      });
    };

    // Walk downstream
    const walkDown = (id: string) => {
      dagData.edges.forEach(e => {
        if (e.source === id && !descendants.has(e.target)) {
          descendants.add(e.target);
          walkDown(e.target);
        }
      });
    };

    walkUp(nodeId);
    walkDown(nodeId);

    const combined = new Set([nodeId, ...ancestors, ...descendants]);
    setHighlightedIds(combined);
  }, [dagData]);

  const handleNavigateToNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    const foundNode = nodes.find((n: Node) => n.id === nodeId);
    if (foundNode) {
      setCenter(foundNode.position.x + NODE_WIDTH / 2, foundNode.position.y + NODE_HEIGHT / 2, {
        zoom: getZoom(),
        duration: 500,
      });
    }
  }, [nodes, setCenter, getZoom]);

  const handleSearch = useCallback(() => {
    if (!search.trim() || !dagData) return;
    const found = dagData.nodes.find(n =>
      n.name.toLowerCase().includes(search.toLowerCase())
    );
    if (found) {
      handleNavigateToNode(found.id);
      setHighlightedIds(new Set([found.id]));
    }
  }, [search, dagData, handleNavigateToNode]);

  const handleClearHighlight = useCallback(() => {
    setHighlightedIds(new Set());
    setSearch('');
  }, []);

  const toggleFilter = (type: keyof FilterState) => {
    setFilters(prev => ({ ...prev, [type]: !prev[type] }));
    setHighlightedIds(new Set());
  };

  const toggleTag = (tag: string) => {
    setActiveTags(prev => {
      const next = new Set(prev);
      if (next.has(tag)) {
        next.delete(tag);
      } else {
        next.add(tag);
      }
      return next;
    });
    setHighlightedIds(new Set());
  };

  const clearTagFilters = () => {
    setActiveTags(new Set());
  };

  // ─── Selected node for panel ──────────────────────────
  const selectedApiNode = selectedNodeId
    ? allApiNodes.find(n => n.id === selectedNodeId) || null
    : null;

  // ─── Node types ───────────────────────────────────────
  const nodeTypes = useMemo(() => ({ dagNode: DagNodeComponent }), []);

  // ─── Count visible by type ────────────────────────────
  const counts = useMemo(() => {
    if (!dagData) return {};
    const c: Record<string, number> = {};
    dagData.nodes.forEach(n => {
      c[n.resource_type] = (c[n.resource_type] || 0) + 1;
    });
    return c;
  }, [dagData]);

  // ─── Extract unique tags ──────────────────────────────
  const allTags = useMemo(() => {
    if (!dagData) return [];
    const tagSet = new Set<string>();
    dagData.nodes.forEach(n => n.tags.forEach(t => tagSet.add(t)));
    return Array.from(tagSet).sort();
  }, [dagData]);

  // ─── Render ───────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="page-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
        <Spinner />
      </div>
    );
  }

  // No manifest — show parse action
  if (error) {
    return (
      <div className="page-body">
        <div className="lineage-empty">
          <Network size={32} style={{ opacity: 0.4, color: 'var(--text-tertiary)' }} />
          <h2>No DAG Available</h2>
          <p>
            AMS needs a <code>manifest.json</code> to visualize your project's DAG.
            Click below to parse your dbt project.
          </p>
          <button
            className="btn btn-primary"
            onClick={() => parseMutation.mutate()}
            disabled={parseMutation.isPending}
          >
            {parseMutation.isPending ? <><Spinner /> Parsing...</> : <><Zap size={14} /> Parse dbt Project</>}
          </button>
          {parseMutation.data && !parseMutation.data.success && (
            <div className="lineage-error">
              <strong>Parse failed:</strong> {parseMutation.data.message}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="lineage-container">
      {/* Toolbar */}
      <div className="lineage-toolbar">
        <div className="lineage-toolbar-left">
          {/* Type filter toggles */}
          {(Object.keys(defaultFilters) as (keyof FilterState)[]).map(type => (
            <button
              key={type}
              className={`lineage-filter-btn ${filters[type] ? 'active' : ''}`}
              onClick={() => toggleFilter(type)}
              style={{
                '--filter-color': TYPE_COLORS[type],
                borderColor: filters[type] ? TYPE_COLORS[type] : undefined,
              } as React.CSSProperties}
            >
              <span className="lineage-filter-dot" style={{ background: TYPE_COLORS[type] }} />
              {type} {counts[type] ? `(${counts[type]})` : ''}
            </button>
          ))}

          {/* Tag filter toggle */}
          {allTags.length > 0 && (
            <>
              <span className="lineage-separator" />
              <button
                className={`lineage-filter-btn ${showTagFilter || activeTags.size > 0 ? 'active' : ''}`}
                onClick={() => setShowTagFilter(v => !v)}
                style={{
                  '--filter-color': '#94a3b8',
                  borderColor: activeTags.size > 0 ? '#94a3b8' : undefined,
                } as React.CSSProperties}
              >
                <Tag size={14} /> Tags {activeTags.size > 0 ? `(${activeTags.size})` : ''}
              </button>
            </>
          )}
        </div>

        <div className="lineage-toolbar-right" style={{ gap: '12px', display: 'flex', alignItems: 'center' }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderRight: '1px solid var(--border)', paddingRight: '12px' }}>
            <select 
              className="form-input" 
              style={{ width: '160px', padding: '6px' }} 
              value={activeViewId || ''} 
              onChange={e => handleLoadView(e.target.value)}
            >
               <option value="">-- Layout Auto --</option>
               {views?.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <button className="btn btn-secondary btn-sm" onClick={handleSaveView} title="Save current layout as View">
              <Save size={14} />
            </button>
            {activeViewId && (
              <button className="btn btn-danger btn-sm" onClick={handleDeleteView} title="Delete View">
                <Trash2 size={14} />
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={handleExportImage} title="Export viewport as PNG">
              <ImageIcon size={14} /> Viewport Image
            </button>
          </div>

          {highlightedIds.size > 0 && (
            <button className="btn btn-ghost" onClick={handleClearHighlight}>
              <X size={14} /> Clear Highlight
            </button>
          )}

          {/* Search */}
          <div className="lineage-search">
            <input
              type="text"
              placeholder="Search model..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
            />
            <button onClick={handleSearch}><Search size={14} /></button>
          </div>

          {/* Direction toggle */}
          <button
            className="btn btn-ghost"
            onClick={() => setDirection(d => d === 'LR' ? 'TB' : 'LR')}
            title={`Layout: ${direction === 'LR' ? 'Left → Right' : 'Top → Bottom'}`}
          >
            {direction === 'LR' ? <ArrowRight size={14} /> : <ArrowDown size={14} />}
          </button>

          {/* Re-parse */}
          <button
            className="btn btn-ghost"
            onClick={() => parseMutation.mutate()}
            disabled={parseMutation.isPending}
            title="Re-parse project"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* Tag filter bar (collapsible) */}
      {showTagFilter && allTags.length > 0 && (
        <div className="lineage-tags-bar">
          <span className="lineage-tags-label">Filter by tag:</span>
          {allTags.map(tag => (
            <button
              key={tag}
              className={`lineage-tag-btn ${activeTags.has(tag) ? 'active' : ''}`}
              onClick={() => toggleTag(tag)}
            >
              {tag}
            </button>
          ))}
          {activeTags.size > 0 && (
            <button className="lineage-tag-clear" onClick={clearTagFilters}>
              ✕ Clear
            </button>
          )}
        </div>
      )}

      {/* DAG Canvas */}
      <div className="lineage-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          fitView
          minZoom={0.1}
          maxZoom={2}
          defaultEdgeOptions={{
            type: 'smoothstep',
          }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1e293b" />
          <Controls showInteractive={false} />
          <MiniMap
            nodeColor={(node) => {
              const rt = (node.data as Record<string, unknown>)?.resourceType as string;
              return TYPE_COLORS[rt] || '#475569';
            }}
            maskColor="rgba(0, 0, 0, 0.7)"
            style={{ background: '#0f172a', borderRadius: '8px', border: '1px solid var(--border)' }}
          />
        </ReactFlow>
      </div>

      {/* Metadata bar */}
      {dagData?.metadata && (
        <div className="lineage-status">
          <span>{dagData.metadata.project_name || 'dbt project'}</span>
          <span>·</span>
          <span>{dagData.metadata.total_nodes} nodes</span>
          <span>·</span>
          <span>{dagData.metadata.total_edges} edges</span>
          {dagData.metadata.dbt_version && (
            <>
              <span>·</span>
              <span>dbt v{dagData.metadata.dbt_version}</span>
            </>
          )}
        </div>
      )}

      {/* Detail Panel */}
      <DagPanel
        node={selectedApiNode}
        allNodes={allApiNodes}
        edges={allApiEdges}
        onClose={handleClosePanel}
        onHighlightLineage={handleHighlightLineage}
        onNavigateToNode={handleNavigateToNode}
        onOpenCode={(n) => {
          setCodeModalNode({ id: n.id, name: n.name, raw_code: n.raw_code, compiled_code: n.compiled_code || '' });
          setCodeModalTab('raw');
        }}
      />

      {/* Code Modal */}
      {codeModalNode && (
        <div className="code-modal-overlay" onClick={() => setCodeModalNode(null)}>
          <div className="code-modal-content" onClick={e => e.stopPropagation()}>
            <div className="code-modal-header">
              <h3 className="code-modal-title">Code: {codeModalNode.name}</h3>
              <div className="code-modal-tabs">
                <button
                  className={`code-modal-tab ${codeModalTab === 'raw' ? 'active' : ''}`}
                  onClick={() => setCodeModalTab('raw')}
                >
                  Raw Code
                </button>
                <button
                  className={`code-modal-tab ${codeModalTab === 'compiled' ? 'active' : ''}`}
                  onClick={() => setCodeModalTab('compiled')}
                >
                  Compiled Output
                </button>
              </div>
              <button className="code-modal-close" onClick={() => setCodeModalNode(null)}>✕</button>
            </div>
            <div className="code-modal-body">
              {codeModalTab === 'compiled' && !codeModalNode.compiled_code ? (
                <div className="code-modal-empty">
                  No compiled code found. You may need to run or compile the model first.
                </div>
              ) : (
                <SyntaxHighlighter
                  language="sql"
                  style={vscDarkPlus}
                  customStyle={{ margin: 0, padding: '16px', borderRadius: '0 0 12px 12px', flex: 1, minHeight: 0 }}
                  showLineNumbers
                >
                  {codeModalTab === 'raw' ? codeModalNode.raw_code : codeModalNode.compiled_code}
                </SyntaxHighlighter>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Wrapper with Provider ──────────────────────────────

export default function Lineage() {
  return (
    <ReactFlowProvider>
      <LineageInner />
    </ReactFlowProvider>
  );
}
