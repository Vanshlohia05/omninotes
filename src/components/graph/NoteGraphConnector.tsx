import React, { useState, useMemo, useRef } from 'react';
import { X, Plus, Link2, Unlink, ExternalLink, Search, Maximize2, Minimize2 } from 'lucide-react';
import { NoteItem } from '../../types/note';

interface NoteGraphConnectorProps {
  activeNote: NoteItem;
  allNotes: NoteItem[];
  onConnect: (sourceId: string, targetId: string) => void;
  onDisconnect: (sourceId: string, targetId: string) => void;
  onOpenNote: (noteId: string) => void;
  /** When true, renders as a standalone modal; when false, renders as an inline scrollable/resizable square box ("Canvas to Notes") */
  isModal?: boolean;
  onClose?: () => void;
}

interface SearchHit {
  note: NoteItem;
  matchedHeading?: string;
}

export const NoteGraphConnector: React.FC<NoteGraphConnectorProps> = ({
  activeNote,
  allNotes,
  onConnect,
  onDisconnect,
  onOpenNote,
  isModal = false,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [nodeMenu, setNodeMenu] = useState<{ x: number; y: number; noteId: string; title: string } | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connectedIds = activeNote.connectedNoteIds || [];

  // Collect all connected notes + 2nd-degree connections so all linked notes show the shared graph
  const graphNotes = useMemo(() => {
    const map = new Map<string, NoteItem>();
    map.set(activeNote.id, activeNote);
    const queue = [...connectedIds];
    while (queue.length > 0 && map.size < 30) {
      const id = queue.shift()!;
      if (map.has(id)) continue;
      const found = allNotes.find((n) => n.id === id && !n.isDeleted);
      if (found) {
        map.set(found.id, found);
        (found.connectedNoteIds || []).forEach((cid) => {
          if (!map.has(cid)) queue.push(cid);
        });
      }
    }
    return Array.from(map.values());
  }, [activeNote, allNotes, connectedIds]);

  // Search notes by page title OR any heading (h1/h2/h3/h4) inside the note's blocks
  const searchHits = useMemo<SearchHit[]>(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const hits: SearchHit[] = [];
    for (const n of allNotes) {
      if (n.isDeleted || n.id === activeNote.id) continue;
      const titleMatch = (n.title || '').toLowerCase().includes(q);
      const headingBlock = n.blocks.find(
        (b) => ['h1', 'h2', 'h3', 'h4'].includes(b.type) && b.content.toLowerCase().includes(q)
      );
      if (titleMatch || headingBlock) {
        hits.push({
          note: n,
          matchedHeading: !titleMatch && headingBlock ? headingBlock.content : undefined,
        });
      }
      if (hits.length >= 12) break;
    }
    return hits;
  }, [search, allNotes, activeNote.id]);

  // Simple circular/radial layout around the active note (no math needed for user)
  const layout = useMemo(() => {
    const W = 560;
    const H = 360;
    const cx = W / 2;
    const cy = H / 2;
    const others = graphNotes.filter((n) => n.id !== activeNote.id);
    const positions = new Map<string, { x: number; y: number }>();
    positions.set(activeNote.id, { x: cx, y: cy });

    others.forEach((n, idx) => {
      const angle = (idx / Math.max(others.length, 1)) * Math.PI * 2 - Math.PI / 2;
      const ring = idx < 8 ? 115 : 165;
      positions.set(n.id, {
        x: cx + Math.cos(angle) * ring,
        y: cy + Math.sin(angle) * ring * 0.78,
      });
    });

    return { W, H, positions };
  }, [graphNotes, activeNote.id]);

  // Unique edges among graphNotes
  const edges = useMemo(() => {
    const seen = new Set<string>();
    const list: { from: string; to: string }[] = [];
    graphNotes.forEach((n) => {
      (n.connectedNoteIds || []).forEach((tid) => {
        if (!layout.positions.has(tid)) return;
        const key = [n.id, tid].sort().join('::');
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ from: n.id, to: tid });
        }
      });
    });
    return list;
  }, [graphNotes, layout]);

  const content = (
    <div
      className={`flex flex-col bg-white dark:bg-[#1E1E1E] text-slate-800 dark:text-slate-100 rounded-2xl border border-black/10 dark:border-white/10 shadow-sm overflow-hidden ${
        isModal
          ? 'w-full max-w-2xl h-[75vh] shadow-2xl'
          : isExpanded
          ? 'w-full h-[460px] resize overflow-auto'
          : 'w-full max-w-md h-[320px] resize overflow-auto'
      }`}
    >
      {/* Header + Type-to-connect search */}
      <div className="p-2.5 border-b border-black/5 dark:border-white/10 flex flex-col gap-2 bg-[#FAFAFA] dark:bg-[#252526] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
            <Link2 className="w-3.5 h-3.5" />
            <span>Note Graph ({graphNotes.length} connected)</span>
          </div>
          <div className="flex items-center gap-1">
            {!isModal && (
              <button
                onClick={() => setIsExpanded((v) => !v)}
                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white transition"
                title={isExpanded ? 'Smaller box' : 'Larger box'}
              >
                {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white transition"
                title="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Search input: type 1+ letter to connect any note or heading */}
        <div className="relative">
          <div className="flex items-center gap-1.5 bg-black/5 dark:bg-white/10 rounded-lg px-2.5 py-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type a letter to connect a note or heading…"
              className="flex-1 bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {search && (
              <button onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {searchHits.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white dark:bg-[#252526] border border-black/10 dark:border-white/15 rounded-xl shadow-xl max-h-48 overflow-y-auto divide-y divide-black/5 dark:divide-white/5">
              {searchHits.map(({ note, matchedHeading }) => {
                const already = connectedIds.includes(note.id);
                return (
                  <button
                    key={note.id}
                    onClick={() => {
                      if (already) onDisconnect(activeNote.id, note.id);
                      else onConnect(activeNote.id, note.id);
                      setSearch('');
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/10 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {note.title || 'Untitled'}
                      </div>
                      {matchedHeading && (
                        <div className="text-[10px] text-amber-600 dark:text-amber-400 truncate">
                          Heading: {matchedHeading}
                        </div>
                      )}
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                        already ? 'bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-300' : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {already ? 'Disconnect' : '+ Connect'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Graph Canvas */}
      <div className="flex-1 overflow-auto relative bg-[#FBFBFB] dark:bg-[#161618]">
        <svg width={layout.W} height={layout.H} className="block mx-auto">
          {/* Edges */}
          {edges.map((e) => {
            const p1 = layout.positions.get(e.from);
            const p2 = layout.positions.get(e.to);
            if (!p1 || !p2) return null;
            return (
              <line
                key={`${e.from}-${e.to}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="rgba(217,119,6,0.35)"
                strokeWidth={2}
              />
            );
          })}

          {/* Nodes */}
          {graphNotes.map((n) => {
            const pos = layout.positions.get(n.id);
            if (!pos) return null;
            const isMain = n.id === activeNote.id;
            const label = (n.title || 'Untitled').slice(0, 16);
            return (
              <g
                key={n.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                className="cursor-pointer"
                onClick={() => {
                  if (!isMain) onOpenNote(n.id);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setNodeMenu({ x: e.clientX, y: e.clientY, noteId: n.id, title: n.title || 'Untitled' });
                }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  longPressTimer.current = setTimeout(() => {
                    setNodeMenu({ x: t.clientX, y: t.clientY, noteId: n.id, title: n.title || 'Untitled' });
                  }, 500);
                }}
                onTouchEnd={() => {
                  if (longPressTimer.current) {
                    clearTimeout(longPressTimer.current);
                    longPressTimer.current = null;
                  }
                }}
              >
                <circle
                  r={isMain ? 24 : 17}
                  fill={isMain ? '#D97706' : '#8B5CF6'}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
                <text
                  y={isMain ? 38 : 30}
                  textAnchor="middle"
                  fill="currentColor"
                  className="text-slate-700 dark:text-slate-200"
                  fontSize={isMain ? 11 : 10}
                  fontWeight={isMain ? 'bold' : 'normal'}
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>

        {graphNotes.length === 1 && (
          <div className="absolute bottom-3 left-0 right-0 text-center text-[11px] text-slate-400 pointer-events-none px-4">
            Type above to connect notes or headings. Right-click (PC) or hold (mobile) any node to edit.
          </div>
        )}
      </div>

      {/* Node Context Menu (Right-click PC / Long-press Mobile) */}
      {nodeMenu && (
        <>
          <div className="fixed inset-0 z-[250]" onClick={() => setNodeMenu(null)} />
          <div
            className="fixed z-[251] bg-slate-800 border border-white/15 rounded-xl shadow-2xl py-1 min-w-[170px] text-xs"
            style={{ top: nodeMenu.y, left: Math.min(nodeMenu.x, window.innerWidth - 190) }}
          >
            <div className="px-3 py-1.5 text-[10px] font-semibold text-slate-400 border-b border-white/10 truncate">
              {nodeMenu.title}
            </div>
            <button
              onClick={() => {
                onOpenNote(nodeMenu.noteId);
                setNodeMenu(null);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-white/10 text-left text-white"
            >
              <ExternalLink className="w-3.5 h-3.5 text-purple-400" />
              <span>Open &amp; Edit Note</span>
            </button>
            {nodeMenu.noteId !== activeNote.id && (
              <button
                onClick={() => {
                  onDisconnect(activeNote.id, nodeMenu.noteId);
                  setNodeMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-white/10 text-left text-red-400"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-[220] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
        <div onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl">
          {content}
        </div>
      </div>
    );
  }

  return content;
};
