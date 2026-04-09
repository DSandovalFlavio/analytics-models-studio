import re

def main():
    path = "src/pages/Lineage.tsx"
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    # 1. Imports
    imports_target = "import { fetchDag, parseDbtProject, type DagResponse } from '../api/client';"
    imports_replacement = """import { fetchDag, parseDbtProject, fetchLineageViews, createLineageView, deleteLineageView, type DagResponse, type LineageView } from '../api/client';
import { toPng } from 'html-to-image';
import { Save, Image as ImageIcon, Trash2 } from 'lucide-react';"""
    content = content.replace(imports_target, imports_replacement)
    
    # 2. getLayoutedElements
    layout_target = """function getLayoutedElements(
  nodes: Node[],
  edges: Edge[],
  direction: 'LR' | 'TB' = 'LR'
) {"""
    layout_replacement = """function getLayoutedElements(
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
"""
    content = content.replace(layout_target, layout_replacement)

    # 3. Inner Component Hooks
    hooks_target = """  const [codeModalNode, setCodeModalNode] = useState<{ id: string; name: string; raw_code: string; compiled_code: string } | null>(null);
  const [codeModalTab, setCodeModalTab] = useState<'raw' | 'compiled'>('raw');

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([] as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([] as Edge[]);

  const { fitView, setCenter, getZoom } = useReactFlow();"""
    
    hooks_replacement = """  const [codeModalNode, setCodeModalNode] = useState<{ id: string; name: string; raw_code: string; compiled_code: string } | null>(null);
  const [codeModalTab, setCodeModalTab] = useState<'raw' | 'compiled'>('raw');
  
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [loadedPositions, setLoadedPositions] = useState<Record<string, {x: number, y: number}> | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([] as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([] as Edge[]);

  const { fitView, setCenter, getZoom, getNodes } = useReactFlow();
  
  const { data: views } = useQuery<LineageView[]>({
    queryKey: ['lineage-views'],
    queryFn: fetchLineageViews,
  });"""
    content = content.replace(hooks_target, hooks_replacement)

    # 4. UseEffect
    effect_target = """    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(rfNodes, rfEdges, direction);
    setNodes(layoutedNodes as Node[]);
    setEdges(layoutedEdges as Edge[]);

    setTimeout(() => fitView({ padding: 0.12, duration: 300 }), 50);
  }, [dagData, filters, activeTags, direction, highlightedIds, selectedNodeId]);"""
  
    effect_replacement = """    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(rfNodes, rfEdges, direction, loadedPositions);
    setNodes(layoutedNodes as Node[]);
    setEdges(layoutedEdges as Edge[]);

    setTimeout(() => fitView({ padding: 0.12, duration: 300 }), 50);
  }, [dagData, filters, activeTags, direction, highlightedIds, selectedNodeId, loadedPositions]);"""
  
    content = content.replace(effect_target, effect_replacement)
    
    # 5. Handlers
    handlers_target = "  // ─── Handlers ─────────────────────────────────────────"
    handlers_replacement = """  // ─── Handlers ─────────────────────────────────────────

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
    const name = window.prompt("Save View As (e.g. Finance Vault):");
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
      window.location.reload(); 
    } catch(e) {
      alert("Failed to save view");
    }
  }, [filters, activeTags, direction, getNodes]);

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
    if (window.confirm("Delete this view?")) {
      await deleteLineageView(activeViewId);
      window.location.reload();
    }
  };"""
    content = content.replace(handlers_target, handlers_replacement)
    
    # 6. Toolbar Right
    toolbar_target = """        <div className="lineage-toolbar-right">
          {highlightedIds.size > 0 && ("""
          
    toolbar_replacement = """        <div className="lineage-toolbar-right" style={{ gap: '12px', display: 'flex', alignItems: 'center' }}>
          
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

          {highlightedIds.size > 0 && ("""
    
    content = content.replace(toolbar_target, toolbar_replacement)
    
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
        
    print("Updates applied to Lineage.tsx")

if __name__ == "__main__":
    main()
