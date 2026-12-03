import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Book,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Menu,
  Undo2,
  Redo2,
  Plus,
  History,
  Grid,
  AlignJustify,
  FileText,
  Sparkles,
  Columns,
  List,
  Edit3,
  Calendar,
  Clock,
  Layers,
  ArrowRight,
  Palette
} from 'lucide-react';
import { JournalBook, JournalPage, PaperRuling, JournalViewMode } from '../../types/lifeos';
import { BlockEditor } from '../editor/BlockEditor';
import { InfiniteCanvas } from '../canvas/InfiniteCanvas';
import { NoteItem, BlockItem as BlockItemType } from '../../types/note';
import { dbService } from '../../services/indexedDb';

interface JournalViewProps {
  journal?: JournalBook;
  allJournals?: JournalBook[];
  onSelectJournal: (id: string) => void;
  onUpdateJournal: (updated: JournalBook) => void;
  onBackToNotes?: () => void;
  onOpenSidebar?: () => void;
}

export interface JournalUndoRedoState {
  undoStack: JournalBook[];
  redoStack: JournalBook[];
}

export const MAX_JOURNAL_UNDO_STACK = 50;
const JOURNAL_HISTORY_LS_PREFIX = 'omninotes:journal-undo-redo:';
const JOURNAL_HISTORY_IDB_PREFIX = 'journal-undo-redo-';
const journalUndoRedoMemoryCache = new Map<string, JournalUndoRedoState>();

export function clampPageIndex(index: number, pageCount: number): number {
  if (!Number.isFinite(index) || pageCount <= 0) return 0;
  return Math.min(Math.max(0, Math.trunc(index)), pageCount - 1);
}

function cloneJournalSnapshot(journal: JournalBook): JournalBook {
  return JSON.parse(JSON.stringify(journal));
}

function normalizeUndoRedoState(raw: unknown): JournalUndoRedoState {
  if (!raw || typeof raw !== 'object') {
    return { undoStack: [], redoStack: [] };
  }
  const obj = raw as { undoStack?: unknown; redoStack?: unknown };
  return {
    undoStack: Array.isArray(obj.undoStack) ? (obj.undoStack as JournalBook[]).slice(0, MAX_JOURNAL_UNDO_STACK) : [],
    redoStack: Array.isArray(obj.redoStack) ? (obj.redoStack as JournalBook[]).slice(0, MAX_JOURNAL_UNDO_STACK) : []
  };
}

function getStorageSafe(): Storage | undefined {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function readCachedHistorySync(journalId: string): JournalUndoRedoState {
  const cached = journalUndoRedoMemoryCache.get(journalId);
  if (cached) return cached;

  const ls = getStorageSafe();
  if (ls) {
    try {
      const raw = ls.getItem(JOURNAL_HISTORY_LS_PREFIX + journalId);
      if (raw) {
        const normalized = normalizeUndoRedoState(JSON.parse(raw));
        journalUndoRedoMemoryCache.set(journalId, normalized);
        return normalized;
      }
    } catch {
      // Ignore corrupt or restricted localStorage
    }
  }
  return { undoStack: [], redoStack: [] };
}

function persistCachedHistory(journalId: string, state: JournalUndoRedoState): void {
  journalUndoRedoMemoryCache.set(journalId, state);

  const ls = getStorageSafe();
  if (ls) {
    try {
      ls.setItem(JOURNAL_HISTORY_LS_PREFIX + journalId, JSON.stringify(state));
    } catch {
      // Ignore QuotaExceededError or restricted storage
    }
  }

  if (typeof indexedDB !== 'undefined') {
    dbService.saveSetting(JOURNAL_HISTORY_IDB_PREFIX + journalId, state).catch(() => {});
  }
}

export function clearJournalUndoRedoCache(journalIds?: string | string[]): void {
  const ls = getStorageSafe();
  if (journalIds !== undefined) {
    const ids = Array.isArray(journalIds) ? journalIds : [journalIds];
    for (const id of ids) {
      journalUndoRedoMemoryCache.delete(id);
      if (ls) {
        try {
          ls.removeItem(JOURNAL_HISTORY_LS_PREFIX + id);
        } catch {
          // Ignore storage error
        }
      }
      if (typeof indexedDB !== 'undefined') {
        dbService
          .saveSetting(JOURNAL_HISTORY_IDB_PREFIX + id, { undoStack: [], redoStack: [] })
          .catch(() => {});
      }
    }
    return;
  }

  const discoveredIds = new Set<string>(journalUndoRedoMemoryCache.keys());
  journalUndoRedoMemoryCache.clear();

  if (ls) {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < ls.length; i++) {
        const key = ls.key(i);
        if (key && key.startsWith(JOURNAL_HISTORY_LS_PREFIX)) {
          keysToRemove.push(key);
          discoveredIds.add(key.slice(JOURNAL_HISTORY_LS_PREFIX.length));
        }
      }
      for (const key of keysToRemove) {
        ls.removeItem(key);
      }
    } catch {
      // Ignore storage error
    }
  }

  if (typeof indexedDB !== 'undefined') {
    for (const id of discoveredIds) {
      dbService
        .saveSetting(JOURNAL_HISTORY_IDB_PREFIX + id, { undoStack: [], redoStack: [] })
        .catch(() => {});
    }
  }
}

