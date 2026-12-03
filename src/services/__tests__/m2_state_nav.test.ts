import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('canvas-confetti', () => ({
  default: () => {}
}));

import {
  cloneSampleData,
  createJournalBook,
  createNotebookEntity,
  createNotebookUnitEntity,
  removeNoteIdsFromNotebooksList,
  resolveStartupNoteState
} from '../../App';
import {
  JournalView,
  clampPageIndex,
  pushJournalHistory,
  applyJournalUndo,
  applyJournalRedo,
  clearJournalUndoRedoCache,
  JournalUndoRedoState,
  MAX_JOURNAL_UNDO_STACK
} from '../../components/journal/JournalView';
import { ParaVaultView, filterParaItems } from '../../components/para/ParaVaultView';
import { HabitTrackerView } from '../../components/habits/HabitTrackerView';
import { TodoHubView } from '../../components/todo/TodoHubView';
import { PersonalCRMView } from '../../components/crm/PersonalCRMView';
import { NotesList, filterNotes, sortNotes } from '../../components/layout/NotesList';
import { Sidebar, computeSidebarNoteCounts } from '../../components/layout/Sidebar';
import { dbService, ClearableStoreName } from '../indexedDb';
import {
  INITIAL_NOTES,
  INITIAL_FOLDERS,
  INITIAL_NOTEBOOKS,
  INITIAL_HABITS,
  INITIAL_TASKS,
  INITIAL_JOURNALS,
  INITIAL_PARA_ITEMS,
  INITIAL_CRM_CONTACTS
} from '../sampleData';
import { NoteItem } from '../../types/note';
import { JournalBook, ParaItem } from '../../types/lifeos';

function makeNote(overrides: Partial<NoteItem> = {}): NoteItem {
  return {
    id: 'n-1',
    title: 'Sample Note',
    isPinned: false,
    isArchived: false,
    isDeleted: false,
    tags: [],
    fontFamily: 'sans',
    fontSize: 16,
    viewMode: 'document',
    blocks: [{ id: 'b-1', type: 'paragraph', content: 'Hello world' }],
    canvasElements: [],
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides
  };
}

describe('M2 R3: Foreign Key Matching & Immutable Sample Cloning', () => {
  it('createJournalBook produces matching journalId on initial page', () => {
    const j = createJournalBook('Work Log', '#D97706', 1700000000000);
    expect(j.id).toMatch(/^journal-1700000000000-/);
    expect(j.pages.length).toBe(1);
    expect(j.pages[0].journalId).toBe(j.id);
    expect(j.pages[0].title).toBe('Table of Contents');
  });

  it('createNotebookEntity produces matching notebookId and unitId across hierarchy', () => {
    const nb = createNotebookEntity('Physics', '#7719AA', 1700000000000);
    expect(nb.id).toMatch(/^nb-1700000000000-/);
    expect(nb.units.length).toBe(1);
    expect(nb.units[0].notebookId).toBe(nb.id);
    expect(nb.units[0].chapters.length).toBe(1);
    expect(nb.units[0].chapters[0].notebookId).toBe(nb.id);
    expect(nb.units[0].chapters[0].unitId).toBe(nb.units[0].id);
  });

  it('createNotebookUnitEntity produces matching unitId and notebookId on initial chapter', () => {
    const unit = createNotebookUnitEntity('nb-parent', 'Unit Alpha', 1700000000000);
    expect(unit.id).toMatch(/^unit-1700000000000-/);
    expect(unit.notebookId).toBe('nb-parent');
    expect(unit.chapters.length).toBe(1);
    expect(unit.chapters[0].notebookId).toBe('nb-parent');
    expect(unit.chapters[0].unitId).toBe(unit.id);
  });

  it('cloneSampleData deep-clones INITIAL_* datasets without mutating originals', () => {
    const clonedNotes = cloneSampleData(INITIAL_NOTES);
    const clonedNotebooks = cloneSampleData(INITIAL_NOTEBOOKS);
    const clonedJournals = cloneSampleData(INITIAL_JOURNALS);
    const clonedPara = cloneSampleData(INITIAL_PARA_ITEMS);
    const clonedCrm = cloneSampleData(INITIAL_CRM_CONTACTS);

    clonedNotes[0].title = 'Mutated';
    clonedNotes[0].tags.push('mutated-tag');
    clonedNotebooks[0].units[0].chapters[0].pageIds.push('fake-page');
    clonedJournals[0].pages[0].title = 'Mutated TOC';
    clonedPara[0].tags.push('mutated');
    clonedCrm[0].name = 'Mutated Contact';

    expect(INITIAL_NOTES[0].title).not.toBe('Mutated');
    expect(INITIAL_NOTES[0].tags).not.toContain('mutated-tag');
    expect(INITIAL_NOTEBOOKS[0].units[0].chapters[0].pageIds).not.toContain('fake-page');
    expect(INITIAL_JOURNALS[0].pages[0].title).not.toBe('Mutated TOC');
    expect(INITIAL_PARA_ITEMS[0].tags).not.toContain('mutated');
    expect(INITIAL_CRM_CONTACTS[0].name).not.toBe('Mutated Contact');
  });
});

