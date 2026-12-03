import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Pin,
  Calendar,
  Tag as TagIcon,
  ArrowUpDown,
  FileText,
  RotateCcw,
  ChevronLeft
} from 'lucide-react';
import { NoteItem, Folder } from '../../types/note';
import { NoteCluster } from '../../types/preferences';
import { ClusterGroup, ClusterContextMenu } from '../common/ClusterGroup';

interface NotesListProps {
  notes: NoteItem[];
  folders: Folder[];
  activeNoteId: string | null;
  onSelectNote: (id: string) => void;
  onCreateNote: () => void;
  onRestoreNote?: (id: string) => void;
  selectedFilter: string; // 'all' | 'pinned' | 'checklists' | 'reminders' | 'archive' | 'trash' | folderId | tag
  onBackToFolders?: () => void;
  clusters?: NoteCluster[];
  onUpdateClusters?: (clusters: NoteCluster[]) => void;
}

export function filterNotes(notes: NoteItem[], selectedFilter: string, searchQuery = ''): NoteItem[] {
  return notes.filter((n) => {
    // Trash filtering
    if (selectedFilter === 'trash') {
      if (!n.isDeleted) return false;
    } else {
      if (n.isDeleted) return false;
    }

    // Exclude archived notes from All Notes view
    if (selectedFilter === 'all' && n.isArchived) return false;

    // Sidebar smart filters
    if (selectedFilter === 'pinned' && !n.isPinned) return false;
    if (selectedFilter === 'archive' && !n.isArchived) return false;
    if (selectedFilter === 'checklists') {
      const hasTasks = n.blocks.some((b) => b.type === 'task');
      if (!hasTasks) return false;
    }
    if (selectedFilter === 'reminders' && !n.reminder) return false;

    // Folder filter
    if (selectedFilter.startsWith('folder:')) {
      const fId = selectedFilter.replace('folder:', '');
      if (n.folderId !== fId) return false;
    }

    // Tag filter
    if (selectedFilter.startsWith('tag:')) {
      const targetTag = selectedFilter.replace('tag:', '').toLowerCase();
      if (!n.tags.some((t) => t.toLowerCase() === targetTag)) return false;
    }

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = n.title.toLowerCase().includes(q);
      const matchTag = n.tags.some((t) => t.toLowerCase().includes(q));
      const matchContent = n.blocks.some((b) => b.content.toLowerCase().includes(q));
      if (!matchTitle && !matchTag && !matchContent) return false;
    }

    return true;
  });
}

export function sortNotes(
  notes: NoteItem[],
  sortBy: 'updated' | 'created' | 'title',
  selectedFilter: string
): NoteItem[] {
  const list = [...notes];
  list.sort((a, b) => {
    // Pinned notes stay on top unless in trash
    if (selectedFilter !== 'trash') {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
    }

    if (sortBy === 'title') {
      return (a.title || '').localeCompare(b.title || '');
    } else if (sortBy === 'created') {
      return b.createdAt - a.createdAt;
    } else {
      return b.updatedAt - a.updatedAt;
    }
  });
  return list;
}