export function pushJournalHistory(
  state: JournalUndoRedoState,
  previousJournal: JournalBook,
  maxEntries = MAX_JOURNAL_UNDO_STACK
): JournalUndoRedoState {
  return {
    undoStack: [cloneJournalSnapshot(previousJournal), ...state.undoStack].slice(0, maxEntries),
    redoStack: []
  };
}

export function applyJournalUndo(
  state: JournalUndoRedoState,
  currentJournal: JournalBook
): { nextJournal: JournalBook; nextState: JournalUndoRedoState } | null {
  if (state.undoStack.length === 0) return null;
  const [previousJournal, ...restUndo] = state.undoStack;
  return {
    nextJournal: { ...cloneJournalSnapshot(previousJournal), updatedAt: Date.now() },
    nextState: {
      undoStack: restUndo,
      redoStack: [cloneJournalSnapshot(currentJournal), ...state.redoStack].slice(0, MAX_JOURNAL_UNDO_STACK)
    }
  };
}

export function applyJournalRedo(
  state: JournalUndoRedoState,
  currentJournal: JournalBook
): { nextJournal: JournalBook; nextState: JournalUndoRedoState } | null {
  if (state.redoStack.length === 0) return null;
  const [nextSnapshot, ...restRedo] = state.redoStack;
  return {
    nextJournal: { ...cloneJournalSnapshot(nextSnapshot), updatedAt: Date.now() },
    nextState: {
      undoStack: [cloneJournalSnapshot(currentJournal), ...state.undoStack].slice(0, MAX_JOURNAL_UNDO_STACK),
      redoStack: restRedo
    }
  };
}

