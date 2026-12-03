import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X, FileText, BookOpen, CheckSquare, Tag, Users, Hash, Clock } from 'lucide-react';
import { NoteItem, Folder } from '../../types/note';
import { TaskItem, CrmContact } from '../../types/lifeos';

interface SearchResult {
  id: string;
  type: 'note' | 'notebook-page' | 'task' | 'tag' | 'folder' | 'contact';
  title: string;
  subtitle?: string;
  emoji?: string;
  noteId?: string;
}

interface GlobalSearchProps {
  isOpen: boolean;
  onClose: () => void;
  notes: NoteItem[];
  folders: Folder[];
  tasks?: TaskItem[];
  contacts?: CrmContact[];
  onOpenNote: (id: string) => void;
  onOpenFolder: (id: string) => void;
  recentSearches: string[];
  onUpdateRecentSearches: (searches: string[]) => void;
}

function highlightMatch(text: string, query: string): string {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    text.slice(0, idx) +
    '**' +
    text.slice(idx, idx + query.length) +
    '**' +
    text.slice(idx + query.length)
  );
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  note: <FileText className="w-3.5 h-3.5" />,
  'notebook-page': <BookOpen className="w-3.5 h-3.5" />,
  task: <CheckSquare className="w-3.5 h-3.5" />,
  tag: <Tag className="w-3.5 h-3.5" />,
  folder: <Hash className="w-3.5 h-3.5" />,
  contact: <Users className="w-3.5 h-3.5" />,
};

const TYPE_COLORS: Record<string, string> = {
  note: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400',
  'notebook-page': 'text-purple-600 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-400',
  task: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400',
  tag: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400',
  folder: 'text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-400',
  contact: 'text-rose-600 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-400',
};