describe('M2 R3: Notebook pageIds Cleanup on Note Delete', () => {
  it('removes a single deleted note ID from chapter.pageIds', () => {
    const nbs = cloneSampleData(INITIAL_NOTEBOOKS);
    const targetId = nbs[0].units[0].chapters[0].pageIds[0];
    expect(targetId).toBeDefined();

    const { notebooks: updated, changed } = removeNoteIdsFromNotebooksList(nbs, [targetId], 99999);
    expect(changed).toBe(true);
    expect(updated[0].units[0].chapters[0].pageIds).not.toContain(targetId);
    expect(updated[0].units[0].chapters[0].updatedAt).toBe(99999);
  });

  it('removes multiple deleted note IDs across chapters and units', () => {
    const nbs = cloneSampleData(INITIAL_NOTEBOOKS);
    const id1 = nbs[0].units[0].chapters[0].pageIds[0];
    const id2 = nbs[0].units[0].chapters[1].pageIds[0];

    const { notebooks: updated, changed } = removeNoteIdsFromNotebooksList(nbs, [id1, id2]);
    expect(changed).toBe(true);
    for (const u of updated[0].units) {
      for (const c of u.chapters) {
        expect(c.pageIds).not.toContain(id1);
        expect(c.pageIds).not.toContain(id2);
      }
    }
  });

  it('returns changed=false and original reference when no IDs match', () => {
    const nbs = cloneSampleData(INITIAL_NOTEBOOKS);
    const res = removeNoteIdsFromNotebooksList(nbs, ['non-existent-id']);
    expect(res.changed).toBe(false);
    expect(res.notebooks).toBe(nbs);
  });
});

describe('M2 R4: Startup Note & OpenTabs Restoration', () => {
  const guide = makeNote({ id: 'note-master-guide', title: 'Master Guide' });
  const work = makeNote({ id: 'note-work', title: 'Work Note' });
  const personal = makeNote({ id: 'note-personal', title: 'Personal Note' });
  const trashed = makeNote({ id: 'note-trashed', title: 'Deleted Note', isDeleted: true });

  it('restores saved activeNoteId and openTabs instead of forcing note-master-guide', () => {
    const state = resolveStartupNoteState(
      [guide, work, personal],
      'note-work',
      ['note-personal', 'note-work']
    );
    expect(state.activeNoteId).toBe('note-work');
    expect(state.openTabs).toEqual(['note-personal', 'note-work']);
  });

  it('falls back to last valid open tab if saved activeNoteId was deleted', () => {
    const state = resolveStartupNoteState(
      [guide, work, trashed],
      'note-trashed',
      ['note-work', 'note-trashed']
    );
    expect(state.activeNoteId).toBe('note-work');
    expect(state.openTabs).toEqual(['note-work']);
  });

  it('falls back to note-master-guide only when no valid saved note or tabs exist', () => {
    const state = resolveStartupNoteState([work, guide], 'missing-id', ['note-trashed']);
    expect(state.activeNoteId).toBe('note-master-guide');
    expect(state.openTabs).toEqual(['note-master-guide']);
  });
});

