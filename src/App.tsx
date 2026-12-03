import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { NoteItem, Folder, GDriveConfig, BlockItem as BlockItemType, CanvasElement } from './types/note';
import { Notebook, NotebookUnit, NotebookChapter } from './types/notebook';
import {
  HabitItem,
  TaskItem,
  JournalBook,
  ParaItem,
  CrmContact
} from './types/lifeos';
import { dbService } from './services/indexedDb';
import {
  INITIAL_NOTES,
  INITIAL_FOLDERS,
  INITIAL_NOTEBOOKS,
  INITIAL_HABITS,
  INITIAL_TASKS,
  INITIAL_JOURNALS,
  INITIAL_PARA_ITEMS,
  INITIAL_CRM_CONTACTS
} from './services/sampleData';
import { MASTER_GUIDE_NOTE } from './services/masterGuideData';
import { gdriveService } from './services/gdrive';
import { notificationService } from './services/notificationService';
import { MCPServerEngine } from './services/mcpServer';
import { ApiServer } from './services/apiServer';
import { Sidebar, AppViewMode } from './components/layout/Sidebar';
import { NotesList } from './components/layout/NotesList';
import { NoteHeader } from './components/layout/NoteHeader';
import { BlockEditor } from './components/editor/BlockEditor';
import { InfiniteCanvas } from './components/canvas/InfiniteCanvas';
import { TimelineView } from './components/timeline/TimelineView';
import { OneNoteWorkspace } from './components/onenote/OneNoteWorkspace';
import { HabitTrackerView } from './components/habits/HabitTrackerView';
import { JournalView, clearJournalUndoRedoCache } from './components/journal/JournalView';
import { TodoHubView } from './components/todo/TodoHubView';
import { ParaVaultView } from './components/para/ParaVaultView';
import { PersonalCRMView } from './components/crm/PersonalCRMView';
import { SettingsModal } from './components/layout/SettingsModal';
import { ReminderModal } from './components/common/ReminderModal';
import { MCPModal } from './components/mcp/MCPModal';
import { APIExplorerModal } from './components/api/APIExplorerModal';
import { Menu, Sparkles, Search as SearchIcon, Share2 } from 'lucide-react';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { GlobalSearch } from './components/search/GlobalSearch';
import { GraphView } from './components/graph/GraphView';
import { NoteGraphConnector } from './components/graph/NoteGraphConnector';
import { FeaturePicker } from './components/common/FeaturePicker';
import {
  UserPreferences,
  loadPreferences,
  savePreferences,
  DEFAULT_PREFERENCES,
  PARA_SUBMODULES,
  CRM_SUBMODULES,
  TODO_SUBMODULES,
} from './types/preferences';

export function cloneSampleData<T>(data: T): T {
  return JSON.parse(JSON.stringify(data));
}

export function createJournalBook(
  title: string,
  coverColor: string,
  now = Date.now()
): JournalBook {
  const suffix = Math.random().toString(36).slice(2, 6);
  const journalId = `journal-${now}-${suffix}`;
  const pageId = `page-${now}-${suffix}-1`;
  const today = new Date(now).toISOString().split('T')[0];

  return {
    id: journalId,
    title,
    coverColor,
    defaultRuling: 'ruled',
    category: 'Personal',
    activePageNumber: 1,
    viewMode: 'book',
    createdAt: now,
    updatedAt: now,
    pages: [
      {
        id: pageId,
        journalId,
        pageNumber: 1,
        title: 'Table of Contents',
        date: today,
        paperRuling: 'ruled',
        blocks: [
          { id: `b-${now}-${suffix}-1`, type: 'h1', content: `${title} — Table of Contents` },
          { id: `b-${now}-${suffix}-2`, type: 'paragraph', content: 'Index of all entries in this journal.' }
        ],
        createdAt: now,
        updatedAt: now
      }
    ]
  };
}

export function createNotebookEntity(
  name: string,
  color: string,
  now = Date.now()
): Notebook {
  const suffix = Math.random().toString(36).slice(2, 6);
  const nbId = `nb-${now}-${suffix}`;
  const unitId = `unit-${now}-${suffix}-1`;
  const chapId = `chap-${now}-${suffix}-1`;

  return {
    id: nbId,
    name,
    color,
    icon: '📓',
    units: [
      {
        id: unitId,
        notebookId: nbId,
        name: 'Unit 1: Section Group',
        chapters: [
          {
            id: chapId,
            notebookId: nbId,
            unitId,
            name: 'Section 1',
            color: '#873999',
            pageIds: [],
            createdAt: now,
            updatedAt: now
          }
        ],
        createdAt: now,
        updatedAt: now
      }
    ],
    createdAt: now,
    updatedAt: now
  };
}

export function createNotebookUnitEntity(
  notebookId: string,
  name: string,
  now = Date.now()
): NotebookUnit {
  const suffix = Math.random().toString(36).slice(2, 6);
  const unitId = `unit-${now}-${suffix}`;
  const chapId = `chap-${now}-${suffix}-1`;

  return {
    id: unitId,
    notebookId,
    name,
    chapters: [
      {
        id: chapId,
        notebookId,
        unitId,
        name: 'General',
        color: '#873999',
        pageIds: [],
        createdAt: now,
        updatedAt: now
      }
    ],
    createdAt: now,
    updatedAt: now
  };
}

export function removeNoteIdsFromNotebooksList(
  notebooks: Notebook[],
  noteIdsToRemove: string[],
  now = Date.now()
): { notebooks: Notebook[]; changed: boolean } {
  if (noteIdsToRemove.length === 0) {
    return { notebooks, changed: false };
  }
  const removeSet = new Set(noteIdsToRemove);
  let changed = false;

  const updated = notebooks.map((nb) => {
    let nbChanged = false;
    const nextUnits = nb.units.map((unit) => {
      let unitChanged = false;
      const nextChapters = unit.chapters.map((chapter) => {
        const filteredPageIds = chapter.pageIds.filter((pid) => !removeSet.has(pid));
        if (filteredPageIds.length !== chapter.pageIds.length) {
          unitChanged = true;
          nbChanged = true;
          changed = true;
          return { ...chapter, pageIds: filteredPageIds, updatedAt: now };
        }
        return chapter;
      });
      return unitChanged ? { ...unit, chapters: nextChapters, updatedAt: now } : unit;
    });
    return nbChanged ? { ...nb, units: nextUnits, updatedAt: now } : nb;
  });

  return { notebooks: changed ? updated : notebooks, changed };
}

export function resolveStartupNoteState(
  resolvedNotes: NoteItem[],
  savedActiveNoteId: string | null | undefined,
  savedOpenTabs: string[] | null | undefined
): { activeNoteId: string | null; openTabs: string[] } {
  const validNoteIds = new Set(resolvedNotes.filter((n) => !n.isDeleted).map((n) => n.id));
  const validTabs: string[] = [];
  const seenTabs = new Set<string>();

  if (Array.isArray(savedOpenTabs)) {
    for (const id of savedOpenTabs) {
      if (validNoteIds.has(id) && !seenTabs.has(id)) {
        seenTabs.add(id);
        validTabs.push(id);
      }
    }
  }

  if (savedActiveNoteId && validNoteIds.has(savedActiveNoteId)) {
    const openTabs = validTabs.includes(savedActiveNoteId)
      ? validTabs
      : [...validTabs, savedActiveNoteId];
    return { activeNoteId: savedActiveNoteId, openTabs };
  }

  if (validTabs.length > 0) {
    return {
      activeNoteId: validTabs[validTabs.length - 1],
      openTabs: validTabs
    };
  }

  const fallback =
    resolvedNotes.find((n) => n.id === 'note-master-guide' && !n.isDeleted) ||
    resolvedNotes.find((n) => !n.isDeleted) ||
    resolvedNotes[0] ||
    null;

  return {
    activeNoteId: fallback ? fallback.id : null,
    openTabs: fallback ? [fallback.id] : []
  };
}

