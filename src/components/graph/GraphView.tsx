import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, Search } from 'lucide-react';
import { NoteItem, Folder } from '../../types/note';

interface GraphNode {
  id: string;
  label: string;
  type: 'folder' | 'note' | 'tag';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  noteId?: string;
  folderId?: string;
}

interface GraphEdge {
  source: string;
  target: string;
}

interface GraphViewProps {
  isOpen: boolean;
  onClose: () => void;
  notes: NoteItem[];
  folders: Folder[];
  onOpenNote: (id: string) => void;
}

function buildGraph(notes: NoteItem[], folders: Folder[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const nodeIds = new Set<string>();
  const addNode = (n: GraphNode) => { if (!nodeIds.has(n.id)) { nodeIds.add(n.id); nodes.push(n); } };

  const W = 800, H = 600;

  // Folder nodes (large)
  folders.forEach((f, i) => {
    const angle = (i / folders.length) * Math.PI * 2;
    addNode({
      id: `folder:${f.id}`,
      label: f.name,
      type: 'folder',
      x: W / 2 + Math.cos(angle) * 220,
      y: H / 2 + Math.sin(angle) * 180,
      vx: 0, vy: 0,
      radius: 36,
      color: f.color || '#8B5CF6',
      folderId: f.id,
    });
  });

  // A dummy "Unfiled" folder node
  addNode({
    id: 'folder:unfiled',
    label: 'Unfiled',
    type: 'folder',
    x: W / 2, y: H / 2,
    vx: 0, vy: 0,
    radius: 30,
    color: '#94A3B8',
  });

  // Note nodes (medium) + tag nodes (small)
  const tagColorMap: Record<string, string> = {};
  const TAG_COLORS = ['#3B82F6','#10B981','#F59E0B','#EC4899','#8B5CF6','#EF4444','#06B6D4'];
  let tagIdx = 0;

  notes
    .filter((n) => !n.isDeleted && !n.isArchived && !n.notebookId)
    .forEach((note) => {
      const angle = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 100;
      const folderNodeId = note.folderId ? `folder:${note.folderId}` : 'folder:unfiled';
      const parentNode = nodes.find((n) => n.id === folderNodeId);
      const cx = parentNode ? parentNode.x : W / 2;
      const cy = parentNode ? parentNode.y : H / 2;

      addNode({
        id: `note:${note.id}`,
        label: note.title || 'Untitled',
        type: 'note',
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        vx: 0, vy: 0,
        radius: 18,
        color: note.color || '#E5A93C',
        noteId: note.id,
      });

      edges.push({ source: folderNodeId, target: `note:${note.id}` });

      // Tag nodes
      note.tags.forEach((tag) => {
        const tagId = `tag:${tag}`;
        if (!tagColorMap[tag]) {
          tagColorMap[tag] = TAG_COLORS[tagIdx % TAG_COLORS.length];
          tagIdx++;
        }
        if (!nodeIds.has(tagId)) {
          addNode({
            id: tagId,
            label: `#${tag}`,
            type: 'tag',
            x: cx + Math.cos(Math.random() * Math.PI * 2) * (dist + 50),
            y: cy + Math.sin(Math.random() * Math.PI * 2) * (dist + 50),
            vx: 0, vy: 0,
            radius: 10,
            color: tagColorMap[tag],
          });
        }
        edges.push({ source: `note:${note.id}`, target: tagId });
      });
    });

  return { nodes, edges };
}

export const GraphView: React.FC<GraphViewProps> = ({ isOpen, onClose, notes, folders, onOpenNote }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const graphRef = useRef<{ nodes: GraphNode[]; edges: GraphEdge[] }>({ nodes: [], edges: [] });
  const isPanning = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });

  // Build graph when data changes
  useEffect(() => {
    if (!isOpen) return;
    graphRef.current = buildGraph(notes, folders);
  }, [isOpen, notes, folders]);

  // Physics simulation + render loop
  const simulate = useCallback(() => {
    const { nodes, edges } = graphRef.current;
    const W = canvasRef.current?.width || 800;
    const H = canvasRef.current?.height || 600;
    const cx = W / 2, cy = H / 2;

    // Forces
    nodes.forEach((n) => {
      // Center gravity
      n.vx += (cx - n.x) * 0.0005;
      n.vy += (cy - n.y) * 0.0005;

      // Repulsion
      nodes.forEach((m) => {
        if (m.id === n.id) return;
        const dx = n.x - m.x, dy = n.y - m.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const minDist = n.radius + m.radius + 20;
        if (dist < minDist * 2) {
          const force = (minDist / dist) * 0.3;
          n.vx += (dx / dist) * force;
          n.vy += (dy / dist) * force;
        }
      });
    });

    // Edge spring attraction
    edges.forEach((edge) => {
      const src = nodes.find((n) => n.id === edge.source);
      const tgt = nodes.find((n) => n.id === edge.target);
      if (!src || !tgt) return;
      const dx = tgt.x - src.x, dy = tgt.y - src.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const idealDist = src.radius + tgt.radius + 60;
      const force = (dist - idealDist) * 0.015;
      const fx = (dx / dist) * force, fy = (dy / dist) * force;
      src.vx += fx; src.vy += fy;
      tgt.vx -= fx; tgt.vy -= fy;
    });

    // Integrate
    nodes.forEach((n) => {
      n.vx *= 0.82; n.vy *= 0.82;
      n.x += n.vx; n.y += n.vy;
      // Clamp to canvas
      n.x = Math.max(n.radius, Math.min(W - n.radius, n.x));
      n.y = Math.max(n.radius, Math.min(H - n.radius, n.y));
    });
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { nodes, edges } = graphRef.current;
    const W = canvas.width, H = canvas.height;
    const fq = filterQuery.toLowerCase();

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // Dark background
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-pan.x / zoom, -pan.y / zoom, W / zoom, H / zoom);

    // Grid dots
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let gx = 0; gx < W / zoom; gx += 40)
      for (let gy = 0; gy < H / zoom; gy += 40) {
        ctx.beginPath();
        ctx.arc((-pan.x / zoom) + gx, (-pan.y / zoom) + gy, 1, 0, Math.PI * 2);
        ctx.fill();
      }

    // Edges
    edges.forEach((edge) => {
      const src = nodes.find((n) => n.id === edge.source);
      const tgt = nodes.find((n) => n.id === edge.target);
      if (!src || !tgt) return;
      const dimmed = fq && !src.label.toLowerCase().includes(fq) && !tgt.label.toLowerCase().includes(fq);
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.strokeStyle = dimmed ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = tgt.type === 'tag' ? 0.5 : 1;
      ctx.stroke();
    });

    // Nodes
    nodes.forEach((node) => {
      const dimmed = fq && !node.label.toLowerCase().includes(fq);
      const isHovered = hoveredNode?.id === node.id;

      // Glow for hovered
      if (isHovered) {
        const glow = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, node.radius * 2.5);
        glow.addColorStop(0, node.color + '55');
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Circle
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = dimmed ? 'rgba(100,116,139,0.3)' : node.color + (isHovered ? 'FF' : 'CC');
      ctx.fill();

      if (!dimmed) {
        ctx.strokeStyle = node.type === 'folder' ? '#FFFFFF44' : node.color + '88';
        ctx.lineWidth = node.type === 'folder' ? 2 : 1;
        ctx.stroke();
      }

      // Label
      if (node.radius >= 14 || isHovered) {
        ctx.fillStyle = dimmed ? 'rgba(100,116,139,0.5)' : '#FFFFFFCC';
        ctx.font = `${node.type === 'folder' ? 'bold ' : ''}${Math.max(9, node.radius * 0.6)}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const maxW = node.radius * 3;
        let label = node.label;
        if (ctx.measureText(label).width > maxW) {
          while (ctx.measureText(label + '…').width > maxW && label.length > 0) label = label.slice(0, -1);
          label += '…';
        }
        ctx.fillText(label, node.x, node.y + node.radius + 10);
      }
    });

    ctx.restore();
  }, [pan, zoom, hoveredNode, filterQuery]);

  // Animation loop
  useEffect(() => {
    if (!isOpen) { cancelAnimationFrame(animRef.current); return; }
    let running = true;
    const loop = () => {
      if (!running) return;
      simulate();
      draw();
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);
    return () => { running = false; cancelAnimationFrame(animRef.current); };
  }, [isOpen, simulate, draw]);

  // Resize canvas to fit
  useEffect(() => {
    if (!isOpen) return;
    const resize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [isOpen]);

  // Mouse interactions
  const getNodeAt = (cx: number, cy: number) => {
    const { nodes } = graphRef.current;
    const wx = (cx - pan.x) / zoom, wy = (cy - pan.y) / zoom;
    return nodes.find((n) => Math.hypot(n.x - wx, n.y - wy) <= n.radius + 4) || null;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;

    if (isPanning.current) {
      setPan((p) => ({ x: p.x + (e.clientX - lastMouse.current.x), y: p.y + (e.clientY - lastMouse.current.y) }));
      lastMouse.current = { x: e.clientX, y: e.clientY };
      return;
    }

    setHoveredNode(getNodeAt(cx, cy));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1 || e.altKey) { // Middle click or Alt to pan
      isPanning.current = true;
      lastMouse.current = { x: e.clientX, y: e.clientY };
    }
  };
  const handleMouseUp = () => { isPanning.current = false; };

  const handleClick = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const node = getNodeAt(e.clientX - rect.left, e.clientY - rect.top);
    if (node?.noteId) { onOpenNote(node.noteId); onClose(); }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.3, Math.min(3, z - e.deltaY * 0.001)));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-[#0F172A]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-white font-bold text-sm">🕸️ Graph View</span>
          <div className="flex items-center gap-1.5 bg-white/10 rounded-lg px-2 py-1">
            <Search className="w-3 h-3 text-white/60" />
            <input
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter nodes…"
              className="bg-transparent text-xs text-white placeholder:text-white/40 focus:outline-none w-32"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Legend */}
          <div className="hidden sm:flex items-center gap-3 text-[10px] text-white/50 mr-2">
            <span className="flex items-center gap-1"><span className="w-4 h-4 rounded-full bg-purple-500 inline-block" /> Folder</span>
            <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> Note</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400 inline-block" /> Tag</span>
          </div>
          <button onClick={() => setZoom((z) => Math.min(3, z + 0.2))} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition">
            <ZoomIn className="w-4 h-4" />
          </button>
          <button onClick={() => setZoom((z) => Math.max(0.3, z - 0.2))} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition">
            <ZoomOut className="w-4 h-4" />
          </button>
          <button onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition">
            <RotateCcw className="w-4 h-4" />
          </button>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-red-500/60 text-white transition">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 relative overflow-hidden">
        <canvas
          ref={canvasRef}
          className="w-full h-full cursor-crosshair"
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onClick={handleClick}
          onWheel={handleWheel}
          style={{ cursor: hoveredNode?.noteId ? 'pointer' : isPanning.current ? 'grabbing' : 'grab' }}
        />
        {/* Tooltip */}
        {hoveredNode && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-white/10 backdrop-blur-md text-white text-xs px-3 py-1.5 rounded-full border border-white/20 pointer-events-none">
            {hoveredNode.label}
            {hoveredNode.noteId && ' — click to open'}
          </div>
        )}
        {/* Hint */}
        <div className="absolute bottom-4 right-4 text-[10px] text-white/30 text-right leading-relaxed">
          Scroll to zoom · Drag to pan<br />Click note to open
        </div>
      </div>
    </div>
  );
};