describe('M2 R3: IndexedDB clearStore', () => {
  const originalIndexedDB = (globalThis as any).indexedDB;

  afterEach(() => {
    (globalThis as any).indexedDB = originalIndexedDB;
  });

  it('clears the specified entity store while preserving settings store', async () => {
    const stores: Record<string, Map<string, any>> = {
      notes: new Map([['n1', { id: 'n1' }]]),
      folders: new Map([['f1', { id: 'f1' }]]),
      settings: new Map([['darkMode', { key: 'darkMode', value: true }]]),
      habits: new Map([['h1', { id: 'h1' }]]),
      tasks: new Map([['t1', { id: 't1' }]]),
      journals: new Map([['j1', { id: 'j1' }]]),
      para: new Map([['p1', { id: 'p1' }]]),
      crm: new Map([['c1', { id: 'c1' }]])
    };

    const fakeDb = {
      objectStoreNames: {
        contains: (name: string) => name in stores
      },
      transaction: (storeName: string) => {
        const tx: any = {
          oncomplete: null,
          onerror: null,
          error: null,
          objectStore: () => ({
            clear: () => {
              stores[storeName].clear();
              queueMicrotask(() => tx.oncomplete?.());
            }
          })
        };
        return tx;
      }
    };

    (globalThis as any).indexedDB = {
      open: () => {
        const req: any = { result: fakeDb, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      }
    };

    const clearable: ClearableStoreName[] = [
      'notes',
      'folders',
      'habits',
      'tasks',
      'journals',
      'para',
      'crm'
    ];
    for (const storeName of clearable) {
      await dbService.clearStore(storeName);
      expect(stores[storeName].size).toBe(0);
    }
    expect(stores.settings.get('darkMode')?.value).toBe(true);
  });
});

describe('M2 R3: JournalView Page Clamping & Undo/Redo Helpers', () => {
  beforeEach(() => {
    clearJournalUndoRedoCache();
  });

  it('clamps page indices safely across empty, negative, and oversized inputs', () => {
    expect(clampPageIndex(0, 0)).toBe(0);
    expect(clampPageIndex(3, 0)).toBe(0);
    expect(clampPageIndex(-2, 5)).toBe(0);
    expect(clampPageIndex(2, 5)).toBe(2);
    expect(clampPageIndex(10, 5)).toBe(4);
    expect(clampPageIndex(Number.NaN, 5)).toBe(0);
  });

  it('pushes journal history, clears redoStack, and enforces max stack cap', () => {
    const baseJournal = cloneSampleData(INITIAL_JOURNALS[0]);
    let state: JournalUndoRedoState = { undoStack: [], redoStack: [baseJournal] };

    for (let i = 0; i < MAX_JOURNAL_UNDO_STACK + 5; i++) {
      const snapshot = { ...baseJournal, title: `Edit ${i}` };
      state = pushJournalHistory(state, snapshot);
    }

    expect(state.undoStack.length).toBe(MAX_JOURNAL_UNDO_STACK);
    expect(state.redoStack.length).toBe(0);
    expect(state.undoStack[0].title).toBe(`Edit ${MAX_JOURNAL_UNDO_STACK + 4}`);
  });

  it('applies undo and redo immutably without mutating snapshots', () => {
    const v1: JournalBook = { ...cloneSampleData(INITIAL_JOURNALS[0]), title: 'V1' };
    const v2: JournalBook = { ...cloneSampleData(INITIAL_JOURNALS[0]), title: 'V2' };

    const pushed = pushJournalHistory({ undoStack: [], redoStack: [] }, v1);
    const undone = applyJournalUndo(pushed, v2);
    expect(undone).not.toBeNull();
    expect(undone!.nextJournal.title).toBe('V1');
    expect(undone!.nextState.undoStack.length).toBe(0);
    expect(undone!.nextState.redoStack.length).toBe(1);
    expect(undone!.nextState.redoStack[0].title).toBe('V2');

    const redone = applyJournalRedo(undone!.nextState, undone!.nextJournal);
    expect(redone).not.toBeNull();
    expect(redone!.nextJournal.title).toBe('V2');
    expect(redone!.nextState.undoStack.length).toBe(1);
    expect(redone!.nextState.redoStack.length).toBe(0);

    expect(applyJournalUndo({ undoStack: [], redoStack: [] }, v1)).toBeNull();
    expect(applyJournalRedo({ undoStack: [], redoStack: [] }, v1)).toBeNull();
  });

  it('clearJournalUndoRedoCache clears localStorage keys safely', () => {
    const store = new Map<string, string>([
      ['omninotes:journal-undo-redo:j1', '{"undoStack":[],"redoStack":[]}'],
      ['unrelated-key', 'keep-me']
    ]);
    const originalLS = (globalThis as any).localStorage;
    (globalThis as any).localStorage = {
      get length() {
        return store.size;
      },
      key: (idx: number) => Array.from(store.keys())[idx] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      }
    };

    try {
      clearJournalUndoRedoCache();
      expect(store.has('omninotes:journal-undo-redo:j1')).toBe(false);
      expect(store.get('unrelated-key')).toBe('keep-me');
    } finally {
      (globalThis as any).localStorage = originalLS;
    }
  });
});