const TEMPLATES: { name: string; icon: string; title: string; blocks: BlockItemType[] }[] = [
  {
    name: 'Gratitude Log',
    icon: '🙏',
    title: 'Daily Gratitude Log',
    blocks: [
      { id: 'b-1', type: 'h2', content: 'Three Things I Am Grateful For' },
      { id: 'b-2', type: 'bullet', content: '1. ' },
      { id: 'b-3', type: 'bullet', content: '2. ' },
      { id: 'b-4', type: 'bullet', content: '3. ' },
      { id: 'b-5', type: 'h3', content: 'What Made Today Great?' },
      { id: 'b-6', type: 'paragraph', content: '' }
    ]
  },
  {
    name: 'Bullet Journal (BuJo)',
    icon: '🎯',
    title: 'Daily Rapid Log (BuJo)',
    blocks: [
      { id: 'b-1', type: 'h2', content: 'Daily Log & Priorities' },
      { id: 'b-2', type: 'task', content: 'Top urgent task', checked: false },
      { id: 'b-3', type: 'task', content: 'Secondary milestone', checked: false },
      { id: 'b-4', type: 'bullet', content: 'Event / Meeting note' },
      { id: 'b-5', type: 'paragraph', content: '- Rapid observation or insight' }
    ]
  },
  {
    name: 'Shadow Work',
    icon: '🌒',
    title: 'Shadow Work & Introspection',
    blocks: [
      { id: 'b-1', type: 'h2', content: 'Trigger & Emotional Inquest' },
      { id: 'b-2', type: 'quote', content: '"What is triggering me right now, and what old belief does this touch?"' },
      { id: 'b-3', type: 'paragraph', content: 'Describe the trigger neutrally...' },
      { id: 'b-4', type: 'h3', content: 'Underlying Need / Realization' },
      { id: 'b-5', type: 'paragraph', content: '' }
    ]
  },
  {
    name: 'Decision Journal',
    icon: '⚖️',
    title: 'Decision Record & Reasoning',
    blocks: [
      { id: 'b-1', type: 'h2', content: 'Decision Context & Options' },
      { id: 'b-2', type: 'paragraph', content: 'What choice is being made and why now?' },
      { id: 'b-3', type: 'h3', content: 'Expected Outcome in 6 Months' },
      { id: 'b-4', type: 'paragraph', content: '' },
      { id: 'b-5', type: 'h3', content: 'Worst Case & Mitigation' },
      { id: 'b-6', type: 'paragraph', content: '' }
    ]
  },
  {
    name: 'WOOP Method',
    icon: '🌟',
    title: 'WOOP: Wish, Outcome, Obstacle, Plan',
    blocks: [
      { id: 'b-1', type: 'h2', content: 'Wish (Goal)' },
      { id: 'b-2', type: 'paragraph', content: '' },
      { id: 'b-3', type: 'h2', content: 'Outcome (Best Result)' },
      { id: 'b-4', type: 'paragraph', content: '' },
      { id: 'b-5', type: 'h2', content: 'Obstacle (Internal Friction)' },
      { id: 'b-6', type: 'paragraph', content: '' },
      { id: 'b-7', type: 'h2', content: 'Plan (If Obstacle, Then Action)' },
      { id: 'b-8', type: 'paragraph', content: 'If [Obstacle], then I will [Action].' }
    ]
  },
  {
    name: 'Ikigai Mapping',
    icon: '🌸',
    title: 'Ikigai: Reason for Being',
    blocks: [
      { id: 'b-1', type: 'h2', content: '1. What You Love (Passion)' },
      { id: 'b-2', type: 'bullet', content: '' },
      { id: 'b-3', type: 'h2', content: '2. What You Are Good At (Profession)' },
      { id: 'b-4', type: 'bullet', content: '' },
      { id: 'b-5', type: 'h2', content: '3. What The World Needs (Mission)' },
      { id: 'b-6', type: 'bullet', content: '' },
      { id: 'b-7', type: 'h2', content: '4. What You Can Be Paid For (Vocation)' },
      { id: 'b-8', type: 'bullet', content: '' }
    ]
  },
  {
    name: '75 Hard / Sprint Challenge',
    icon: '💪',
    title: 'Sprint Challenge Daily Checklist',
    blocks: [
      { id: 'b-1', type: 'h2', content: 'Daily Non-Negotiables' },
      { id: 'b-2', type: 'task', content: '45-min workout', checked: false },
      { id: 'b-3', type: 'task', content: 'Drink 1 gallon of water', checked: false },
      { id: 'b-4', type: 'task', content: 'Read 10 pages of non-fiction', checked: false },
      { id: 'b-5', type: 'task', content: 'Strict nutrition / zero cheat meal', checked: false },
      { id: 'b-6', type: 'task', content: 'Progress photo / daily accountability', checked: false }
    ]
  },
  {
    name: 'Warren Buffett 5/25 Rule',
    icon: '🎯',
    title: 'Warren Buffett 5/25 Rule',
    blocks: [
      { id: 'b-1', type: 'h2', content: 'Top 5 Focus Goals (Pursue Aggressively)' },
      { id: 'b-2', type: 'number', content: '1. ' },
      { id: 'b-3', type: 'number', content: '2. ' },
      { id: 'b-4', type: 'number', content: '3. ' },
      { id: 'b-5', type: 'number', content: '4. ' },
      { id: 'b-6', type: 'number', content: '5. ' },
      { id: 'b-7', type: 'h2', content: 'The 20 "Avoid at All Costs" Distractions' },
      { id: 'b-8', type: 'bullet', content: 'List remaining 20 goals here to consciously avoid...' }
    ]
  }
];