export const NotesList: React.FC<NotesListProps> = ({
  notes,
  folders,
  activeNoteId,
  onSelectNote,
  onCreateNote,
  onRestoreNote,
  selectedFilter,
  onBackToFolders,
  clusters = [],
  onUpdateClusters
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'title'>('updated');
  const [groupBy, setGroupBy] = useState<'date' | 'folder' | 'none'>('date');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; noteIds: string[] } | null>(null);
  const longPressTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Filter notes based on active sidebar selection and search
  const filteredNotes = useMemo(() => {
    return filterNotes(notes, selectedFilter, searchQuery);
  }, [notes, selectedFilter, searchQuery]);

  // Sort notes
  const sortedNotes = useMemo(() => {
    return sortNotes(filteredNotes, sortBy, selectedFilter);
  }, [filteredNotes, sortBy, selectedFilter]);

  // Format date helper (Apple Notes style: Today 4:15 PM, Yesterday, or MM/DD/YY)
  const formatDateSnippet = (timestamp: number) => {
    const d = new Date(timestamp);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) {
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    const isThisYear = d.getFullYear() === now.getFullYear();
    if (isThisYear) {
      return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
    return d.toLocaleDateString([], { month: 'numeric', day: 'numeric', year: '2-digit' });
  };

  return (
    <div className="w-full md:w-80 lg:w-96 flex flex-col h-full border-r border-black/10 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#1C1C1E]">
      {/* Top Search & Actions */}
      <div className="p-3 border-b border-black/5 dark:border-white/5 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {onBackToFolders && (
              <button
                onClick={onBackToFolders}
                className="md:hidden flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold text-xs px-2 py-1 -ml-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition"
                title="Back to Folders"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Folders</span>
              </button>
            )}
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Notes</h2>
          </div>
          <button
            onClick={onCreateNote}
            className="flex items-center gap-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg shadow-sm transition active:scale-95 touch-manipulation"
            title="Create New Note (N)"
          >
            <Plus className="w-3.5 h-3.5" />
            {selectedFilter === 'folder:folder-quick-dump' ? '⚡ Dump Thought' : 'New Note'}
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search all notes, tags, blocks..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-200/60 dark:bg-neutral-800/80 rounded-lg border border-transparent focus:border-amber-400 focus:bg-white dark:focus:bg-neutral-900 focus:outline-none transition placeholder:text-slate-400"
          />
        </div>

        {/* Sort & Group dropdowns */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
          <div className="flex items-center gap-1">
            <ArrowUpDown className="w-3 h-3" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-transparent focus:outline-none font-medium cursor-pointer"
            >
              <option value="updated">Date Modified</option>
              <option value="created">Date Created</option>
              <option value="title">Title</option>
            </select>
          </div>
          <span>{sortedNotes.length} {sortedNotes.length === 1 ? 'note' : 'notes'}</span>
        </div>
      </div>

      {/* Multi-select / Cluster Bar (mobile & PC) */}
      {selectedIds.length > 0 && onUpdateClusters && (
        <div className="px-3 py-2 bg-purple-50 dark:bg-purple-950/40 border-b border-purple-200 dark:border-purple-800 flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-purple-800 dark:text-purple-200">
            {selectedIds.length} selected
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setContextMenu({ x: rect.left, y: rect.bottom + 4, noteIds: selectedIds });
              }}
              className="px-2.5 py-1 rounded-lg bg-purple-600 text-white font-semibold touch-manipulation"
            >
              Cluster / Collapse
            </button>
            <button
              onClick={() => setSelectedIds([])}
              className="px-2 py-1 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/5 touch-manipulation"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Note Cards List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 scrollbar-thin scroll-smooth overscroll-contain [-webkit-overflow-scrolling:touch]">
        {sortedNotes.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center text-slate-400 p-4">
            <FileText className="w-8 h-8 stroke-1 mb-2 text-slate-300" />
            <div className="text-xs font-medium">No notes found</div>
            <div className="text-[11px] mt-1 text-slate-400">Click "+ New Note" to write something</div>
          </div>
        ) : (
          (() => {
            const clusteredIds = new Set(clusters.flatMap((c) => c.noteIds));
            const unclusteredNotes = sortedNotes.filter((n) => !clusteredIds.has(n.id));

            const renderNoteCard = (note: NoteItem) => {
              const isSelected = note.id === activeNoteId;
              const isMultiSelected = selectedIds.includes(note.id);
              const snippet =
                note.blocks.find((b) => b.content.trim().length > 0)?.content || 'No additional text';

              return (
                <div
                  key={note.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (selectedIds.length > 0) {
                      setSelectedIds((prev) =>
                        prev.includes(note.id) ? prev.filter((id) => id !== note.id) : [...prev, note.id]
                      );
                    } else {
                      onSelectNote(note.id);
                    }
                  }}
                  onContextMenu={(e) => {
                    if (!onUpdateClusters) return;
                    e.preventDefault();
                    const ids = selectedIds.includes(note.id) ? selectedIds : [note.id];
                    setContextMenu({ x: e.clientX, y: e.clientY, noteIds: ids });
                  }}
                  onTouchStart={(e) => {
                    if (!onUpdateClusters) return;
                    const touch = e.touches[0];
                    longPressTimer.current = setTimeout(() => {
                      setSelectedIds((prev) => (prev.includes(note.id) ? prev : [...prev, note.id]));
                      setContextMenu({ x: touch.clientX, y: touch.clientY, noteIds: [note.id] });
                    }, 500);
                  }}
                  onTouchEnd={() => {
                    if (longPressTimer.current) {
                      clearTimeout(longPressTimer.current);
                      longPressTimer.current = null;
                    }
                  }}
                  onTouchMove={() => {
                    if (longPressTimer.current) {
                      clearTimeout(longPressTimer.current);
                      longPressTimer.current = null;
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNote(note.id);
                    }
                  }}
                  style={{
                    backgroundColor: isSelected ? undefined : note.color || undefined
                  }}
                  className={`p-3 rounded-xl cursor-pointer transition relative group border touch-manipulation active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
                    isMultiSelected
                      ? 'bg-purple-100/80 dark:bg-purple-950/50 border-purple-400'
                      : isSelected
                      ? 'bg-amber-100/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 shadow-sm'
                      : 'border-black/5 dark:border-white/5 hover:bg-slate-100 dark:hover:bg-neutral-800/60'
                  }`}
                >
                  {/* Note Title & Pin Indicator */}
                  <div className="flex items-start justify-between gap-1 mb-1">
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate flex-1">
                      {note.title || 'Untitled Note'}
                    </h3>
                    {note.isPinned && (
                      <Pin className="w-3.5 h-3.5 text-amber-600 fill-amber-600 shrink-0 mt-0.5" />
                    )}
                  </div>

                  {/* Date & Excerpt */}
                  <div className="flex items-baseline gap-2 text-xs mb-1.5">
                    <span className="font-medium text-slate-500 dark:text-slate-400 shrink-0 text-[11px]">
                      {formatDateSnippet(note.updatedAt)}
                    </span>
                    <p className="text-slate-500 dark:text-slate-400 truncate text-[11px] flex-1">
                      {snippet}
                    </p>
                  </div>

                  {/* Tags, Folder pill, and Trash Countdown/Restore */}
                  <div className="flex items-center justify-between gap-1 flex-wrap mt-1">
                    <div className="flex items-center gap-1 flex-wrap">
                      {note.folderId && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 text-slate-600 dark:text-slate-300 font-medium">
                          {folders.find((f) => f.id === note.folderId)?.name || 'Folder'}
                        </span>
                      )}
                      {note.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200/50"
                        >
                          #{tag}
                        </span>
                      ))}
                      {note.tags.length > 3 && (
                        <span className="text-[10px] text-slate-400">+{note.tags.length - 3}</span>
                      )}
                    </div>

                    {note.isDeleted && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-red-600 dark:text-red-400 font-semibold bg-red-50 dark:bg-red-950/50 px-1.5 py-0.5 rounded">
                          {Math.max(0, 30 - Math.floor((Date.now() - (note.deletedAt || note.updatedAt)) / (1000 * 60 * 60 * 24)))}d left
                        </span>
                        {onRestoreNote && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onRestoreNote(note.id);
                            }}
                            className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 hover:text-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 px-1.5 py-0.5 rounded transition"
                            title="Restore note"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            Restore
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <>
                {clusters.map((cluster) => {
                  const visibleInCluster = sortedNotes.filter((n) => cluster.noteIds.includes(n.id));
                  if (visibleInCluster.length === 0) return null;
                  return (
                    <ClusterGroup
                      key={cluster.id}
                      cluster={cluster}
                      notes={visibleInCluster}
                      onToggle={(id) =>
                        onUpdateClusters?.(
                          clusters.map((c) => (c.id === id ? { ...c, isCollapsed: !c.isCollapsed } : c))
                        )
                      }
                      onDelete={(id) => onUpdateClusters?.(clusters.filter((c) => c.id !== id))}
                      onRename={(id, label) =>
                        onUpdateClusters?.(clusters.map((c) => (c.id === id ? { ...c, label } : c)))
                      }
                      renderNote={renderNoteCard}
                    />
                  );
                })}
                {unclusteredNotes.map(renderNoteCard)}
              </>
            );
          })()
        )}
      </div>

      {/* Cluster Context Menu */}
      {contextMenu && onUpdateClusters && (
        <ClusterContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          selectedNoteIds={contextMenu.noteIds}
          notes={sortedNotes}
          existingClusters={clusters}
          onCreateCluster={(label, noteIds) => {
            const newCluster: NoteCluster = {
              id: `cluster-${Date.now()}`,
              label,
              noteIds,
              isCollapsed: false,
              createdAt: Date.now()
            };
            onUpdateClusters([...clusters, newCluster]);
            setSelectedIds([]);
          }}
          onAddToCluster={(clusterId, noteIds) => {
            onUpdateClusters(
              clusters.map((c) =>
                c.id === clusterId
                  ? { ...c, noteIds: Array.from(new Set([...c.noteIds, ...noteIds])) }
                  : c
              )
            );
            setSelectedIds([]);
          }}
          onAutoGroup={(tag, noteIds) => {
            const matchingIds = sortedNotes
              .filter((n) => n.tags.includes(tag) || noteIds.includes(n.id))
              .map((n) => n.id);
            const newCluster: NoteCluster = {
              id: `cluster-${Date.now()}`,
              label: `#${tag}`,
              noteIds: matchingIds,
              isCollapsed: false,
              createdAt: Date.now()
            };
            onUpdateClusters([...clusters, newCluster]);
            setSelectedIds([]);
          }}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
};