describe('M2 R3/R4: Filtering, Sorting & Sidebar Counts', () => {
  it('filterParaItems filters by all vs specific ParaType', () => {
    const items = cloneSampleData(INITIAL_PARA_ITEMS) as ParaItem[];
    expect(filterParaItems(items, 'all').length).toBe(items.length);
    const projects = filterParaItems(items, 'project');
    expect(projects.length).toBeGreaterThan(0);
    expect(projects.every((p) => p.type === 'project')).toBe(true);
  });

  it('filterNotes hides archived notes under all, keeps under archive, and respects search under all', () => {
    const active = makeNote({ id: 'n-active', title: 'Roadmap', isArchived: false });
    const archived = makeNote({ id: 'n-arch', title: 'Archived Roadmap', isArchived: true });
    const deleted = makeNote({ id: 'n-del', title: 'Deleted Roadmap', isDeleted: true });
    const list = [active, archived, deleted];

    expect(filterNotes(list, 'all').map((n) => n.id)).toEqual(['n-active']);
    expect(filterNotes(list, 'all', 'Roadmap').map((n) => n.id)).toEqual(['n-active']);
    expect(filterNotes(list, 'archive').map((n) => n.id)).toEqual(['n-arch']);
    expect(filterNotes(list, 'trash').map((n) => n.id)).toEqual(['n-del']);
  });

  it('sortNotes puts pinned notes first except in trash', () => {
    const olderPinned = makeNote({ id: 'p', title: 'B', isPinned: true, updatedAt: 100 });
    const newerUnpinned = makeNote({ id: 'u', title: 'A', isPinned: false, updatedAt: 500 });

    expect(sortNotes([newerUnpinned, olderPinned], 'updated', 'all').map((n) => n.id)).toEqual([
      'p',
      'u'
    ]);
    expect(sortNotes([newerUnpinned, olderPinned], 'updated', 'trash').map((n) => n.id)).toEqual([
      'u',
      'p'
    ]);
  });

  it('computeSidebarNoteCounts matches NotesList All Notes count by excluding archived and deleted notes', () => {
    const notes = [
      makeNote({ id: '1' }),
      makeNote({ id: '2', isArchived: true }),
      makeNote({ id: '3', isDeleted: true }),
      makeNote({ id: '4', isPinned: true })
    ];
    const counts = computeSidebarNoteCounts(notes);
    expect(counts.allNotesCount).toBe(filterNotes(notes, 'all').length);
    expect(counts.allNotesCount).toBe(2);
    expect(counts.archiveCount).toBe(1);
    expect(counts.trashCount).toBe(1);
    expect(counts.pinnedCount).toBe(1);
  });
});