export const JournalView: React.FC<JournalViewProps> = ({
  journal,
  allJournals = [],
  onSelectJournal,
  onUpdateJournal,
  onBackToNotes,
  onOpenSidebar
}) => {
  const [activePageIndex, setActivePageIndex] = useState(() =>
    clampPageIndex((journal?.activePageNumber || 1) - 1, journal?.pages?.length || 0)
  );
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyState, setHistoryState] = useState<JournalUndoRedoState>(() =>
    journal?.id ? readCachedHistorySync(journal.id) : { undoStack: [], redoStack: [] }
  );

  const journalRef = useRef<JournalBook | undefined>(journal);
  journalRef.current = journal;
  const historyStateRef = useRef<JournalUndoRedoState>(historyState);
  historyStateRef.current = historyState;
  const mutationVersionRef = useRef(0);

  const pages = journal?.pages || [];
  const safePageIndex = clampPageIndex(activePageIndex, pages.length);
  const currentPage = pages.length > 0 ? pages[safePageIndex] : undefined;

  // Reset activePageIndex and load undo/redo cache when switching journals
  useEffect(() => {
    const current = journalRef.current;
    setActivePageIndex(
      clampPageIndex((current?.activePageNumber || 1) - 1, current?.pages?.length || 0)
    );
    setIsTemplateMenuOpen(false);

    if (!journal?.id) {
      const empty: JournalUndoRedoState = { undoStack: [], redoStack: [] };
      historyStateRef.current = empty;
      setHistoryState(empty);
      return;
    }

    const targetId = journal.id;
    const versionAtLoad = mutationVersionRef.current;
    const syncState = readCachedHistorySync(targetId);
    historyStateRef.current = syncState;
    setHistoryState(syncState);

    if (typeof indexedDB === 'undefined') return;

    let cancelled = false;
    dbService
      .getSetting<JournalUndoRedoState | null>(JOURNAL_HISTORY_IDB_PREFIX + targetId, null)
      .then((stored) => {
        if (
          cancelled ||
          journalRef.current?.id !== targetId ||
          mutationVersionRef.current !== versionAtLoad ||
          !stored
        ) {
          return;
        }
        const normalized = normalizeUndoRedoState(stored);
        const hasStoredEntries =
          normalized.undoStack.length > 0 || normalized.redoStack.length > 0;
        const isSyncEmpty =
          syncState.undoStack.length === 0 && syncState.redoStack.length === 0;
        if (hasStoredEntries || isSyncEmpty) {
          journalUndoRedoMemoryCache.set(targetId, normalized);
          historyStateRef.current = normalized;
          setHistoryState(normalized);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [journal?.id]);

  // Clamp activePageIndex if pages shrink or index goes out of bounds
  useEffect(() => {
    const clamped = clampPageIndex(activePageIndex, pages.length);
    if (clamped !== activePageIndex) {
      setActivePageIndex(clamped);
    }
  }, [pages.length, activePageIndex]);

  // Auto-generate Page 1 Table of Contents
  const tableOfContentsItems = useMemo(() => {
    return pages.slice(1).map((p, idx) => ({
      pageIndex: idx + 1,
      pageNumber: p.pageNumber || idx + 2,
      title: p.title || `Entry ${idx + 2}`,
      date: p.date,
      preview: p.blocks?.[0]?.content?.slice(0, 60) || 'No content yet...'
    }));
  }, [pages]);

  const commitJournalChange = useCallback(
    (nextJournal: JournalBook) => {
      const current = journalRef.current;
      if (!current) return;
      mutationVersionRef.current += 1;
      const nextHistory = pushJournalHistory(historyStateRef.current, current);
      historyStateRef.current = nextHistory;
      setHistoryState(nextHistory);
      persistCachedHistory(current.id, nextHistory);
      onUpdateJournal({ ...nextJournal, updatedAt: Date.now() });
    },
    [onUpdateJournal]
  );

  const handleUndo = useCallback(() => {
    const current = journalRef.current;
    if (!current) return;
    const result = applyJournalUndo(historyStateRef.current, current);
    if (!result) return;
    mutationVersionRef.current += 1;
    historyStateRef.current = result.nextState;
    setHistoryState(result.nextState);
    persistCachedHistory(current.id, result.nextState);
    setActivePageIndex(
      clampPageIndex(
        (result.nextJournal.activePageNumber || 1) - 1,
        result.nextJournal.pages?.length || 0
      )
    );
    onUpdateJournal(result.nextJournal);
  }, [onUpdateJournal]);

  const handleRedo = useCallback(() => {
    const current = journalRef.current;
    if (!current) return;
    const result = applyJournalRedo(historyStateRef.current, current);
    if (!result) return;
    mutationVersionRef.current += 1;
    historyStateRef.current = result.nextState;
    setHistoryState(result.nextState);
    persistCachedHistory(current.id, result.nextState);
    setActivePageIndex(
      clampPageIndex(
        (result.nextJournal.activePageNumber || 1) - 1,
        result.nextJournal.pages?.length || 0
      )
    );
    onUpdateJournal(result.nextJournal);
  }, [onUpdateJournal]);

  // Journal keyboard undo/redo shortcuts (skipping editable inputs)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        !target ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable ||
        !!target.closest?.('[contenteditable="true"]');

      if (isEditable) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          handleUndo();
        } else if ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) {
          e.preventDefault();
          e.stopPropagation();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  const handlePageSelect = (pageIndex: number) => {
    if (!journal) return;
    const clamped = clampPageIndex(pageIndex, pages.length);
    setActivePageIndex(clamped);
    onUpdateJournal({
      ...journal,
      activePageNumber: clamped + 1,
      updatedAt: Date.now()
    });
  };

  const handleNextPage = () => {
    if (safePageIndex < pages.length - 1) {
      handlePageSelect(safePageIndex + 1);
    }
  };

  const handlePrevPage = () => {
    if (safePageIndex > 0) {
      handlePageSelect(safePageIndex - 1);
    }
  };

  const handleAddNewPage = (templateBlocks?: BlockItemType[], templateTitle?: string) => {
    if (!journal) return;
    const now = Date.now();
    const nextNum = pages.length + 1;
    const today = new Date(now).toISOString().split('T')[0];
    const clonedBlocks: BlockItemType[] = templateBlocks
      ? templateBlocks.map((b, idx) => ({
          ...JSON.parse(JSON.stringify(b)),
          id: `b-${now}-${idx}`
        }))
      : [
          { id: `b-${now}-1`, type: 'h2', content: templateTitle || `Entry ${nextNum}` },
          { id: `b-${now}-2`, type: 'paragraph', content: '' }
        ];

    const newPage: JournalPage = {
      id: `jpage-${now}`,
      journalId: journal.id,
      pageNumber: nextNum,
      title: templateTitle || `Journal Entry ${nextNum}`,
      date: today,
      paperRuling: journal.defaultRuling || 'ruled',
      blocks: clonedBlocks,
      createdAt: now,
      updatedAt: now
    };

    const updatedPages = [...pages, newPage];
    commitJournalChange({
      ...journal,
      pages: updatedPages,
      activePageNumber: nextNum
    });
    setActivePageIndex(updatedPages.length - 1);
    setIsTemplateMenuOpen(false);
  };

  const handleUpdateCurrentPage = (updatedBlocks: BlockItemType[]) => {
    if (!journal || !currentPage) return;
    const now = Date.now();
    const updatedPage: JournalPage = {
      ...currentPage,
      blocks: updatedBlocks,
      updatedAt: now
    };

    const updatedPages = [...pages];
    updatedPages[safePageIndex] = updatedPage;

    // Record history snapshot
    const historyItem = {
      timestamp: now,
      pageNumber: currentPage.pageNumber,
      title: currentPage.title,
      preview: updatedBlocks[0]?.content?.slice(0, 50) || ''
    };

    const updatedHistory = [historyItem, ...(journal.history || []).slice(0, 20)];

    commitJournalChange({
      ...journal,
      pages: updatedPages,
      history: updatedHistory
    });
  };

  const handleToggleRuling = (ruling: PaperRuling) => {
    if (!journal || !currentPage) return;
    const updatedPage: JournalPage = {
      ...currentPage,
      paperRuling: ruling,
      updatedAt: Date.now()
    };
    const updatedPages = [...pages];
    updatedPages[safePageIndex] = updatedPage;
    commitJournalChange({
      ...journal,
      pages: updatedPages,
      defaultRuling: ruling
    });
  };

  const handleSwitchViewMode = (mode: JournalViewMode) => {
    if (!journal) return;
    onUpdateJournal({
      ...journal,
      viewMode: mode,
      updatedAt: Date.now()
    });
  };

  // Turn currentPage into mock NoteItem for BlockEditor reuse
  const currentNoteAdapter: NoteItem = useMemo(() => {
    return {
      id: currentPage?.id || 'empty-page',
      title: currentPage?.title || 'Journal Page',
      isPinned: false,
      isArchived: false,
      isDeleted: false,
      tags: [],
      fontFamily: 'serif',
      fontSize: 16,
      viewMode: 'document',
      blocks: currentPage?.blocks || [],
      canvasElements: currentPage?.canvasElements || [],
      createdAt: currentPage?.createdAt || Date.now(),
      updatedAt: currentPage?.updatedAt || Date.now()
    };
  }, [currentPage]);

  if (!journal) {
    return (
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#F4F4F6] dark:bg-[#121212] min-w-0">
        <div className="min-h-14 py-2 sm:py-0 sm:h-14 px-3 sm:px-6 border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-2 bg-white/80 dark:bg-neutral-900/80 backdrop-blur shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {onOpenSidebar && (
              <button
                type="button"
                onClick={onOpenSidebar}
                className="md:hidden shrink-0 p-1.5 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 text-slate-700 dark:text-slate-200 transition touch-manipulation"
                title="Open Sidebar"
                aria-label="Open Sidebar"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            {onBackToNotes && (
              <button
                type="button"
                onClick={onBackToNotes}
                className="md:hidden shrink-0 p-1.5 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/5"
                title="Back to Notes"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
              Journals
            </span>
          </div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center select-none">
          <div className="text-4xl mb-3">📖</div>
          <h2 className="text-lg font-bold text-slate-700 dark:text-slate-300">No Journal Selected</h2>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            Create or select a journal from the sidebar to start writing entries.
          </p>
          {onBackToNotes && (
            <button
              type="button"
              onClick={onBackToNotes}
              className="mt-4 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
            >
              Back to Notes
            </button>
          )}
        </div>
      </div>
    );
  }

  // Paper styling class
  const paperClass =
    currentPage?.paperRuling === 'ruled'
      ? 'bg-lined-paper'
      : currentPage?.paperRuling === 'grid'
      ? 'bg-grid-paper'
      : 'bg-white dark:bg-[#1E1E1E]';

  const canUndo = historyState.undoStack.length > 0;
  const canRedo = historyState.redoStack.length > 0;
  const journalOptions = allJournals.some((j) => j.id === journal.id)
    ? allJournals
    : [journal, ...allJournals];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#F4F4F6] dark:bg-[#121212] min-w-0">
      {/* Top Action Header */}
      <div className="min-h-14 py-2 sm:py-0 sm:h-14 px-3 sm:px-6 border-b border-black/10 dark:border-white/10 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 bg-white/80 dark:bg-neutral-900/80 backdrop-blur shrink-0 z-20">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {onOpenSidebar && (
            <button
              type="button"
              onClick={onOpenSidebar}
              className="md:hidden shrink-0 p-1.5 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 text-slate-700 dark:text-slate-200 transition touch-manipulation"
              title="Open Sidebar"
              aria-label="Open Sidebar"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}
          {onBackToNotes && (
            <button
              type="button"
              onClick={onBackToNotes}
              className="md:hidden shrink-0 p-1.5 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/5"
              title="Back to Notes"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {/* Book Color Badge & Title */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div
              className="w-7 h-7 shrink-0 rounded-lg shadow-sm flex items-center justify-center text-white text-xs font-bold"
              style={{ backgroundColor: journal.coverColor || '#D97706' }}
            >
              📖
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <select
                  value={journal.id}
                  onChange={(e) => onSelectJournal(e.target.value)}
                  className="text-xs sm:text-sm font-bold bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer max-w-[120px] sm:max-w-[220px] truncate"
                >
                  {journalOptions.map((j) => (
                    <option key={j.id} value={j.id} className="bg-white dark:bg-neutral-800">
                      {j.title}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-400 font-mono hidden sm:inline shrink-0">
                  {pages.length === 0 ? 'No pages' : `Page ${safePageIndex + 1} of ${pages.length}`}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 hidden sm:block truncate">
                {journal.category} • Last edited{' '}
                {new Date(journal.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
          {/* Undo / Redo controls */}
          <div className="flex items-center bg-black/5 dark:bg-white/5 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className={`p-1.5 rounded-md transition ${
                canUndo
                  ? 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#252525]'
                  : 'text-slate-300 dark:text-neutral-600 cursor-not-allowed'
              }`}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              className={`p-1.5 rounded-md transition ${
                canRedo
                  ? 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#252525]'
                  : 'text-slate-300 dark:text-neutral-600 cursor-not-allowed'
              }`}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Ruling Selector */}
          <div className="flex items-center bg-black/5 dark:bg-white/5 p-0.5 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => handleToggleRuling('plain')}
              className={`p-1.5 rounded transition ${
                currentPage?.paperRuling === 'plain'
                  ? 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-100 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title="Plain White Paper"
            >
              <FileText className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleToggleRuling('ruled')}
              className={`p-1.5 rounded transition ${
                currentPage?.paperRuling === 'ruled'
                  ? 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-100 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title="1-Line Ruled Paper"
            >
              <AlignJustify className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleToggleRuling('grid')}
              className={`p-1.5 rounded transition ${
                currentPage?.paperRuling === 'grid'
                  ? 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-100 shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title="Square Grid Paper"
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* View Switcher: Book vs Continuous Scroll vs Canvas */}
          <div className="flex items-center bg-black/5 dark:bg-white/5 p-0.5 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => handleSwitchViewMode('book')}
              className={`px-2 py-1 rounded flex items-center gap-1 transition ${
                journal.viewMode === 'book'
                  ? 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-100 shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title="Realistic Book View"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden md:inline text-[11px]">Book</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchViewMode('scroll')}
              className={`px-2 py-1 rounded flex items-center gap-1 transition ${
                journal.viewMode === 'scroll'
                  ? 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-100 shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title="Continuous Vertical Scroll"
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden md:inline text-[11px]">Scroll</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchViewMode('canvas')}
              className={`px-2 py-1 rounded flex items-center gap-1 transition ${
                journal.viewMode === 'canvas'
                  ? 'bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-100 shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title="Canvas Spread"
            >
              <Columns className="w-3.5 h-3.5" />
              <span className="hidden md:inline text-[11px]">Canvas</span>
            </button>
          </div>

          {/* History Log Button */}
          <button
            type="button"
            onClick={() => setIsHistoryOpen(!isHistoryOpen)}
            className={`p-1.5 rounded-lg border transition ${
              isHistoryOpen
                ? 'bg-amber-100 text-amber-800 border-amber-300'
                : 'border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 text-slate-500'
            }`}
            title="Edit History & Timeline"
          >
            <History className="w-4 h-4" />
          </button>

          {/* New Page / Templates Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsTemplateMenuOpen(!isTemplateMenuOpen)}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Page</span>
            </button>

            {isTemplateMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-neutral-800 shadow-xl border border-black/10 dark:border-white/10 p-2 z-50 text-xs space-y-1">
                <button
                  onClick={() => handleAddNewPage()}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-slate-800 dark:text-slate-200 text-left font-medium"
                >
                  <span>📄</span>
                  <span>Blank Page</span>
                </button>
                <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Framework Templates
                </div>
                {TEMPLATES.map((tmpl) => (
                  <button
                    key={tmpl.name}
                    onClick={() => handleAddNewPage(tmpl.blocks, tmpl.title)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300 text-left transition"
                  >
                    <span>{tmpl.icon}</span>
                    <span className="truncate">{tmpl.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Journal Workspace */}
      <div className="flex-1 relative flex overflow-hidden">
        {/* Left Side Slide-out TOC & History Drawer */}
        {isHistoryOpen && (
          <div className="w-72 bg-white dark:bg-neutral-900 border-r border-black/10 dark:border-white/10 flex flex-col h-full z-10 animate-in slide-in-from-left duration-200">
            <div className="p-3 border-b border-black/10 dark:border-white/10 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Recent Edit History</span>
              </span>
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs scrollbar-thin">
              {(journal.history || []).length === 0 ? (
                <p className="text-xs text-slate-400 p-2">No edits recorded yet.</p>
              ) : (
                journal.history?.map((h, i) => (
                  <div
                    key={i}
                    className="p-2 rounded-xl bg-slate-50 dark:bg-neutral-800/60 border border-black/5 dark:border-white/5 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>Page {h.pageNumber}</span>
                      <span>{new Date(h.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      {h.title}
                    </div>
                    {h.preview && (
                      <p className="text-[11px] text-slate-400 truncate">{h.preview}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* MODE 1: REALISTIC BOOK SPREAD VIEW */}
        {journal.viewMode === 'book' && (
          <div className="flex-1 flex flex-col items-center justify-between p-4 sm:p-6 overflow-y-auto">
            {pages.length === 0 || !currentPage ? (
              <div className="w-full max-w-3xl min-h-[420px] rounded-2xl shadow-apple-card border border-black/10 dark:border-white/10 p-6 sm:p-10 flex flex-col items-center justify-center text-center bg-white dark:bg-[#1E1E1E]">
                <div className="text-3xl mb-2">📝</div>
                <h2 className="text-base font-bold text-slate-700 dark:text-slate-200">
                  No Pages Yet
                </h2>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  This journal does not have any pages yet. Add your first page to start writing.
                </p>
                <button
                  type="button"
                  onClick={() => handleAddNewPage()}
                  className="mt-4 flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Page</span>
                </button>
              </div>
            ) : safePageIndex === 0 ? (
              /* Page 1: Automated Table of Contents */
              <div
                className={`w-full max-w-3xl min-h-[580px] rounded-2xl shadow-apple-card border border-black/10 dark:border-white/10 p-6 sm:p-10 flex flex-col justify-between ${paperClass}`}
              >
                <div>
                  <div className="border-b border-black/10 pb-4 mb-6">
                    <span className="text-xs uppercase font-mono text-amber-700 dark:text-amber-400 font-semibold tracking-wider">
                      Page 1 • Table of Contents
                    </span>
                    <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 font-serif mt-1">
                      {journal.title}
                    </h1>
                    <p className="text-xs text-slate-400 mt-1">
                      {journal.description || 'Index of all journal entries, dates, and reflections.'}
                    </p>
                  </div>

                  {/* Auto-indexed entries */}
                  <div className="space-y-2.5">
                    {tableOfContentsItems.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-8 text-center">
                        No pages added yet. Click "+ Add Page" in the header to create your first entry!
                      </p>
                    ) : (
                      tableOfContentsItems.map((item) => (
                        <div
                          key={item.pageIndex}
                          onClick={() => handlePageSelect(item.pageIndex)}
                          className="flex items-center justify-between p-3 rounded-xl border border-black/5 dark:border-white/5 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] cursor-pointer group transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-mono text-[10px] flex items-center justify-center font-bold">
                              {item.pageNumber}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-amber-600 transition truncate">
                                {item.title}
                              </h3>
                              <p className="text-[11px] text-slate-400 truncate">
                                {item.preview}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-slate-400 font-mono">
                              {item.date}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-500 transition" />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="pt-6 border-t border-black/5 text-center text-[11px] text-slate-400 font-mono">
                  — Page 1 —
                </div>
              </div>
            ) : (
              /* Standard Entry Page */
              <div
                className={`w-full max-w-3xl min-h-[580px] rounded-2xl shadow-apple-card border border-black/10 dark:border-white/10 p-6 sm:p-10 flex flex-col justify-between ${paperClass}`}
              >
                <div>
                  <div className="flex items-center justify-between border-b border-black/10 pb-3 mb-6">
                    <input
                      type="text"
                      value={currentPage.title || ''}
                      onChange={(e) => {
                        if (!currentPage) return;
                        const updated: JournalPage = {
                          ...currentPage,
                          title: e.target.value,
                          updatedAt: Date.now()
                        };
                        const updatedPages = [...pages];
                        updatedPages[safePageIndex] = updated;
                        commitJournalChange({ ...journal, pages: updatedPages });
                      }}
                      className="text-xl sm:text-2xl font-bold font-serif bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none flex-1 min-w-0"
                      placeholder="Page Title..."
                    />
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono shrink-0">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{currentPage.date}</span>
                    </div>
                  </div>

                  <BlockEditor
                    note={currentNoteAdapter}
                    allNotes={[]}
                    onChange={handleUpdateCurrentPage}
                  />
                </div>

                <div className="pt-6 border-t border-black/5 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <button
                    type="button"
                    onClick={() => handlePageSelect(0)}
                    className="hover:text-amber-600 transition"
                  >
                    ← Table of Contents
                  </button>
                  <span>— Page {currentPage.pageNumber} —</span>
                </div>
              </div>
            )}

            {/* Book Flip Navigation Bottom Bar */}
            <div className="mt-4 flex items-center gap-4 bg-white/90 dark:bg-neutral-800/90 backdrop-blur px-4 py-2 rounded-full shadow-apple-floating border border-black/10 dark:border-white/10">
              <button
                type="button"
                disabled={safePageIndex <= 0}
                onClick={handlePrevPage}
                className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-30 hover:text-amber-600 transition"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev Page</span>
              </button>
              <span className="text-xs font-mono text-slate-400">
                {pages.length === 0 ? '0 / 0' : `${safePageIndex + 1} / ${pages.length}`}
              </span>
              <button
                type="button"
                disabled={pages.length === 0 || safePageIndex >= pages.length - 1}
                onClick={handleNextPage}
                className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-30 hover:text-amber-600 transition"
              >
                <span>Next Page</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* MODE 2: CONTINUOUS VERTICAL SCROLL VIEW */}
        {journal.viewMode === 'scroll' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-8">
            {pages.length === 0 ? (
              <div className="max-w-3xl mx-auto rounded-2xl shadow-apple-card border border-black/10 dark:border-white/10 p-8 text-center bg-white dark:bg-[#1E1E1E]">
                <p className="text-xs text-slate-400">No pages in this journal yet.</p>
                <button
                  type="button"
                  onClick={() => handleAddNewPage()}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Page</span>
                </button>
              </div>
            ) : (
              pages.map((p, idx) => (
                <div
                  key={p.id}
                  className={`max-w-3xl mx-auto rounded-2xl shadow-apple-card border border-black/10 dark:border-white/10 p-6 sm:p-10 ${
                    p.paperRuling === 'ruled'
                      ? 'bg-lined-paper'
                      : p.paperRuling === 'grid'
                      ? 'bg-grid-paper'
                      : 'bg-white dark:bg-[#1E1E1E]'
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-black/10 pb-3 mb-6">
                    <h2 className="text-xl font-bold font-serif text-slate-800 dark:text-slate-100">
                      {p.title}
                    </h2>
                    <span className="text-xs font-mono text-slate-400">
                      Page {p.pageNumber} • {p.date}
                    </span>
                  </div>
                  <BlockEditor
                    note={{
                      id: p.id,
                      title: p.title,
                      isPinned: false,
                      isArchived: false,
                      isDeleted: false,
                      tags: [],
                      fontFamily: 'serif',
                      fontSize: 16,
                      viewMode: 'document',
                      blocks: p.blocks,
                      canvasElements: [],
                      createdAt: p.createdAt,
                      updatedAt: p.updatedAt
                    }}
                    allNotes={[]}
                    onChange={(blocks) => {
                      const updated: JournalPage = { ...p, blocks, updatedAt: Date.now() };
                      const updatedPages = [...pages];
                      updatedPages[idx] = updated;
                      commitJournalChange({ ...journal, pages: updatedPages });
                    }}
                  />
                </div>
              ))
            )}
          </div>
        )}

        {/* MODE 3: SPATIAL CANVAS SPREAD */}
        {journal.viewMode === 'canvas' && (
          <div className="flex-1 relative">
            {pages.length === 0 || !currentPage ? (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center">
                <p className="text-xs text-slate-400">No pages available for canvas mode.</p>
                <button
                  type="button"
                  onClick={() => handleAddNewPage()}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Page</span>
                </button>
              </div>
            ) : (
              <InfiniteCanvas
                note={currentNoteAdapter}
                onChange={(canvasElements) => {
                  if (!currentPage) return;
                  const updated: JournalPage = {
                    ...currentPage,
                    canvasElements,
                    updatedAt: Date.now()
                  };
                  const updatedPages = [...pages];
                  updatedPages[safePageIndex] = updated;
                  commitJournalChange({ ...journal, pages: updatedPages });
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
