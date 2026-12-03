import React, { useState, useRef } from 'react';
import { ChevronDown, ChevronRight, Layers, X, Tag, Plus } from 'lucide-react';
import { NoteItem } from '../../types/note';
import { NoteCluster } from '../../types/preferences';

interface ClusterGroupProps {
  cluster: NoteCluster;
  notes: NoteItem[];
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, label: string) => void;
  renderNote: (note: NoteItem) => React.ReactNode;
}

export const ClusterGroup: React.FC<ClusterGroupProps> = ({
  cluster,
  notes,
  onToggle,
  onDelete,
  onRename,
  renderNote,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editLabel, setEditLabel] = useState(cluster.label);

  const clusterNotes = notes.filter((n) => cluster.noteIds.includes(n.id));

  return (
    <div className="border border-black/10 dark:border-white/10 rounded-xl overflow-hidden mb-2">
      {/* Header */}
      <div
        className="flex items-center gap-2 px-3 py-2 bg-slate-100 dark:bg-neutral-800 cursor-pointer select-none group"
        onClick={() => onToggle(cluster.id)}
      >
        <Layers className="w-3.5 h-3.5 text-purple-500 shrink-0" />

        {isEditing ? (
          <input
            autoFocus
            value={editLabel}
            onChange={(e) => setEditLabel(e.target.value)}
            onBlur={() => { onRename(cluster.id, editLabel); setIsEditing(false); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { onRename(cluster.id, editLabel); setIsEditing(false); } if (e.key === 'Escape') setIsEditing(false); }}
            className="flex-1 bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span
            className="flex-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
            onDoubleClick={(e) => { e.stopPropagation(); setIsEditing(true); }}
          >
            {cluster.label}
          </span>
        )}

        <span className="text-[10px] text-slate-400 font-medium shrink-0">
          {clusterNotes.length} {clusterNotes.length === 1 ? 'note' : 'notes'}
        </span>

        <button
          onClick={(e) => { e.stopPropagation(); onDelete(cluster.id); }}
          className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-slate-400 hover:text-red-500 transition"
          title="Ungroup"
        >
          <X className="w-3 h-3" />
        </button>

        {cluster.isCollapsed ? (
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        )}
      </div>

      {/* Notes */}
      {!cluster.isCollapsed && (
        <div className="divide-y divide-black/5 dark:divide-white/5">
          {clusterNotes.map((note) => renderNote(note))}
          {clusterNotes.length === 0 && (
            <div className="px-4 py-3 text-xs text-slate-400 italic">No notes in this group</div>
          )}
        </div>
      )}
    </div>
  );
};

// ─── Cluster Context Menu ────────────────────────────────────────────────────

interface ClusterContextMenuProps {
  x: number;
  y: number;
  selectedNoteIds: string[];
  notes: NoteItem[];
  existingClusters: NoteCluster[];
  onCreateCluster: (label: string, noteIds: string[]) => void;
  onAddToCluster: (clusterId: string, noteIds: string[]) => void;
  onAutoGroup: (tagOrFolder: string, noteIds: string[]) => void;
  onClose: () => void;
}

export const ClusterContextMenu: React.FC<ClusterContextMenuProps> = ({
  x, y, selectedNoteIds, notes, existingClusters, onCreateCluster, onAddToCluster, onAutoGroup, onClose,
}) => {
  const [showNewInput, setShowNewInput] = useState(false);
  const [newLabel, setNewLabel] = useState('');

  // Find common tags among selected notes
  const selectedNotes = notes.filter((n) => selectedNoteIds.includes(n.id));
  const tagCounts: Record<string, number> = {};
  selectedNotes.forEach((n) => n.tags.forEach((t) => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
  const commonTags = Object.entries(tagCounts)
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([tag]) => tag);

  return (
    <>
      <div className="fixed inset-0 z-[200]" onClick={onClose} />
      <div
        className="fixed z-[201] bg-white dark:bg-[#252525] rounded-xl shadow-xl border border-black/10 dark:border-white/10 py-1 min-w-[200px] animate-in fade-in zoom-in-95 duration-100"
        style={{ top: y, left: Math.min(x, window.innerWidth - 220) }}
      >
        <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wide border-b border-black/5 dark:border-white/5 mb-1">
          {selectedNoteIds.length} note{selectedNoteIds.length !== 1 ? 's' : ''} selected
        </div>

        {/* Create new cluster */}
        {!showNewInput ? (
          <button
            onClick={() => setShowNewInput(true)}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-white/5"
          >
            <Layers className="w-4 h-4 text-purple-500" />
            <span className="text-slate-700 dark:text-slate-300">Group into new cluster…</span>
          </button>
        ) : (
          <div className="px-3 py-2 flex items-center gap-2">
            <input
              autoFocus
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newLabel.trim()) {
                  onCreateCluster(newLabel.trim(), selectedNoteIds);
                  onClose();
                }
                if (e.key === 'Escape') setShowNewInput(false);
              }}
              placeholder="Cluster name…"
              className="flex-1 text-xs border border-purple-400 rounded px-2 py-1 bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
            />
            <button
              onClick={() => { if (newLabel.trim()) { onCreateCluster(newLabel.trim(), selectedNoteIds); onClose(); } }}
              className="px-2 py-1 bg-purple-600 text-white text-xs rounded"
            >
              Go
            </button>
          </div>
        )}

        {/* Add to existing cluster */}
        {existingClusters.length > 0 && (
          <>
            <div className="border-t border-black/5 dark:border-white/5 mt-1 pt-1" />
            <div className="px-3 py-1 text-[10px] text-slate-400">Add to existing cluster</div>
            {existingClusters.slice(0, 4).map((c) => (
              <button
                key={c.id}
                onClick={() => { onAddToCluster(c.id, selectedNoteIds); onClose(); }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5"
              >
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-700 dark:text-slate-300 truncate">{c.label}</span>
              </button>
            ))}
          </>
        )}

        {/* Auto-group by tag */}
        {commonTags.length > 0 && (
          <>
            <div className="border-t border-black/5 dark:border-white/5 mt-1 pt-1" />
            <div className="px-3 py-1 text-[10px] text-slate-400">Auto-group by tag</div>
            {commonTags.map((tag) => (
              <button
                key={tag}
                onClick={() => { onAutoGroup(tag, selectedNoteIds); onClose(); }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5"
              >
                <Tag className="w-3.5 h-3.5 text-blue-500" />
                <span className="text-slate-700 dark:text-slate-300">Group by #{tag}</span>
              </button>
            ))}
          </>
        )}
      </div>
    </>
  );
};