export function App() {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [appView, setAppView] = useState<AppViewMode>('notes');
  const [habits, setHabits] = useState<HabitItem[]>(() => cloneSampleData(INITIAL_HABITS));
  const [tasks, setTasks] = useState<TaskItem[]>(() => cloneSampleData(INITIAL_TASKS));
  const [journals, setJournals] = useState<JournalBook[]>(() => cloneSampleData(INITIAL_JOURNALS));
  const [paraItems, setParaItems] = useState<ParaItem[]>(() => cloneSampleData(INITIAL_PARA_ITEMS));
  const [crmContacts, setCrmContacts] = useState<CrmContact[]>(() => cloneSampleData(INITIAL_CRM_CONTACTS));
  const [activeJournalId, setActiveJournalId] = useState<string | null>('journal-personal');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isSidebarOpenMobile, setIsSidebarOpenMobile] = useState(false);
  const [mobileView, setMobileView] = useState<'list' | 'note'>('list');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMCPOpen, setIsMCPOpen] = useState(false);
  const [isReminderOpen, setIsReminderOpen] = useState(false);
  const [isAPIExplorerOpen, setIsAPIExplorerOpen] = useState(false);
  const [sidebarMode, setSidebarMode] = useState<'notes' | 'notebooks'>('notes');
  const [notebooks, setNotebooks] = useState<Notebook[]>(() => cloneSampleData(INITIAL_NOTEBOOKS));
  const [activeNotebookId, setActiveNotebookId] = useState<string | null>('nb-cs');
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [gdriveConfig, setGdriveConfig] = useState<GDriveConfig>({
    clientId: (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '',
    apiKey: '',
    isAuthorized: false
  });

  // ── User Preferences (Onboarding, Features, Clusters, Search) ──────────────
  const [userPrefs, setUserPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isGraphOpen, setIsGraphOpen] = useState(false);
  const [isNoteGraphModalOpen, setIsNoteGraphModalOpen] = useState(false);
  const [showInlineNoteGraph, setShowInlineNoteGraph] = useState(false);
  const [isSidebarCollapsedDesktop, setIsSidebarCollapsedDesktop] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(256);
  const [isNotesListCollapsedDesktop, setIsNotesListCollapsedDesktop] = useState(false);
  const [notesListWidth, setNotesListWidth] = useState(320);

  const handleConnectNotes = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id === sourceId) {
          const next = Array.from(new Set([...(n.connectedNoteIds || []), targetId]));
          const updated = { ...n, connectedNoteIds: next, updatedAt: Date.now() };
          dbService.saveNote(updated);
          return updated;
        }
        if (n.id === targetId) {
          const next = Array.from(new Set([...(n.connectedNoteIds || []), sourceId]));
          const updated = { ...n, connectedNoteIds: next, updatedAt: Date.now() };
          dbService.saveNote(updated);
          return updated;
        }
        return n;
      })
    );
  };

  const handleDisconnectNotes = (sourceId: string, targetId: string) => {
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id === sourceId || n.id === targetId) {
          const otherId = n.id === sourceId ? targetId : sourceId;
          const next = (n.connectedNoteIds || []).filter((id) => id !== otherId);
          const updated = { ...n, connectedNoteIds: next, updatedAt: Date.now() };
          dbService.saveNote(updated);
          return updated;
        }
        return n;
      })
    );
  };

  const updatePrefs = (patch: Partial<UserPreferences>) => {
    setUserPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  };

  // Undo / Redo History Stacks
  const [undoStack, setUndoStack] = useState<NoteItem[]>([]);
  const [redoStack, setRedoStack] = useState<NoteItem[]>([]);

  const isDbInitializedRef = useRef(false);
  const notesRef = useRef<NoteItem[]>([]);
  notesRef.current = notes;
  const foldersRef = useRef<Folder[]>([]);
  foldersRef.current = folders;
  const notebooksRef = useRef<Notebook[]>(notebooks);
  notebooksRef.current = notebooks;

  // Initialize DB and Seed Data
  useEffect(() => {
    let isCancelled = false;

    async function init() {
      try {
        const storedNotes = await dbService.getAllNotes();
        const storedFolders = await dbService.getAllFolders();
        const storedDark = await dbService.getSetting('darkMode', false);
        const storedGDrive = await dbService.getSetting<GDriveConfig>('gdriveConfig', {
          clientId: '',
          apiKey: '',
          isAuthorized: false
        });
        if (isCancelled) return;

        setIsDarkMode(storedDark);
        if (storedDark) document.documentElement.classList.add('dark');

        setGdriveConfig(storedGDrive);

        const defaultNotebooks = cloneSampleData(INITIAL_NOTEBOOKS);
        const storedNotebooks = await dbService.getSetting<Notebook[]>('notebooks', defaultNotebooks);
        if (isCancelled) return;
        notebooksRef.current = storedNotebooks;
        setNotebooks(storedNotebooks);
        if (storedNotebooks.length > 0) {
          setActiveNotebookId(storedNotebooks[0].id);
        }

        // Initialize Life OS Stores
        const storedHabits = await dbService.getAllHabits();
        if (isCancelled) return;
        if (storedHabits.length === 0) {
          const freshHabits = cloneSampleData(INITIAL_HABITS);
          await dbService.saveHabits(freshHabits);
          if (isCancelled) return;
          setHabits(freshHabits);
        } else {
          setHabits(storedHabits);
        }

        const storedTasks = await dbService.getAllTasks();
        if (isCancelled) return;
        if (storedTasks.length === 0) {
          const freshTasks = cloneSampleData(INITIAL_TASKS);
          await dbService.saveTasks(freshTasks);
          if (isCancelled) return;
          setTasks(freshTasks);
        } else {
          setTasks(storedTasks);
        }

        const storedJournals = await dbService.getAllJournals();
        if (isCancelled) return;
        if (storedJournals.length === 0) {
          const freshJournals = cloneSampleData(INITIAL_JOURNALS);
          await dbService.saveJournals(freshJournals);
          if (isCancelled) return;
          setJournals(freshJournals);
          setActiveJournalId(freshJournals[0]?.id || null);
        } else {
          setJournals(storedJournals);
          setActiveJournalId(storedJournals[0]?.id || null);
        }

        const storedPara = await dbService.getAllParaItems();
        if (isCancelled) return;
        if (storedPara.length === 0) {
          const freshPara = cloneSampleData(INITIAL_PARA_ITEMS);
          await dbService.saveParaItems(freshPara);
          if (isCancelled) return;
          setParaItems(freshPara);
        } else {
          setParaItems(storedPara);
        }

        const storedCrm = await dbService.getAllCrmContacts();
        if (isCancelled) return;
        if (storedCrm.length === 0) {
          const freshCrm = cloneSampleData(INITIAL_CRM_CONTACTS);
          await dbService.saveCrmContacts(freshCrm);
          if (isCancelled) return;
          setCrmContacts(freshCrm);
        } else {
          setCrmContacts(storedCrm);
        }

        if (storedNotes.length === 0 && storedFolders.length === 0) {
          // First time user: seed showcase data
          const freshNotes = cloneSampleData(INITIAL_NOTES);
          const freshFolders = cloneSampleData(INITIAL_FOLDERS);
          const freshNotebooks = cloneSampleData(INITIAL_NOTEBOOKS);
          const defaultActiveNoteId = freshNotes[0]?.id || null;
          const defaultTabs = freshNotes.slice(0, 2).map((n) => n.id);

          await dbService.saveNotes(freshNotes);
          await dbService.saveFolders(freshFolders);
          await dbService.saveSetting('notebooks', freshNotebooks);
          await dbService.saveSetting('activeNoteId', defaultActiveNoteId);
          await dbService.saveSetting('openTabs', defaultTabs);
          if (isCancelled) return;

          setNotes(freshNotes);
          setFolders(freshFolders);
          notebooksRef.current = freshNotebooks;
          setNotebooks(freshNotebooks);
          setActiveNoteId(defaultActiveNoteId);
          setOpenTabs(defaultTabs);
        } else {
          let resolvedNotes = storedNotes;
          if (!resolvedNotes.some((n) => n.id === 'note-master-guide')) {
            const masterGuide = cloneSampleData(MASTER_GUIDE_NOTE);
            await dbService.saveNote(masterGuide);
            resolvedNotes = [masterGuide, ...resolvedNotes];
          }
          const savedActiveNoteId = await dbService.getSetting<string | null>('activeNoteId', null);
          const savedOpenTabs = await dbService.getSetting<string[]>('openTabs', []);
          if (isCancelled) return;

          const startupState = resolveStartupNoteState(resolvedNotes, savedActiveNoteId, savedOpenTabs);
          setNotes(resolvedNotes);
          setFolders(storedFolders);
          setActiveNoteId(startupState.activeNoteId);
          setOpenTabs(startupState.openTabs);
        }

        if (!isCancelled) {
          isDbInitializedRef.current = true;
        }
      } catch (err) {
        console.error('Database initialization error:', err);
      }
    }
    init();

    return () => {
      isCancelled = true;
    };
  }, []);

  // Persist activeNoteId and openTabs after DB initialization
  useEffect(() => {
    if (!isDbInitializedRef.current) return;
    dbService.saveSetting('activeNoteId', activeNoteId).catch(() => {});
  }, [activeNoteId]);

  useEffect(() => {
    if (!isDbInitializedRef.current) return;
    dbService.saveSetting('openTabs', openTabs).catch(() => {});
  }, [openTabs]);

  // Notifications Reminder Polling
  useEffect(() => {
    const interval = setInterval(() => {
      notificationService.checkReminders(notesRef.current, (updatedNote) => {
        handleUpdateNote(updatedNote, true);
      });
    }, 30000); // Check every 30 seconds
    return () => clearInterval(interval);
  }, []);

  // MCP Engine Instance
  const mcpEngine = useMemo(() => {
    return new MCPServerEngine({
      getNotes: () => notesRef.current,
      getFolders: () => foldersRef.current,
      onNoteCreate: (newNote: NoteItem) => {
        setNotes((prev) => [newNote, ...prev]);
        dbService.saveNote(newNote);
        setActiveNoteId(newNote.id);
        setOpenTabs((prev) => [...prev, newNote.id]);
      },
      onNoteUpdate: (updatedNote: NoteItem) => {
        setNotes((prev) => prev.map((n) => (n.id === updatedNote.id ? updatedNote : n)));
        dbService.saveNote(updatedNote);
      }
    });
  }, []);

  const removeNoteIdsFromNotebooks = useCallback((noteIdsToRemove: string[]) => {
    const { notebooks: updated, changed } = removeNoteIdsFromNotebooksList(
      notebooksRef.current,
      noteIdsToRemove
    );
    if (changed) {
      notebooksRef.current = updated;
      setNotebooks(updated);
      dbService.saveSetting('notebooks', updated);
    }
  }, []);

  // REST API Server Instance for AI Agents & Custom Actions
  const apiServer = useMemo(() => {
    return new ApiServer({
      getNotes: () => notesRef.current,
      getFolders: () => foldersRef.current,
      getNotebooks: () => notebooksRef.current,
      onNoteCreate: (newNote: NoteItem) => {
        setNotes((prev) => [newNote, ...prev]);
        dbService.saveNote(newNote);
        setActiveNoteId(newNote.id);
        setOpenTabs((prev) => [...prev, newNote.id]);
      },
      onNoteUpdate: (updatedNote: NoteItem) => {
        setNotes((prev) => prev.map((n) => (n.id === updatedNote.id ? updatedNote : n)));
        dbService.saveNote(updatedNote);
      },
      onNoteDelete: (id: string, permanent?: boolean) => {
        if (permanent) {
          setNotes((prev) => prev.filter((n) => n.id !== id));
          dbService.deleteNotePermanently(id);
          removeNoteIdsFromNotebooks([id]);
          setOpenTabs((prev) => {
            const remaining = prev.filter((tabId) => tabId !== id);
            setActiveNoteId((curr) => (curr === id ? remaining[remaining.length - 1] || null : curr));
            return remaining;
          });
        } else {
          setNotes((prev) =>
            prev.map((n) => (n.id === id ? { ...n, isDeleted: true, deletedAt: Date.now() } : n))
          );
        }
      },
      onNotebooksChange: (updatedNotebooks: Notebook[]) => {
        notebooksRef.current = updatedNotebooks;
        setNotebooks(updatedNotebooks);
        dbService.saveSetting('notebooks', updatedNotebooks);
      }
    });
  }, [removeNoteIdsFromNotebooks]);

  // Active Notebook Lookup
  const activeNotebook = useMemo(() => {
    return notebooks.find((nb) => nb.id === activeNotebookId) || notebooks[0] || null;
  }, [notebooks, activeNotebookId]);

  // Active Journal Lookup
  const activeJournal = useMemo(() => {
    return journals.find((j) => j.id === activeJournalId) || journals[0] || null;
  }, [journals, activeJournalId]);

  // Active Note Lookup
  const activeNote = useMemo(() => {
    return notes.find((n) => n.id === activeNoteId) || null;
  }, [notes, activeNoteId]);

  // Open Tab Notes
  const activeTabsNotes = useMemo(() => {
    return openTabs.map((id) => notes.find((n) => n.id === id)).filter(Boolean) as NoteItem[];
  }, [openTabs, notes]);

  // Handlers
  const handleSelectNote = (id: string) => {
    setActiveNoteId(id);
    if (!openTabs.includes(id)) {
      setOpenTabs((prev) => [...prev, id]);
    }
    setUndoStack([]);
    setRedoStack([]);
    setIsSidebarOpenMobile(false);
    setMobileView('note');
  };

  const handleCloseTab = (idToClose: string) => {
    const remaining = openTabs.filter((id) => id !== idToClose);
    setOpenTabs(remaining);
    if (activeNoteId === idToClose) {
      setActiveNoteId(remaining[remaining.length - 1] || null);
    }
  };

  const handleCreateNote = () => {
    const targetFolder = selectedFilter.startsWith('folder:')
      ? selectedFilter.replace('folder:', '')
      : undefined;

    const newNote: NoteItem = {
      id: `note-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      title: 'Untitled Note',
      folderId: targetFolder,
      isPinned: false,
      isArchived: false,
      isDeleted: false,
      tags: [],
      fontFamily: 'sans',
      fontSize: 16,
      viewMode: 'document',
      blocks: [{ id: `b-${Date.now()}`, type: 'paragraph', content: '' }],
      canvasElements: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    const updated = [newNote, ...notes];
    setNotes(updated);
    setActiveNoteId(newNote.id);
    setOpenTabs((prev) => [...prev, newNote.id]);
    setUndoStack([]);
    setRedoStack([]);
    dbService.saveNote(newNote);
    setMobileView('note');
  };

  const handleUpdateNote = useCallback(
    (updated: NoteItem, isHistoryOp = false) => {
      if (!isHistoryOp && activeNote && activeNote.id === updated.id) {
        setUndoStack((prev) => [JSON.parse(JSON.stringify(activeNote)), ...prev.slice(0, 49)]);
        setRedoStack([]);
      }

      const withTimestamp = { ...updated, updatedAt: Date.now() };
      setNotes((prev) => prev.map((n) => (n.id === withTimestamp.id ? withTimestamp : n)));
      dbService.saveNote(withTimestamp);
    },
    [activeNote]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0 || !activeNote) return;
    const [previousState, ...restUndo] = undoStack;
    setUndoStack(restUndo);
    setRedoStack((prev) => [JSON.parse(JSON.stringify(activeNote)), ...prev]);
    handleUpdateNote(previousState, true);
  }, [undoStack, activeNote, handleUpdateNote]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0 || !activeNote) return;
    const [nextState, ...restRedo] = redoStack;
    setRedoStack(restRedo);
    setUndoStack((prev) => [JSON.parse(JSON.stringify(activeNote)), ...prev]);
    handleUpdateNote(nextState, true);
  }, [redoStack, activeNote, handleUpdateNote]);

  // Global Undo / Redo Keyboard Shortcuts (scoped to Notes mode)
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if (appView !== 'notes' || sidebarMode === 'notebooks') return;
      const target = e.target as HTMLElement | null;
      const isInput =
        !target ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'INPUT' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        // Cmd/Ctrl+K → Global Search
        if (e.key.toLowerCase() === 'k') {
          e.preventDefault();
          setIsSearchOpen(true);
          return;
        }
        if (!isInput) {
          if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
            e.preventDefault();
            handleUndo();
          } else if (
            (e.key.toLowerCase() === 'z' && e.shiftKey) ||
            (e.key.toLowerCase() === 'y' && !e.shiftKey)
          ) {
            e.preventDefault();
            handleRedo();
          }
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [handleUndo, handleRedo, appView, sidebarMode]);

  // Inline Hashtags Detection Callback
  const handleInlineTagsFound = (tags: string[]) => {
    if (!activeNote) return;
    const existing = new Set(activeNote.tags);
    let changed = false;
    for (const t of tags) {
      if (!existing.has(t)) {
        existing.add(t);
        changed = true;
      }
    }
    if (changed) {
      handleUpdateNote({ ...activeNote, tags: Array.from(existing) });
    }
  };

  const handleDeleteNote = () => {
    if (!activeNote) return;
    const isAlreadyInTrash = activeNote.isDeleted;

    if (isAlreadyInTrash) {
      if (!confirm(`Permanently delete "${activeNote.title || 'Untitled Note'}"? This cannot be undone.`)) return;
      dbService.deleteNotePermanently(activeNote.id);
      setNotes((prev) => prev.filter((n) => n.id !== activeNote.id));
      removeNoteIdsFromNotebooks([activeNote.id]);
      handleCloseTab(activeNote.id);
    } else {
      if (!confirm(`Move "${activeNote.title || 'Untitled Note'}" to Recently Deleted?`)) return;
      const trashed = { ...activeNote, isDeleted: true, deletedAt: Date.now() };
      handleUpdateNote(trashed);
    }
  };

  const handleDeleteNoteById = (id: string) => {
    const target = notes.find((n) => n.id === id);
    if (!target) return;
    if (target.isDeleted) {
      if (!confirm(`Permanently delete "${target.title || 'Untitled'}"?`)) return;
      dbService.deleteNotePermanently(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      removeNoteIdsFromNotebooks([id]);
      handleCloseTab(id);
    } else {
      if (!confirm(`Move "${target.title || 'Untitled'}" to Recently Deleted?`)) return;
      handleUpdateNote({ ...target, isDeleted: true, deletedAt: Date.now() });
    }
  };

  const handleRestoreNote = (idToRestore?: string) => {
    const targetId = idToRestore || activeNoteId;
    if (!targetId) return;
    const target = notes.find((n) => n.id === targetId);
    if (!target) return;
    const restored: NoteItem = {
      ...target,
      isDeleted: false,
      deletedAt: undefined,
      updatedAt: Date.now()
    };
    handleUpdateNote(restored, true);
  };

  const handleCreateFolder = async (name: string, color: string) => {
    const newFolder: Folder = {
      id: `folder-${Date.now()}`,
      name,
      color,
      createdAt: Date.now()
    };
    const updated = [...folders, newFolder];
    setFolders(updated);
    await dbService.saveFolder(newFolder);
  };

  const handleDeleteFolder = async (folderId: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    await dbService.deleteFolder(folderId);
  };

  const handleEmptyTrash = async () => {
    const trashed = notes.filter((n) => n.isDeleted);
    const trashedIds = trashed.map((t) => t.id);
    const trashedSet = new Set(trashedIds);
    for (const t of trashed) {
      await dbService.deleteNotePermanently(t.id);
    }
    setNotes((prev) => prev.filter((n) => !n.isDeleted));
    if (trashedIds.length > 0) {
      removeNoteIdsFromNotebooks(trashedIds);
      const remainingTabs = openTabs.filter((tabId) => !trashedSet.has(tabId));
      setOpenTabs(remainingTabs);
      if (activeNoteId && trashedSet.has(activeNoteId)) {
        setActiveNoteId(remainingTabs[remainingTabs.length - 1] || null);
      }
    }
  };

  const handleResetSampleData = async () => {
    await Promise.all([
      dbService.clearStore('notes'),
      dbService.clearStore('folders'),
      dbService.clearStore('habits'),
      dbService.clearStore('tasks'),
      dbService.clearStore('journals'),
      dbService.clearStore('para'),
      dbService.clearStore('crm')
    ]);

    const freshNotes = cloneSampleData(INITIAL_NOTES);
    const freshFolders = cloneSampleData(INITIAL_FOLDERS);
    const freshNotebooks = cloneSampleData(INITIAL_NOTEBOOKS);
    const freshHabits = cloneSampleData(INITIAL_HABITS);
    const freshTasks = cloneSampleData(INITIAL_TASKS);
    const freshJournals = cloneSampleData(INITIAL_JOURNALS);
    const freshPara = cloneSampleData(INITIAL_PARA_ITEMS);
    const freshCrm = cloneSampleData(INITIAL_CRM_CONTACTS);

    const defaultNoteId = freshNotes[0]?.id || null;
    const defaultTabs = freshNotes.slice(0, 2).map((n) => n.id);

    await Promise.all([
      dbService.saveNotes(freshNotes),
      dbService.saveFolders(freshFolders),
      dbService.saveSetting('notebooks', freshNotebooks),
      dbService.saveHabits(freshHabits),
      dbService.saveTasks(freshTasks),
      dbService.saveJournals(freshJournals),
      dbService.saveParaItems(freshPara),
      dbService.saveCrmContacts(freshCrm),
      dbService.saveSetting('activeNoteId', defaultNoteId),
      dbService.saveSetting('openTabs', defaultTabs)
    ]);

    clearJournalUndoRedoCache([...journals.map((j) => j.id), ...freshJournals.map((j) => j.id)]);
    clearJournalUndoRedoCache();

    notebooksRef.current = freshNotebooks;
    setNotes(freshNotes);
    setFolders(freshFolders);
    setNotebooks(freshNotebooks);
    setHabits(freshHabits);
    setTasks(freshTasks);
    setJournals(freshJournals);
    setParaItems(freshPara);
    setCrmContacts(freshCrm);
    setActiveNoteId(defaultNoteId);
    setOpenTabs(defaultTabs);
    setActiveNotebookId(freshNotebooks[0]?.id || null);
    setActiveChapterId(null);
    setActiveJournalId(freshJournals[0]?.id || null);
    setUndoStack([]);
    setRedoStack([]);
  };

  const handleRestoreVault = async (restoredNotes: NoteItem[], restoredFolders: Folder[]) => {
    await dbService.saveNotes(restoredNotes);
    await dbService.saveFolders(restoredFolders);
    setNotes(restoredNotes);
    setFolders(restoredFolders);
    if (restoredNotes[0]) {
      setActiveNoteId(restoredNotes[0].id);
      setOpenTabs([restoredNotes[0].id]);
    }
    setUndoStack([]);
    setRedoStack([]);
  };

  const handleToggleDarkMode = () => {
    const next = !isDarkMode;
    setIsDarkMode(next);
    if (next) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    dbService.saveSetting('darkMode', next);
  };

  const handleSelectMasterGuide = useCallback(() => {
    setSelectedFilter('all');
    setSidebarMode('notes');
    setAppView('notes');
    setActiveNoteId('note-master-guide');
    setOpenTabs((prev) => (prev.includes('note-master-guide') ? prev : ['note-master-guide', ...prev]));
    setIsSidebarOpenMobile(false);
    setMobileView('note');
  }, []);

  // Google Drive Two-Way Sync (Pull before Push, preserve conflicts)
  const handleSyncDrive = async (overrideToken?: string) => {
    const token = overrideToken || gdriveConfig.accessToken;
    if (!token) {
      alert('Please click "Connect Google Drive" (or "Reconnect Google Drive") first.');
      return;
    }
    try {
      const { mergedNotes, mergedFolders } = await gdriveService.pullAndMergeVault(
        token,
        notes,
        folders,
        gdriveConfig.lastSyncedAt
      );

      setNotes(mergedNotes);
      setFolders(mergedFolders);
      await Promise.all([
        ...mergedNotes.map((n) => dbService.saveNote(n)),
        ...mergedFolders.map((f) => dbService.saveFolder(f)),
      ]);

      const res = await gdriveService.uploadVault(token, mergedNotes, mergedFolders);
      const updatedConfig: GDriveConfig = {
        ...gdriveConfig,
        accessToken: token,
        isAuthorized: true,
        lastSyncedAt: res.timestamp,
      };
      setGdriveConfig(updatedConfig);
      // Persist metadata only (keep short-lived accessToken in memory)
      await dbService.saveSetting('gdriveConfig', {
        ...updatedConfig,
        accessToken: undefined,
        isAuthorized: false,
      });
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (msg.includes('401') || msg.toLowerCase().includes('unauthorized') || msg.toLowerCase().includes('token')) {
        setGdriveConfig((prev) => ({ ...prev, accessToken: undefined, isAuthorized: false }));
        alert('Google Drive session expired. Your edits are saved on this device — click "Reconnect Google Drive" to resume sync.');
      } else {
        alert(`Sync failed (edits remain saved on this device): ${msg}`);
      }
    }
  };

  const handleConnectGoogleDrive = () => {
    const clientId = gdriveConfig.clientId || (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '';
    if (!clientId) {
      alert('Google OAuth Client ID is not configured (VITE_GOOGLE_CLIENT_ID).');
      return;
    }
    const client = gdriveService.initTokenClient(clientId, (tokenResponse: any) => {
      if (tokenResponse?.access_token) {
        const token = tokenResponse.access_token;
        setGdriveConfig((prev) => ({
          ...prev,
          clientId,
          accessToken: token,
          isAuthorized: true,
        }));
        handleSyncDrive(token);
      }
    });
    if (!client) {
      alert('Google Sign-In script is still loading. Please try again in a moment.');
      return;
    }
    client.requestAccessToken();
  };

  // Subpage Creator helper for Notion-style child pages
  const handleCreateSubpage = (title: string): string => {
    const childNote: NoteItem = {
      id: `note-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      title,
      folderId: activeNote?.folderId,
      isPinned: false,
      isArchived: false,
      isDeleted: false,
      tags: activeNote?.tags || [],
      fontFamily: activeNote?.fontFamily || 'sans',
      fontSize: 16,
      viewMode: 'document',
      blocks: [{ id: `b-${Date.now()}`, type: 'paragraph', content: '' }],
      canvasElements: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    setNotes((prev) => [childNote, ...prev]);
    dbService.saveNote(childNote);
    return childNote.id;
  };

  // Life OS Handlers
  const handleSaveHabit = async (habit: HabitItem) => {
    setHabits((prev) => {
      const exists = prev.some((h) => h.id === habit.id);
      return exists ? prev.map((h) => (h.id === habit.id ? habit : h)) : [habit, ...prev];
    });
    await dbService.saveHabit(habit);
  };

  const handleDeleteHabit = async (id: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
    await dbService.deleteHabit(id);
  };

  const handleSaveTask = async (task: TaskItem) => {
    setTasks((prev) => {
      const exists = prev.some((t) => t.id === task.id);
      return exists ? prev.map((t) => (t.id === task.id ? task : t)) : [task, ...prev];
    });
    await dbService.saveTask(task);
  };

  const handleDeleteTask = async (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    await dbService.deleteTask(id);
  };

  const handleSaveJournal = async (journal: JournalBook) => {
    setJournals((prev) => prev.map((j) => (j.id === journal.id ? journal : j)));
    await dbService.saveJournal(journal);
  };

  const handleCreateJournal = async (title: string, coverColor: string) => {
    const newJournal = createJournalBook(title, coverColor);
    setJournals((prev) => [newJournal, ...prev]);
    setActiveJournalId(newJournal.id);
    setSidebarMode('notes');
    setAppView('journal');
    setIsSidebarOpenMobile(false);
    await dbService.saveJournal(newJournal);
  };

  const handleSaveParaItem = async (item: ParaItem) => {
    setParaItems((prev) => {
      const exists = prev.some((p) => p.id === item.id);
      return exists ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev];
    });
    await dbService.saveParaItem(item);
  };

  const handleDeleteParaItem = async (id: string) => {
    setParaItems((prev) => prev.filter((p) => p.id !== id));
    await dbService.deleteParaItem(id);
  };

  const handleSaveCrmContact = async (contact: CrmContact) => {
    setCrmContacts((prev) => {
      const exists = prev.some((c) => c.id === contact.id);
      return exists ? prev.map((c) => (c.id === contact.id ? contact : c)) : [contact, ...prev];
    });
    await dbService.saveCrmContact(contact);
  };

  const handleDeleteCrmContact = async (id: string) => {
    setCrmContacts((prev) => prev.filter((c) => c.id !== id));
    await dbService.deleteCrmContact(id);
  };

  // Microsoft OneNote Notebooks Handlers
  const handleCreateNotebook = (name: string, color: string) => {
    const newNb = createNotebookEntity(name, color);
    const updated = [newNb, ...notebooks];
    notebooksRef.current = updated;
    setNotebooks(updated);
    setActiveNotebookId(newNb.id);
    setSidebarMode('notebooks');
    dbService.saveSetting('notebooks', updated);
  };

  const handleDeleteNotebook = (id: string) => {
    const updated = notebooks.filter((nb) => nb.id !== id);
    notebooksRef.current = updated;
    setNotebooks(updated);
    if (activeNotebookId === id) {
      setActiveNotebookId(updated[0]?.id || null);
    }
    dbService.saveSetting('notebooks', updated);
  };

  const handleCreateUnit = (notebookId: string, name: string) => {
    const newUnit = createNotebookUnitEntity(notebookId, name);
    const updated = notebooks.map((nb) =>
      nb.id === notebookId ? { ...nb, units: [...nb.units, newUnit], updatedAt: Date.now() } : nb
    );
    notebooksRef.current = updated;
    setNotebooks(updated);
    dbService.saveSetting('notebooks', updated);
  };

  const handleCreateChapter = (notebookId: string, unitId: string, name: string, color: string) => {
    const now = Date.now();
    const suffix = Math.random().toString(36).slice(2, 6);
    const newChapter: NotebookChapter = {
      id: `chap-${now}-${suffix}`,
      notebookId,
      unitId,
      name,
      color,
      pageIds: [],
      createdAt: now,
      updatedAt: now
    };
    const updated = notebooks.map((nb) => {
      if (nb.id !== notebookId) return nb;
      return {
        ...nb,
        units: nb.units.map((u) =>
          u.id === unitId ? { ...u, chapters: [...u.chapters, newChapter], updatedAt: now } : u
        ),
        updatedAt: now
      };
    });
    notebooksRef.current = updated;
    setNotebooks(updated);
    dbService.saveSetting('notebooks', updated);
  };

  const handleDeleteChapter = (notebookId: string, unitId: string, chapterId: string) => {
    const now = Date.now();
    const updated = notebooks.map((nb) => {
      if (nb.id !== notebookId) return nb;
      return {
        ...nb,
        units: nb.units.map((u) =>
          u.id === unitId ? { ...u, chapters: u.chapters.filter((c) => c.id !== chapterId), updatedAt: now } : u
        ),
        updatedAt: now
      };
    });
    notebooksRef.current = updated;
    setNotebooks(updated);
    if (activeChapterId === chapterId) {
      setActiveChapterId(null);
    }
    dbService.saveSetting('notebooks', updated);
  };

  const handleCreateChapterPage = (notebookId: string, chapterId: string, title = 'Untitled Page') => {
    const newPage: NoteItem = {
      id: `note-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      title,
      notebookId,
      chapterId,
      isPinned: false,
      isArchived: false,
      isDeleted: false,
      tags: [],
      fontFamily: 'sans',
      fontSize: 16,
      viewMode: 'document',
      blocks: [{ id: `b-${Date.now()}`, type: 'paragraph', content: '' }],
      canvasElements: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    setNotes((prev) => [newPage, ...prev]);
    dbService.saveNote(newPage);
    setActiveNoteId(newPage.id);

    const updated = notebooks.map((nb) => {
      if (nb.id !== notebookId) return nb;
      return {
        ...nb,
        units: nb.units.map((u) => ({
          ...u,
          chapters: u.chapters.map((c) =>
            c.id === chapterId ? { ...c, pageIds: [...c.pageIds, newPage.id], updatedAt: Date.now() } : c
          )
        }))
      };
    });
    notebooksRef.current = updated;
    setNotebooks(updated);
    dbService.saveSetting('notebooks', updated);
  };

  // Font family CSS class helper
  const getFontFamilyClass = (style: string) => {
    switch (style) {
      case 'serif':
        return 'font-serif';
      case 'mono':
        return 'font-mono';
      case 'handwritten':
        return 'font-handwritten text-lg';
      case 'sans':
      default:
        return 'font-sans';
    }
  };

  return (
    <div className="flex h-[100dvh] w-screen overflow-hidden bg-[#FBFBFB] dark:bg-[#181818] text-slate-800 dark:text-slate-100">
      {/* ── Onboarding Gate ─────────────────────────────────────────── */}
      {!userPrefs.hasCompletedOnboarding && (
        <OnboardingFlow
          onComplete={(prefs) => {
            updatePrefs(prefs);
            // Ensure quick dump folder exists
            const dumpFolder = folders.find((f) => f.id === 'folder-quick-dump');
            if (!dumpFolder) {
              handleCreateFolder('⚡ Brain Dump', '#F59E0B');
            }
          }}
        />
      )}

      {/* ── Global Search ───────────────────────────────────────────── */}
      <GlobalSearch
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        notes={notes}
        folders={folders}
        tasks={tasks}
        contacts={crmContacts}
        onOpenNote={(id) => {
          const note = notes.find((n) => n.id === id);
          if (note?.notebookId) {
            setActiveNotebookId(note.notebookId);
            setSidebarMode('notebooks');
            setAppView('notebooks');
          } else {
            setAppView('notes');
            setSidebarMode('notes');
          }
          setActiveNoteId(id);
          setMobileView('note');
        }}
        onOpenFolder={(id) => {
          setSelectedFilter(id);
          setAppView('notes');
          setSidebarMode('notes');
          setMobileView('list');
        }}
        recentSearches={userPrefs.recentSearches}
        onUpdateRecentSearches={(searches) => updatePrefs({ recentSearches: searches })}
      />

      {/* ── Graph View ──────────────────────────────────────────────── */}
      <GraphView
        isOpen={isGraphOpen}
        onClose={() => setIsGraphOpen(false)}
        notes={notes}
        folders={folders}
        onOpenNote={(id) => {
          setActiveNoteId(id);
          setAppView('notes');
          setSidebarMode('notes');
          setMobileView('note');
          setIsGraphOpen(false);
        }}
      />

      {/* ── First-Time Feature Pickers (PARA / CRM / Todo) ───────────── */}
      {appView === 'para' && !userPrefs.paraPickerShown && (
        <FeaturePicker
          title="Customise your Second Brain"
          description="Too many options? Pick only the sections you want to keep."
          emoji="🗂️"
          modules={PARA_SUBMODULES}
          enabledModules={userPrefs.enabledParaModules}
          onSave={(enabled) => updatePrefs({ enabledParaModules: enabled, paraPickerShown: true })}
          onDismiss={() => updatePrefs({ paraPickerShown: true })}
        />
      )}
      {appView === 'crm' && !userPrefs.crmPickerShown && (
        <FeaturePicker
          title="Customise People & Relationships"
          description="Choose which relationship tools you want to see."
          emoji="👥"
          modules={CRM_SUBMODULES}
          enabledModules={userPrefs.enabledCrmModules}
          onSave={(enabled) => updatePrefs({ enabledCrmModules: enabled, crmPickerShown: true })}
          onDismiss={() => updatePrefs({ crmPickerShown: true })}
        />
      )}
      {appView === 'todo' && !userPrefs.todoPickerShown && (
        <FeaturePicker
          title="Customise your To-Do Hub"
          description="Keep only the task views that work for you."
          emoji="✅"
          modules={TODO_SUBMODULES}
          enabledModules={userPrefs.enabledTodoModules}
          onSave={(enabled) => updatePrefs({ enabledTodoModules: enabled, todoPickerShown: true })}
          onDismiss={() => updatePrefs({ todoPickerShown: true })}
        />
      )}

      {/* Mobile Sidebar Backdrop */}
      {isSidebarOpenMobile && (
        <div
          onClick={() => setIsSidebarOpenMobile(false)}
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 md:hidden animate-in fade-in duration-200"
        />
      )}

      {/* Pane 1: Apple Notes & OneNote Binder Sidebar (Resizable & Collapsible on Desktop) */}
      {isSidebarCollapsedDesktop && (
        <button
          onClick={() => setIsSidebarCollapsedDesktop(false)}
          className="hidden md:flex fixed top-3 left-2 z-40 p-2 rounded-lg bg-white/90 dark:bg-neutral-800/90 border border-black/10 dark:border-white/10 shadow-md text-slate-600 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-neutral-700 transition"
          title="Show Sidebar"
        >
          <Menu className="w-4 h-4" />
        </button>
      )}
      <div
        style={{ width: isSidebarCollapsedDesktop ? undefined : sidebarWidth }}
        className={`fixed md:relative z-50 md:z-0 h-full w-72 sm:w-80 shrink-0 transition-all duration-200 ease-in-out ${
          isSidebarOpenMobile
            ? 'translate-x-0 shadow-2xl pointer-events-auto'
            : '-translate-x-full md:translate-x-0 pointer-events-none md:pointer-events-auto'
        } ${isSidebarCollapsedDesktop ? 'md:hidden' : ''}`}
      >
        <Sidebar
          notes={notes}
          folders={folders}
          notebooks={notebooks}
          sidebarMode={sidebarMode}
          onSidebarModeChange={(mode) => {
            setSidebarMode(mode);
            setAppView(mode);
          }}
          selectedFilter={selectedFilter}
          onSelectFilter={(f) => {
            setSelectedFilter(f);
            setSidebarMode('notes');
            setAppView('notes');
            setIsSidebarOpenMobile(false);
            setMobileView('list');
          }}
          currentView={appView}
          onSelectView={(v) => {
            setAppView(v);
            if (v === 'notebooks') setSidebarMode('notebooks');
            else setSidebarMode('notes');
          }}
          habitsCount={habits.length}
          tasksCount={tasks.filter((t) => !t.completed).length}
          journals={journals}
          activeJournalId={activeJournalId}
          onSelectJournal={(id) => {
            setActiveJournalId(id);
            setSidebarMode('notes');
            setAppView('journal');
            setIsSidebarOpenMobile(false);
          }}
          onCreateJournal={handleCreateJournal}
          paraCount={paraItems.length}
          crmCount={crmContacts.length}
          activeNotebookId={activeNotebookId}
          onSelectNotebook={(id) => {
            setActiveNotebookId(id);
            setSidebarMode('notebooks');
            setAppView('notebooks');
            setIsSidebarOpenMobile(false);
          }}
          onCreateFolder={handleCreateFolder}
          onDeleteFolder={handleDeleteFolder}
          onCreateNotebook={handleCreateNotebook}
          onDeleteNotebook={handleDeleteNotebook}
          onCreateUnit={handleCreateUnit}
          onCreateChapter={handleCreateChapter}
          onSelectChapter={(nbId, chapId) => {
            setActiveNotebookId(nbId);
            setActiveChapterId(chapId);
            setSidebarMode('notebooks');
            setAppView('notebooks');
            setIsSidebarOpenMobile(false);
          }}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenMCPModal={() => setIsMCPOpen(true)}
          onOpenAPIExplorer={() => setIsAPIExplorerOpen(true)}
          isDarkMode={isDarkMode}
          onToggleDarkMode={handleToggleDarkMode}
          isDriveConnected={gdriveConfig.isAuthorized}
          onCloseMobile={() => setIsSidebarOpenMobile(false)}
          onSelectMasterGuide={handleSelectMasterGuide}
          enabledFeatures={userPrefs.enabledFeatures}
          onHideFeature={(feature) => {
            if (feature === 'notes') return;
            updatePrefs({ enabledFeatures: userPrefs.enabledFeatures.filter((f) => f !== feature) });
            if (appView === feature) setAppView('notes');
          }}
          onCollapseDesktop={() => setIsSidebarCollapsedDesktop(true)}
        />
        {/* Desktop drag-resize handle */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            const startX = e.clientX;
            const startW = sidebarWidth;
            const onMove = (ev: MouseEvent) => {
              const next = Math.max(180, Math.min(420, startW + (ev.clientX - startX)));
              setSidebarWidth(next);
            };
            const onUp = () => {
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
          className="hidden md:block absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-purple-400/50 transition"
          title="Drag to resize sidebar"
        />
      </div>

      {/* Main Content Area */}
      {sidebarMode === 'notebooks' || appView === 'notebooks' ? (
        <div className="flex-1 flex h-full overflow-hidden">
          {activeNotebook ? (
            <OneNoteWorkspace
              notebook={activeNotebook}
              allNotebooks={notebooks}
              notes={notes}
              activeNoteId={activeNoteId}
              activeChapterId={activeChapterId}
              onSelectChapter={(nbId, chapId) => setActiveChapterId(chapId)}
              onSelectNote={(noteId) => {
                setActiveNoteId(noteId);
                setMobileView('note');
              }}
              onCreatePage={handleCreateChapterPage}
              onDeletePage={handleDeleteNoteById}
              onUpdateNote={handleUpdateNote}
              onSelectNotebook={(id) => {
                setActiveNotebookId(id);
                setActiveChapterId(null);
              }}
              onCreateChapter={handleCreateChapter}
              onDeleteChapter={handleDeleteChapter}
              onCreateUnit={handleCreateUnit}
              onBackToNotesList={() => {
                setSidebarMode('notes');
                setAppView('notes');
              }}
              onOpenSidebar={() => setIsSidebarOpenMobile(true)}
              onCreateSubpage={handleCreateSubpage}
              onInlineTagsFound={handleInlineTagsFound}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center select-none">
              <div className="text-4xl mb-3">📓</div>
              <h2 className="text-lg font-bold text-slate-700 dark:text-slate-300">No Notebook Selected</h2>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                Create a notebook in the sidebar to organize units and chapters.
              </p>
              <button
                onClick={() => handleCreateNotebook('My Notebook', '#7719AA')}
                className="mt-4 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
              >
                + Create Notebook
              </button>
            </div>
          )}
        </div>
      ) : appView === 'todo' ? (
        <TodoHubView
          tasks={tasks}
          onSaveTask={handleSaveTask}
          onDeleteTask={handleDeleteTask}
          onBackToNotes={() => setAppView('notes')}
          onOpenSidebar={() => setIsSidebarOpenMobile(true)}
        />
      ) : appView === 'habits' ? (
        <HabitTrackerView
          habits={habits}
          onSaveHabit={handleSaveHabit}
          onDeleteHabit={handleDeleteHabit}
          onBackToNotes={() => setAppView('notes')}
          onOpenSidebar={() => setIsSidebarOpenMobile(true)}
        />
      ) : appView === 'journal' ? (
        activeJournal ? (
          <JournalView
            journal={activeJournal}
            allJournals={journals}
            onSelectJournal={(id) => setActiveJournalId(id)}
            onUpdateJournal={handleSaveJournal}
            onBackToNotes={() => setAppView('notes')}
            onOpenSidebar={() => setIsSidebarOpenMobile(true)}
          />
        ) : (
          <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#F4F4F6] dark:bg-[#121212] min-w-0">
            <div className="min-h-14 py-2 sm:py-0 sm:h-14 px-3 sm:px-6 border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-2 bg-white/80 dark:bg-neutral-900/80 backdrop-blur shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsSidebarOpenMobile(true)}
                  className="md:hidden shrink-0 p-1.5 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 text-slate-700 dark:text-slate-200 transition touch-manipulation"
                  title="Open Sidebar"
                  aria-label="Open Sidebar"
                >
                  <Menu className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                  Journals
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAppView('notes')}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition"
              >
                Back to Notes
              </button>
            </div>
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center select-none">
              <div className="text-4xl mb-3">📖</div>
              <h2 className="text-lg font-bold text-slate-700 dark:text-slate-300">No Journals Yet</h2>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                Create your first journal to start writing daily logs, templates, and reflections.
              </p>
              <button
                type="button"
                onClick={() => handleCreateJournal('My Journal', '#D97706')}
                className="mt-4 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
              >
                + Create Journal
              </button>
            </div>
          </div>
        )
      ) : appView === 'para' ? (
        <ParaVaultView
          items={paraItems}
          allNotes={notes}
          onSelectItem={() => {}}
          onSaveItem={handleSaveParaItem}
          onDeleteItem={handleDeleteParaItem}
          onOpenNote={(noteId) => {
            setActiveNoteId(noteId);
            setAppView('notes');
            setMobileView('note');
          }}
          onBackToNotes={() => setAppView('notes')}
          onOpenSidebar={() => setIsSidebarOpenMobile(true)}
        />
      ) : appView === 'crm' ? (
        <PersonalCRMView
          contacts={crmContacts}
          onSaveContact={handleSaveCrmContact}
          onDeleteContact={handleDeleteCrmContact}
          onBackToNotes={() => setAppView('notes')}
          onOpenSidebar={() => setIsSidebarOpenMobile(true)}
        />
      ) : (
        <>
          {/* Pane 2: Middle Notes List (Resizable & Collapsible on Desktop) */}
          {isNotesListCollapsedDesktop && (
            <button
              onClick={() => setIsNotesListCollapsedDesktop(false)}
              className="hidden md:flex fixed bottom-4 left-4 z-40 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 dark:bg-neutral-800/95 border border-black/10 dark:border-white/10 shadow-md text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-neutral-700 transition"
              title="Show All Notes List"
            >
              <Menu className="w-3.5 h-3.5" />
              <span>Notes</span>
            </button>
          )}
          <div
            style={{ width: isNotesListCollapsedDesktop ? undefined : notesListWidth }}
            className={`relative h-full ${
              mobileView === 'list' ? 'w-full flex' : 'hidden md:flex'
            } ${isNotesListCollapsedDesktop ? 'md:hidden' : ''} shrink-0 flex-col`}
          >
            {/* Search + Graph + Hide List toolbar */}
            <div className="flex items-center gap-1.5 px-2 pt-2 pb-1 shrink-0">
              <button
                onClick={() => setIsSearchOpen(true)}
                className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-xs text-slate-500 dark:text-slate-400 transition touch-manipulation"
              >
                <SearchIcon className="w-3.5 h-3.5" />
                <span className="flex-1 text-left">Search everything…</span>
                <kbd className="hidden sm:inline text-[9px] border border-black/10 dark:border-white/10 rounded px-1 py-0.5 font-mono">⌘K</kbd>
              </button>
              <button
                onClick={() => setIsGraphOpen(true)}
                title="Graph View"
                className="p-1.5 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-purple-100 dark:hover:bg-purple-950/40 text-slate-500 hover:text-purple-600 dark:hover:text-purple-400 transition touch-manipulation"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsNotesListCollapsedDesktop(true)}
                title="Hide Notes List"
                className="hidden md:flex p-1.5 rounded-lg bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition"
              >
                ‹
              </button>
            </div>
            <NotesList
              notes={notes}
              folders={folders}
              activeNoteId={activeNoteId}
              onSelectNote={handleSelectNote}
              onCreateNote={handleCreateNote}
              onRestoreNote={handleRestoreNote}
              selectedFilter={selectedFilter}
              onBackToFolders={() => setIsSidebarOpenMobile(true)}
              clusters={userPrefs.clusters}
              onUpdateClusters={(clusters) => updatePrefs({ clusters })}
            />
            {/* Desktop drag-resize handle */}
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                const startX = e.clientX;
                const startW = notesListWidth;
                const onMove = (ev: MouseEvent) => {
                  const next = Math.max(240, Math.min(520, startW + (ev.clientX - startX)));
                  setNotesListWidth(next);
                };
                const onUp = () => {
                  window.removeEventListener('mousemove', onMove);
                  window.removeEventListener('mouseup', onUp);
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
              }}
              className="hidden md:block absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-amber-400/50 transition z-10"
              title="Drag to resize notes list"
            />
          </div>

          {/* Pane 3: Singular Active Note Space */}
          <div
            className={`flex-1 flex flex-col h-full overflow-hidden bg-[#FBFBFB] dark:bg-[#181818] min-w-0 ${
              mobileView === 'note' ? 'flex w-full' : 'hidden md:flex'
            }`}
          >
        {activeNote ? (
          <div
            className={`flex-1 flex flex-col h-full overflow-hidden ${getFontFamilyClass(activeNote.fontFamily)}`}
            style={{
              backgroundColor: activeNote.pageColor || undefined
            }}
          >
            {/* Note Header & Action Controls */}
            <NoteHeader
              note={activeNote}
              allNotes={notes}
              folders={folders}
              openTabs={activeTabsNotes}
              activeNoteId={activeNote.id}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onSelectTab={handleSelectNote}
              onCloseTab={handleCloseTab}
              onUpdateNote={handleUpdateNote}
              onDeleteNote={handleDeleteNote}
              onRestoreNote={handleRestoreNote}
              onOpenReminderModal={() => setIsReminderOpen(true)}
              onBackToNotes={() => setMobileView('list')}
            />

            {/* Note Body: Notion Document Mode or OneNote Infinite Canvas Mode or Timeline or Split */}
            <div
              className="flex-1 overflow-y-auto relative scrollbar-thin"
              style={{ fontSize: `${activeNote.fontSize || 16}px` }}
            >
            {isNoteGraphModalOpen && (
              <NoteGraphConnector
                isModal
                activeNote={activeNote}
                allNotes={notes}
                onConnect={handleConnectNotes}
                onDisconnect={handleDisconnectNotes}
                onOpenNote={(id) => {
                  setActiveNoteId(id);
                  setMobileView('note');
                  setIsNoteGraphModalOpen(false);
                }}
                onClose={() => setIsNoteGraphModalOpen(false)}
              />
            )}

              {activeNote.viewMode === 'document' && (
                <BlockEditor
                  note={activeNote}
                  allNotes={notes}
                  onChange={(blocks: BlockItemType[]) =>
                    handleUpdateNote({ ...activeNote, blocks })
                  }
                  onNavigateSubpage={handleSelectNote}
                  onCreateSubpage={handleCreateSubpage}
                  onInlineTagsFound={handleInlineTagsFound}
                  onConnectNotes={handleConnectNotes}
                  onDisconnectNotes={handleDisconnectNotes}
                />
              )}

              {activeNote.viewMode === 'canvas' && (
                <InfiniteCanvas
                  note={activeNote}
                  onChange={(canvasElements: CanvasElement[]) =>
                    handleUpdateNote({ ...activeNote, canvasElements })
                  }
                />
              )}

              {activeNote.viewMode === 'timeline' && (
                <TimelineView
                  note={activeNote}
                  onChange={(blocks: BlockItemType[]) =>
                    handleUpdateNote({ ...activeNote, blocks })
                  }
                />
              )}

              {activeNote.viewMode === 'both' && (
                <div className="flex h-full w-full divide-x divide-black/10 dark:divide-white/10">
                  <div className="w-1/2 h-full overflow-y-auto scrollbar-thin">
                    <BlockEditor
                      note={activeNote}
                      allNotes={notes}
                      onChange={(blocks: BlockItemType[]) =>
                        handleUpdateNote({ ...activeNote, blocks })
                      }
                      onNavigateSubpage={handleSelectNote}
                      onCreateSubpage={handleCreateSubpage}
                      onInlineTagsFound={handleInlineTagsFound}
                    />
                  </div>
                  <div className="w-1/2 h-full relative">
                    <InfiniteCanvas
                      note={activeNote}
                      onChange={(canvasElements: CanvasElement[]) =>
                        handleUpdateNote({ ...activeNote, canvasElements })
                      }
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center select-none">
            <div className="text-4xl mb-3">📝</div>
            <h2 className="text-lg font-bold text-slate-700 dark:text-slate-300">No Note Selected</h2>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              Select a note from the middle list or click "+ New Note" to start writing.
            </p>
            <button
              onClick={handleCreateNote}
              className="mt-4 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-semibold shadow-sm transition"
            >
              + Create New Note
            </button>
          </div>
        )}
      </div>
      </>
      )}

      {/* Floating Mobile Sidebar Trigger (shown only on list view when sidebar is closed) */}
      {mobileView === 'list' && !isSidebarOpenMobile && sidebarMode === 'notes' && appView === 'notes' && (
        <button
          onClick={() => setIsSidebarOpenMobile(true)}
          className="fixed bottom-5 left-5 z-40 md:hidden p-3.5 rounded-full bg-amber-500 text-white shadow-apple-floating hover:bg-amber-600 active:scale-95 transition"
          title="Open Folders"
        >
          <Menu className="w-5 h-5" />
        </button>
      )}

      {/* Modals */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        notes={notes}
        folders={folders}
        gdriveConfig={gdriveConfig}
        onUpdateGDriveConfig={setGdriveConfig}
        onConnectDrive={handleConnectGoogleDrive}
        onSyncDrive={() => handleSyncDrive()}
        onRestoreVault={handleRestoreVault}
        onResetSampleData={handleResetSampleData}
        onEmptyTrash={handleEmptyTrash}
        enabledFeatures={userPrefs.enabledFeatures}
        onUpdateEnabledFeatures={(features) => updatePrefs({ enabledFeatures: features })}
      />

      <MCPModal
        isOpen={isMCPOpen}
        onClose={() => setIsMCPOpen(false)}
        mcpEngine={mcpEngine}
      />

      <APIExplorerModal
        isOpen={isAPIExplorerOpen}
        onClose={() => setIsAPIExplorerOpen(false)}
        apiServer={apiServer}
      />

      <ReminderModal
        isOpen={isReminderOpen}
        currentReminder={activeNote?.reminder}
        onSave={(reminder) => {
          if (activeNote) {
            handleUpdateNote({ ...activeNote, reminder });
          }
        }}
        onClose={() => setIsReminderOpen(false)}
      />
    </div>
  );
}
export default App;