describe('M2 R3/R4: SSR Verification of Views & Navigation', () => {
  it('ParaVaultView renders mobile Menu button and honors activeFilter prop', () => {
    const html = renderToStaticMarkup(
      React.createElement(ParaVaultView, {
        items: INITIAL_PARA_ITEMS,
        allNotes: INITIAL_NOTES,
        activeFilter: 'project',
        onSelectItem: () => {},
        onSaveItem: () => {},
        onDeleteItem: () => {},
        onOpenSidebar: () => {}
      })
    );
    expect(html).toContain('aria-label="Open Sidebar"');
    const firstProject = INITIAL_PARA_ITEMS.find((p) => p.type === 'project')!;
    const firstArchive = INITIAL_PARA_ITEMS.find((p) => p.type === 'archive')!;
    expect(html).toContain(firstProject.title);
    expect(html).not.toContain(firstArchive.title);
  });

  it('PersonalCRMView, HabitTrackerView, and TodoHubView render mobile Menu button', () => {
    const crmHtml = renderToStaticMarkup(
      React.createElement(PersonalCRMView, {
        contacts: INITIAL_CRM_CONTACTS,
        onSaveContact: () => {},
        onDeleteContact: () => {},
        onOpenSidebar: () => {}
      })
    );
    const habitsHtml = renderToStaticMarkup(
      React.createElement(HabitTrackerView, {
        habits: INITIAL_HABITS,
        onSaveHabit: () => {},
        onDeleteHabit: () => {},
        onOpenSidebar: () => {}
      })
    );
    const todoHtml = renderToStaticMarkup(
      React.createElement(TodoHubView, {
        tasks: INITIAL_TASKS,
        onSaveTask: () => {},
        onDeleteTask: () => {},
        onOpenSidebar: () => {}
      })
    );

    expect(crmHtml).toContain('aria-label="Open Sidebar"');
    expect(habitsHtml).toContain('aria-label="Open Sidebar"');
    expect(todoHtml).toContain('aria-label="Open Sidebar"');
  });

  it('JournalView renders safe empty state when journal is undefined and renders Undo/Redo + ruling classes when populated', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(JournalView, {
        journal: undefined,
        allJournals: [],
        onSelectJournal: () => {},
        onUpdateJournal: () => {},
        onOpenSidebar: () => {},
        onBackToNotes: () => {}
      })
    );
    expect(emptyHtml).toContain('No Journal Selected');
    expect(emptyHtml).toContain('aria-label="Open Sidebar"');

    const ruledJournal: JournalBook = {
      ...cloneSampleData(INITIAL_JOURNALS[0]),
      viewMode: 'scroll',
      pages: [
        {
          ...cloneSampleData(INITIAL_JOURNALS[0].pages[0]),
          paperRuling: 'ruled'
        },
        {
          ...cloneSampleData(INITIAL_JOURNALS[0].pages[1] || INITIAL_JOURNALS[0].pages[0]),
          id: 'p-grid',
          paperRuling: 'grid'
        }
      ]
    };

    const journalHtml = renderToStaticMarkup(
      React.createElement(JournalView, {
        journal: ruledJournal,
        allJournals: [ruledJournal],
        onSelectJournal: () => {},
        onUpdateJournal: () => {},
        onOpenSidebar: () => {}
      })
    );
    expect(journalHtml).toContain('aria-label="Open Sidebar"');
    expect(journalHtml).toContain('aria-label="Undo"');
    expect(journalHtml).toContain('aria-label="Redo"');
    expect(journalHtml).toContain('bg-lined-paper');
    expect(journalHtml).toContain('bg-grid-paper');
  });

  it('Sidebar All Notes badge matches NotesList excluding archived notes', () => {
    const notes = [
      makeNote({ id: 'n1', title: 'Visible Note' }),
      makeNote({ id: 'n2', title: 'Archived Note', isArchived: true }),
      makeNote({ id: 'n3', title: 'Deleted Note', isDeleted: true })
    ];

    const notesListHtml = renderToStaticMarkup(
      React.createElement(NotesList, {
        notes,
        folders: INITIAL_FOLDERS,
        activeNoteId: null,
        onSelectNote: () => {},
        onCreateNote: () => {},
        selectedFilter: 'all'
      })
    );
    expect(notesListHtml).toContain('Visible Note');
    expect(notesListHtml).not.toContain('Archived Note');
    expect(notesListHtml).toContain('1 note');

    const sidebarHtml = renderToStaticMarkup(
      React.createElement(Sidebar, {
        notes,
        folders: INITIAL_FOLDERS,
        sidebarMode: 'notes',
        onSidebarModeChange: () => {},
        selectedFilter: 'all',
        onSelectFilter: () => {},
        onCreateFolder: () => {},
        onDeleteFolder: () => {},
        onOpenSettings: () => {},
        onOpenMCPModal: () => {},
        isDarkMode: false,
        onToggleDarkMode: () => {},
        isDriveConnected: false
      })
    );
    expect(sidebarHtml).toContain('All Notes');
    expect(sidebarHtml).toMatch(/All Notes<\/span><\/div><span[^>]*>1<\/span>/);
  });
});