export const GlobalSearch: React.FC<GlobalSearchProps> = ({
  isOpen,
  onClose,
  notes,
  folders,
  tasks = [],
  contacts = [],
  onOpenNote,
  onOpenFolder,
  recentSearches,
  onUpdateRecentSearches,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setActiveIndex(0);
    }
  }, [isOpen]);

  // Cmd+K / Ctrl+K global shortcut handled outside; Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  const results = useCallback((): SearchResult[] => {
    if (!query.trim()) return [];
    const q = query.toLowerCase().trim();

    const out: SearchResult[] = [];

    // Notes
    notes
      .filter((n) => !n.isDeleted && !n.isArchived && !n.notebookId)
      .forEach((n) => {
        if (
          n.title.toLowerCase().includes(q) ||
          n.blocks.some((b) => b.content.toLowerCase().includes(q)) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        ) {
          const folder = folders.find((f) => f.id === n.folderId);
          out.push({
            id: n.id,
            type: 'note',
            title: n.title || 'Untitled Note',
            subtitle: folder ? `📁 ${folder.name}` : 'All Notes',
            noteId: n.id,
          });
        }
      });

    // Notebook pages
    notes
      .filter((n) => !n.isDeleted && !!n.notebookId)
      .forEach((n) => {
        if (
          n.title.toLowerCase().includes(q) ||
          n.blocks.some((b) => b.content.toLowerCase().includes(q))
        ) {
          out.push({
            id: n.id,
            type: 'notebook-page',
            title: n.title || 'Untitled Page',
            subtitle: 'Notebook',
            noteId: n.id,
          });
        }
      });

    // Folders
    folders
      .filter((f) => f.name.toLowerCase().includes(q))
      .forEach((f) => {
        out.push({
          id: f.id,
          type: 'folder',
          title: f.name,
          subtitle: 'Folder',
        });
      });

    // Tags (collect unique tags)
    const tagSet = new Set<string>();
    notes.forEach((n) => n.tags.forEach((t) => tagSet.add(t)));
    Array.from(tagSet)
      .filter((t) => t.toLowerCase().includes(q))
      .forEach((tag) => {
        out.push({
          id: `tag:${tag}`,
          type: 'tag',
          title: `#${tag}`,
          subtitle: `${notes.filter((n) => n.tags.includes(tag)).length} notes`,
        });
      });

    // Tasks
    tasks
      .filter((t) => t.title.toLowerCase().includes(q))
      .forEach((t) => {
        out.push({
          id: t.id,
          type: 'task',
          title: t.title,
          subtitle: t.priority ? `Priority: ${t.priority}` : 'Task',
        });
      });

    // Contacts
    contacts
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.companyOrRole?.toLowerCase().includes(q) ||
          c.relationship?.toLowerCase().includes(q) ||
          c.notes?.toLowerCase().includes(q)
      )
      .forEach((c) => {
        out.push({
          id: c.id,
          type: 'contact',
          title: c.name,
          subtitle: c.companyOrRole || c.relationship,
        });
      });

    return out.slice(0, 24);
  }, [query, notes, folders, tasks, contacts]);

  const hits = results();

  const handleSelect = (result: SearchResult) => {
    // Update recent searches
    const updated = [query, ...recentSearches.filter((r) => r !== query)].slice(0, 8);
    onUpdateRecentSearches(updated);

    if (result.noteId) {
      onOpenNote(result.noteId);
    } else if (result.type === 'folder') {
      onOpenFolder(result.id);
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, hits.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && hits[activeIndex]) {
      handleSelect(hits[activeIndex]);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[300] flex items-start justify-center pt-[10vh] p-4 bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#1E1E1E] rounded-2xl shadow-2xl border border-black/10 dark:border-white/10 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-black/5 dark:border-white/5">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
            onKeyDown={handleKeyDown}
            placeholder="Search notes, tasks, contacts, tags…"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline text-[10px] border border-black/10 dark:border-white/10 rounded px-1.5 py-0.5 text-slate-400 font-mono">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto py-2">
          {!query && recentSearches.length > 0 && (
            <div>
              <div className="px-4 py-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                <Clock className="w-3 h-3" /> Recent Searches
              </div>
              {recentSearches.map((r, i) => (
                <button
                  key={i}
                  onClick={() => setQuery(r)}
                  className="w-full flex items-center gap-3 px-4 py-2 hover:bg-slate-50 dark:hover:bg-white/5 text-left"
                >
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-sm text-slate-700 dark:text-slate-300">{r}</span>
                </button>
              ))}
            </div>
          )}

          {query && hits.length === 0 && (
            <div className="py-10 text-center text-sm text-slate-400">
              No results for <strong className="text-slate-600 dark:text-slate-300">"{query}"</strong>
            </div>
          )}

          {query && hits.length > 0 && (
            <div>
              {/* Group by type */}
              {(['note', 'notebook-page', 'task', 'folder', 'tag', 'contact'] as const).map((type) => {
                const group = hits.filter((h) => h.type === type);
                if (!group.length) return null;
                const typeLabels: Record<string, string> = {
                  note: 'Notes',
                  'notebook-page': 'Notebook Pages',
                  task: 'Tasks',
                  folder: 'Folders',
                  tag: 'Tags',
                  contact: 'People',
                };
                return (
                  <div key={type}>
                    <div className="px-4 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-widest">
                      {typeLabels[type]}
                    </div>
                    {group.map((result) => {
                      const idx = hits.indexOf(result);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={result.id}
                          onClick={() => handleSelect(result)}
                          onMouseEnter={() => setActiveIndex(idx)}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                            isActive
                              ? 'bg-purple-50 dark:bg-purple-950/40'
                              : 'hover:bg-slate-50 dark:hover:bg-white/5'
                          }`}
                        >
                          <span
                            className={`shrink-0 p-1.5 rounded-lg ${TYPE_COLORS[result.type]}`}
                          >
                            {TYPE_ICONS[result.type]}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {result.title}
                            </div>
                            {result.subtitle && (
                              <div className="text-[11px] text-slate-400 truncate">
                                {result.subtitle}
                              </div>
                            )}
                          </div>
                          {isActive && (
                            <kbd className="text-[10px] border border-black/10 dark:border-white/10 rounded px-1.5 py-0.5 text-slate-400 font-mono shrink-0">
                              ↵
                            </kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer hint */}
        <div className="px-4 py-2 border-t border-black/5 dark:border-white/5 flex items-center gap-4 text-[10px] text-slate-400">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>ESC close</span>
          <span className="ml-auto">
            {hits.length > 0 && `${hits.length} results`}
          </span>
        </div>
      </div>
    </div>
  );
};
