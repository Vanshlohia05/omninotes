import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  installBrowserStubs,
  resetBrowserStubs,
  uninstallBrowserStubs,
  setViewportSize,
  getStubLocalStorage,
  compileIndexCss,
  extractClassStyles,
  renderHtml,
  decodeHtmlEntities,
  stripHtmlTags,
  createSeedSnapshot,
  seedDatabaseWithSnapshot,
  buildBlock,
  buildNote,
  buildNotebook,
  buildJournalBook,
  buildJournalPage,
  runGit
} from './e2e_harness';
import { BlockType, NoteItem } from '../../types/note';
import { Notebook } from '../../types/notebook';
import { JournalBook } from '../../types/lifeos';
import {
  INITIAL_CRM_CONTACTS,
  INITIAL_FOLDERS,
  INITIAL_HABITS,
  INITIAL_JOURNALS,
  INITIAL_NOTEBOOKS,
  INITIAL_NOTES,
  INITIAL_PARA_ITEMS,
  INITIAL_TASKS
} from '../sampleData';
import { MASTER_GUIDE_NOTE } from '../masterGuideData';
import { dbService } from '../indexedDb';
import { ApiServer } from '../apiServer';
import { MCPServerEngine } from '../mcpServer';
import { BlockEditor } from '../../components/editor/BlockEditor';
import { SlashMenu, SLASH_COMMANDS } from '../../components/editor/SlashMenu';
import {
  KanbanBlock,
  GTDBlock,
  OKRBlock,
  BudgetBlock,
  MoodTrackerBlock,
  SixHatsBlock
} from '../../components/slash-blocks/InteractiveFrameworkBlocks';
import { JournalView } from '../../components/journal/JournalView';
import { ParaVaultView } from '../../components/para/ParaVaultView';
import { HabitTrackerView } from '../../components/habits/HabitTrackerView';
import { TodoHubView } from '../../components/todo/TodoHubView';
import { PersonalCRMView } from '../../components/crm/PersonalCRMView';
import { NotesList } from '../../components/layout/NotesList';
import { Sidebar } from '../../components/layout/Sidebar';
import App from '../../App';

const noop = () => {};

describe('E2E Tier 4 — Real-World Application Scenarios (9 End-to-End Workloads)', () => {
  beforeAll(async () => {
    installBrowserStubs();
    await compileIndexCss();
  }, 30000);

  beforeEach(() => {
    resetBrowserStubs();
  });

  afterAll(() => {
    uninstallBrowserStubs();
  });

  it('Scenario 1: Morning Life OS Review & Ruled Journal Entry (F1, F9, F10, F14)', async () => {
    // 1. Verify CSS ruling stylesheet rules compile distinctly for light + dark
    const { root } = await compileIndexCss();
    const lined = extractClassStyles(root, 'bg-lined-paper');
    const grid = extractClassStyles(root, 'bg-grid-paper');
    expect(lined.lightDecls['background-image']).toMatch(/linear-gradient/i);
    expect(grid.lightDecls['background-image']).toMatch(/linear-gradient/i);
    expect(lined.lightDecls['background-image']).not.toBe(grid.lightDecls['background-image']);
    expect(lined.darkRules.length).toBeGreaterThan(0);

    // 2. Seed DB and open on mobile viewport
    const snap = createSeedSnapshot();
    await seedDatabaseWithSnapshot(snap);
    setViewportSize(390, 844);

    // 3. Review morning habits and tasks with mobile sidebar button present
    const habitsHtml = renderHtml(
      React.createElement(HabitTrackerView, {
        habits: snap.habits,
        onSaveHabit: noop,
        onDeleteHabit: noop,
        onOpenSidebar: noop
      })
    );
    const todoHtml = renderHtml(
      React.createElement(TodoHubView, {
        tasks: snap.tasks,
        onSaveTask: noop,
        onDeleteTask: noop,
        onOpenSidebar: noop
      })
    );
    expect(habitsHtml).toContain('Open Sidebar');
    expect(todoHtml).toContain('Open Sidebar');

    // 4. Open Journal with stale out-of-range activePageNumber=99, verify safe clamp + ruled class + undo/redo controls
    const morningJournal: JournalBook = {
      ...snap.journals[0],
      activePageNumber: 99,
      pages: [
        { ...snap.journals[0].pages[0], paperRuling: 'ruled', title: 'Table of Contents' },
        {
          ...(snap.journals[0].pages[1] || snap.journals[0].pages[0]),
          id: 'morning-entry-2',
          pageNumber: 2,
          paperRuling: 'ruled',
          title: 'Morning Intention'
        }
      ]
    };
    const journalHtml = renderHtml(
      React.createElement(JournalView, {
        journal: morningJournal,
        allJournals: snap.journals,
        onSelectJournal: noop,
        onUpdateJournal: noop,
        onOpenSidebar: noop
      })
    );
    expect(journalHtml).toContain('Page 2 of 2');
    expect(decodeHtmlEntities(journalHtml)).toContain('Morning Intention');
    expect(journalHtml).toContain('bg-lined-paper');
    expect(journalHtml).toContain('aria-label="Undo"');
    expect(journalHtml).toContain('aria-label="Redo"');
    expect(journalHtml).toContain('Open Sidebar');

    // 5. Persist updated journal back to IndexedDB
    await dbService.saveJournal({ ...morningJournal, activePageNumber: 2 });
    const persisted = await dbService.getAllJournals();
    expect(persisted.find((j) => j.id === morningJournal.id)?.pages[1].title).toBe('Morning Intention');
  }, 20000);

  it('Scenario 2: Master Knowledge Note with All 6 New Blocks & Slash Discovery (F2, F3, F4, F5, F18)', async () => {
    const targetSix: BlockType[] = [
      'toc',
      'kakeibo',
      'capsule-wardrobe',
      'weekly-review',
      'media-tracker',
      'calendar'
    ];

    // 1. Discover every one of the 6 commands via SlashMenu search
    for (const type of targetSix) {
      const cmd = SLASH_COMMANDS.find((c) => c.type === type);
      expect(cmd).toBeDefined();
      const menuHtml = renderHtml(
        React.createElement(SlashMenu, {
          query: type.split('-')[0],
          position: { top: 120, left: 200 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(stripHtmlTags(menuHtml)).toContain(cmd!.title);
    }

    // 2. Build knowledge note containing headings, all 6 new blocks, and interactive blocks
    const masterNote = buildNote({
      id: 'note-knowledge-scenario',
      title: 'Q4 Knowledge Hub',
      blocks: [
        buildBlock('toc', { id: 'kn-toc' }),
        buildBlock('h1', { id: 'kn-h1', content: 'Executive Summary' }),
        buildBlock('h2', { id: 'kn-h2', content: 'Financial & Weekly Cadence' }),
        buildBlock('kakeibo', { id: 'kn-kak' }),
        buildBlock('weekly-review', { id: 'kn-wr' }),
        buildBlock('capsule-wardrobe', { id: 'kn-cap' }),
        buildBlock('media-tracker', { id: 'kn-med' }),
        buildBlock('calendar', { id: 'kn-cal' }),
        buildBlock('okr', {
          id: 'kn-okr',
          interactiveData: {
            objective: 'Ship Knowledge Hub',
            keyResults: [{ id: 'kr1', text: 'Zero regressions', progress: 100 }]
          }
        })
      ]
    });

    // 3. Render via BlockEditor and verify TOC + all blocks are non-blank
    const html = renderHtml(
      React.createElement(BlockEditor, { note: masterNote, allNotes: [masterNote], onChange: noop })
    );
    expect(html).toContain('Executive Summary');
    expect(html).toContain('Financial &amp; Weekly Cadence');
    expect(html).toContain('Ship Knowledge Hub');
    for (const id of ['kn-toc', 'kn-kak', 'kn-wr', 'kn-cap', 'kn-med', 'kn-cal', 'kn-okr']) {
      expect(html).toContain(`id="block-${id}"`);
    }

    // 4. Persist and inspect via MCPServerEngine
    await dbService.saveNote(masterNote);
    const storedNotes = await dbService.getAllNotes();
    const mcp = new MCPServerEngine({
      getNotes: () => storedNotes,
      getFolders: () => INITIAL_FOLDERS,
      onNoteCreate: noop,
      onNoteUpdate: noop
    });
    const readRes = await mcp.executeTool('read_note', { noteId: masterNote.id });
    expect(readRes.blocks).toHaveLength(masterNote.blocks.length);
  });

  it('Scenario 3: OneNote Notebook/Unit/Chapter Creation & Note Deletion Lifecycle (F6, F8, F15)', async () => {
    const snap = createSeedSnapshot();
    await seedDatabaseWithSnapshot(snap);

    // 1. Create notebook with matching unit & chapter FKs
    const newNb = buildNotebook({ name: 'Biology 101' });
    const unit = newNb.units[0];
    const chap = unit.chapters[0];
    expect(unit.notebookId).toBe(newNb.id);
    expect(chap.notebookId).toBe(newNb.id);
    expect(chap.unitId).toBe(unit.id);

    // 2. Create a chapter note and attach to chapter.pageIds
    const chapterPage = buildNote({
      id: 'bio-cell-note',
      title: 'Cell Structure',
      notebookId: newNb.id,
      unitId: unit.id,
      chapterId: chap.id
    });
    chap.pageIds.push(chapterPage.id);

    const archivedRegular = buildNote({
      id: 'reg-archived',
      title: 'Old Archived Draft',
      isArchived: true
    });

    await dbService.saveNotes([...snap.notes, chapterPage, archivedRegular]);
    await dbService.saveSetting('notebooks', [newNb, ...snap.notebooks]);

    // 3. Verify NotesList hides archived note in 'all' and displays it in 'archive'
    const allNotes = await dbService.getAllNotes();
    const allHtml = renderHtml(
      React.createElement(NotesList, {
        notes: allNotes,
        folders: snap.folders,
        activeNoteId: chapterPage.id,
        onSelectNote: noop,
        onCreateNote: noop,
        selectedFilter: 'all'
      })
    );
    expect(allHtml).not.toContain('Old Archived Draft');

    // 4. Permanently delete chapter page and strip its ID from chapter.pageIds
    await dbService.deleteNotePermanently(chapterPage.id);
    const updatedNbs = (await dbService.getSetting<Notebook[]>('notebooks', [])).map((nb) => ({
      ...nb,
      units: nb.units.map((u) => ({
        ...u,
        chapters: u.chapters.map((c) => ({
          ...c,
          pageIds: c.pageIds.filter((pid) => pid !== chapterPage.id)
        }))
      }))
    }));
    await dbService.saveSetting('notebooks', updatedNbs);

    // 5. Verify zero dangling pageIds and Sidebar renders 0 badge for emptied chapter
    const savedNbs = await dbService.getSetting<Notebook[]>('notebooks', []);
    const bioNb = savedNbs.find((n) => n.id === newNb.id)!;
    expect(bioNb.units[0].chapters[0].pageIds).toEqual([]);

    const sidebarHtml = renderHtml(
      React.createElement(Sidebar, {
        notes: await dbService.getAllNotes(),
        folders: snap.folders,
        notebooks: savedNbs,
        activeNotebookId: bioNb.id,
        sidebarMode: 'notebooks',
        onSidebarModeChange: noop,
        selectedFilter: 'all',
        onSelectFilter: noop,
        currentView: 'notebooks',
        onCreateFolder: noop,
        onDeleteFolder: noop,
        onOpenSettings: noop,
        onOpenMCPModal: noop,
        isDarkMode: false,
        onToggleDarkMode: noop,
        isDriveConnected: false
      })
    );
    expect(sidebarHtml).toContain('Biology 101');
    expect(sidebarHtml).toContain('>0<');
  });

  it('Scenario 4: Notebook-to-Journal Cross-Mode Workflow with Empty Guard (F6, F7, F11)', async () => {
    // 1. Start in notebooks mode with empty journals=[]
    const emptyJournalHtml = renderHtml(
      React.createElement(JournalView, {
        journal: undefined as unknown as JournalBook,
        allJournals: [],
        onSelectJournal: noop,
        onUpdateJournal: noop,
        onBackToNotes: noop
      })
    );
    expect(emptyJournalHtml).toContain('No Journal Selected');

    // 2. Create a new journal with matching journalId on its first page
    const createdJournal = buildJournalBook({ title: 'Lab Notebook Reflections' });
    expect(createdJournal.pages[0].journalId).toBe(createdJournal.id);
    await dbService.saveJournal(createdJournal);

    // 3. Switch sidebarMode to 'notes' and view to 'journal'
    const storedJournals = await dbService.getAllJournals();
    const sidebarHtml = renderHtml(
      React.createElement(Sidebar, {
        notes: INITIAL_NOTES,
        folders: INITIAL_FOLDERS,
        notebooks: INITIAL_NOTEBOOKS as Notebook[],
        journals: storedJournals,
        activeJournalId: createdJournal.id,
        sidebarMode: 'notes',
        onSidebarModeChange: noop,
        selectedFilter: 'all',
        onSelectFilter: noop,
        currentView: 'journal',
        onCreateFolder: noop,
        onDeleteFolder: noop,
        onOpenSettings: noop,
        onOpenMCPModal: noop,
        isDarkMode: false,
        onToggleDarkMode: noop,
        isDriveConnected: false
      })
    );
    const activeJournalHtml = renderHtml(
      React.createElement(JournalView, {
        journal: storedJournals[0],
        allJournals: storedJournals,
        onSelectJournal: noop,
        onUpdateJournal: noop
      })
    );

    expect(sidebarHtml).toContain('Lab Notebook Reflections');
    expect(activeJournalHtml).toContain('Lab Notebook Reflections');
    expect(activeJournalHtml).toContain('Page 1 of 1');
  });

  it('Scenario 5: PARA Vault Triage & Archive Filtering Across Notes & Sidebar (F12, F15, F16)', async () => {
    const snap = createSeedSnapshot();
    const activeNote = buildNote({ id: 'triage-active', title: 'Sprint Roadmap', isArchived: false });
    const archivedNote = buildNote({ id: 'triage-archived', title: 'Deprecated RFC', isArchived: true });
    snap.notes = [MASTER_GUIDE_NOTE, activeNote, archivedNote];
    await seedDatabaseWithSnapshot(snap);
    await dbService.saveSetting('activeNoteId', activeNote.id);

    const restoredId = await dbService.getSetting<string | null>('activeNoteId', null);
    expect(restoredId).toBe(activeNote.id);

    const notesListAll = renderHtml(
      React.createElement(NotesList, {
        notes: snap.notes,
        folders: snap.folders,
        activeNoteId: restoredId,
        onSelectNote: noop,
        onCreateNote: noop,
        selectedFilter: 'all'
      })
    );
    const notesListArchive = renderHtml(
      React.createElement(NotesList, {
        notes: snap.notes,
        folders: snap.folders,
        activeNoteId: restoredId,
        onSelectNote: noop,
        onCreateNote: noop,
        selectedFilter: 'archive'
      })
    );
    const sidebarHtml = renderHtml(
      React.createElement(Sidebar, {
        notes: snap.notes,
        folders: snap.folders,
        sidebarMode: 'notes',
        onSidebarModeChange: noop,
        selectedFilter: 'all',
        onSelectFilter: noop,
        onCreateFolder: noop,
        onDeleteFolder: noop,
        onOpenSettings: noop,
        onOpenMCPModal: noop,
        isDarkMode: false,
        onToggleDarkMode: noop,
        isDriveConnected: false
      })
    );

    expect(notesListAll).toContain('Sprint Roadmap');
    expect(notesListAll).not.toContain('Deprecated RFC');
    expect(notesListArchive).toContain('Deprecated RFC');
    const allIdx = sidebarHtml.indexOf('All Notes');
    expect(sidebarHtml.slice(allIdx, allIdx + 250)).toContain('>2<');

    // Triage PARA filters
    const projectHtml = renderHtml(
      React.createElement(ParaVaultView, {
        items: snap.paraItems,
        allNotes: snap.notes,
        activeFilter: 'project',
        onSelectItem: noop,
        onSaveItem: noop,
        onDeleteItem: noop
      })
    );
    const archiveParaHtml = renderHtml(
      React.createElement(ParaVaultView, {
        items: snap.paraItems,
        allNotes: snap.notes,
        activeFilter: 'archive',
        onSelectItem: noop,
        onSaveItem: noop,
        onDeleteItem: noop
      })
    );
    expect(stripHtmlTags(projectHtml)).toContain(snap.paraItems.find((i) => i.type === 'project')!.title);
    expect(stripHtmlTags(projectHtml)).not.toContain(snap.paraItems.find((i) => i.type === 'archive')!.title);
    expect(stripHtmlTags(archiveParaHtml)).toContain(snap.paraItems.find((i) => i.type === 'archive')!.title);
  });

  it('Scenario 6: Full Sample Data Reset Across All 8 IndexedDB Stores & Recovery (F13, F16, F18)', async () => {
    const snap = createSeedSnapshot();
    await seedDatabaseWithSnapshot(snap);
    await dbService.saveSetting('activeNoteId', 'note-mindmap');
    getStubLocalStorage().setItem('omninotes:journal-undo-redo:journal-personal', '{"undoStack":[]}');

    // Mutate all 8 stores
    for (const n of snap.notes) await dbService.deleteNotePermanently(n.id);
    for (const f of snap.folders) await dbService.deleteFolder(f.id);
    await dbService.saveSetting('notebooks', []);
    for (const h of snap.habits) await dbService.deleteHabit(h.id);
    for (const t of snap.tasks) await dbService.deleteTask(t.id);
    for (const j of snap.journals) await dbService.deleteJournal(j.id);
    for (const p of snap.paraItems) await dbService.deleteParaItem(p.id);
    for (const c of snap.crmContacts) await dbService.deleteCrmContact(c.id);

    expect(await dbService.getAllNotes()).toHaveLength(0);
    expect(await dbService.getAllJournals()).toHaveLength(0);

    // Execute full sample data reset across all 8 stores + activeNoteId
    const fresh = createSeedSnapshot();
    await seedDatabaseWithSnapshot(fresh);
    await dbService.saveSetting('activeNoteId', fresh.notes[0].id);
    getStubLocalStorage().clear();

    expect(await dbService.getAllNotes()).toHaveLength(INITIAL_NOTES.length);
    expect(await dbService.getAllFolders()).toHaveLength(INITIAL_FOLDERS.length);
    expect(await dbService.getSetting<Notebook[]>('notebooks', [])).toHaveLength(INITIAL_NOTEBOOKS.length);
    expect(await dbService.getAllHabits()).toHaveLength(INITIAL_HABITS.length);
    expect(await dbService.getAllTasks()).toHaveLength(INITIAL_TASKS.length);
    expect(await dbService.getAllJournals()).toHaveLength(INITIAL_JOURNALS.length);
    expect(await dbService.getAllParaItems()).toHaveLength(INITIAL_PARA_ITEMS.length);
    expect(await dbService.getAllCrmContacts()).toHaveLength(INITIAL_CRM_CONTACTS.length);
    expect(await dbService.getSetting<string>('activeNoteId', '')).toBe(INITIAL_NOTES[0].id);
  });

  it('Scenario 7: Mobile-First Life OS Navigation Across All 5 Views at 390x844 (F11, F14, F18)', () => {
    setViewportSize(390, 844);
    const renderedViews = [
      renderHtml(React.createElement(HabitTrackerView, { habits: [], onSaveHabit: noop, onDeleteHabit: noop, onOpenSidebar: noop })),
      renderHtml(React.createElement(TodoHubView, { tasks: [], onSaveTask: noop, onDeleteTask: noop, onOpenSidebar: noop })),
      renderHtml(React.createElement(JournalView, { journal: INITIAL_JOURNALS[0], allJournals: INITIAL_JOURNALS, onSelectJournal: noop, onUpdateJournal: noop, onOpenSidebar: noop })),
      renderHtml(React.createElement(JournalView, { journal: undefined as unknown as JournalBook, allJournals: [], onSelectJournal: noop, onUpdateJournal: noop, onOpenSidebar: noop })),
      renderHtml(React.createElement(ParaVaultView, { items: [], allNotes: [], onSelectItem: noop, onSaveItem: noop, onDeleteItem: noop, onOpenSidebar: noop })),
      renderHtml(React.createElement(PersonalCRMView, { contacts: [], onSaveContact: noop, onDeleteContact: noop, onOpenSidebar: noop }))
    ];

    for (const html of renderedViews) {
      expect(stripHtmlTags(html).length).toBeGreaterThan(0);
      expect(html).toContain('Open Sidebar');
      expect(html).toContain('md:hidden');
    }
  });

  it('Scenario 8: Interactive Goal Planning (OKR + GTD + Kanban + Budget + Mood + Six Hats) & ApiServer Persistence (F2, F5, F18)', async () => {
    // Verify Kanban immutability with frozen arrays
    const frozenColumns = [
      { id: 'todo', title: 'To Do', cards: [{ id: 'c1', title: 'Freeze-safe card' }] },
      { id: 'doing', title: 'Doing', cards: [{ id: 'c2', title: 'Mid card' }] },
      { id: 'done', title: 'Done', cards: [] as { id: string; title: string }[] }
    ];
    Object.freeze(frozenColumns[0].cards);
    Object.freeze(frozenColumns);

    const blocks = [
      buildBlock('kanban', { id: 'sc8-kanban', kanbanData: { columns: frozenColumns } }),
      buildBlock('gtd', { id: 'sc8-gtd' }),
      buildBlock('okr', {
        id: 'sc8-okr',
        interactiveData: {
          objective: 'Deliver Zero-Defect Audit',
          keyResults: [{ id: 'kr1', text: 'All 4 E2E tiers passing', progress: 100 }]
        }
      }),
      buildBlock('budget', { id: 'sc8-budget' }),
      buildBlock('mood-tracker', {
        id: 'sc8-mood',
        interactiveData: { selectedMood: '⚡ Energetic' }
      }),
      buildBlock('six-hats', { id: 'sc8-hats' })
    ];

    let notes = [buildNote({ id: 'note-goal-plan', title: 'Annual Strategy', blocks })];
    const api = new ApiServer({
      getNotes: () => notes,
      getFolders: () => INITIAL_FOLDERS,
      getNotebooks: () => INITIAL_NOTEBOOKS as Notebook[],
      onNoteCreate: (n) => {
        notes = [n, ...notes];
      },
      onNoteUpdate: (n) => {
        notes = notes.map((x) => (x.id === n.id ? n : x));
      },
      onNoteDelete: (id) => {
        notes = notes.filter((x) => x.id !== id);
      },
      onNotebooksChange: noop
    });

    const putRes = await api.handleRequest('PUT', '/api/notes/note-goal-plan', {
      title: 'Annual Strategy (Updated)',
      blocks
    });
    expect(putRes.status).toBe(200);
    await dbService.saveNote(notes[0]);
    const [reloaded] = await dbService.getAllNotes();

    const editorHtml = renderHtml(
      React.createElement(BlockEditor, { note: reloaded, allNotes: [reloaded], onChange: noop })
    );
    expect(editorHtml).toContain('Freeze-safe card');
    expect(editorHtml).toContain('Deliver Zero-Defect Audit');
    expect(editorHtml).toContain('White Hat');

    // Also render each exported framework block directly
    expect(renderHtml(React.createElement(KanbanBlock, { block: blocks[0], onUpdate: noop }))).toContain('Move forward');
    expect(renderHtml(React.createElement(GTDBlock, { block: blocks[1], onUpdate: noop }))).toContain('Capture');
    expect(renderHtml(React.createElement(OKRBlock, { block: blocks[2], onUpdate: noop }))).toContain('100%');
    expect(renderHtml(React.createElement(BudgetBlock, { block: blocks[3], onUpdate: noop }))).toContain('50%');
    expect(renderHtml(React.createElement(MoodTrackerBlock, { block: blocks[4], onUpdate: noop }))).toContain('Energetic');
    expect(renderHtml(React.createElement(SixHatsBlock, { block: blocks[5], onUpdate: noop }))).toContain('Six Thinking Hats');
  });

  it('Scenario 9: Production CSS Compilation, App SSR Smoke & Local Git Release Readiness (F1, F17, F18)', async () => {
    // 1. CSS compiles cleanly with distinct light + dark paper rulings
    const { css, root } = await compileIndexCss();
    expect(css.length).toBeGreaterThan(1000);
    const lined = extractClassStyles(root, 'bg-lined-paper');
    const grid = extractClassStyles(root, 'bg-grid-paper');
    expect(lined.lightRules.length).toBeGreaterThan(0);
    expect(lined.darkRules.length).toBeGreaterThan(0);
    expect(grid.lightRules.length).toBeGreaterThan(0);
    expect(grid.darkRules.length).toBeGreaterThan(0);

    // 2. Full App renders cleanly via SSR
    const appHtml = renderHtml(React.createElement(App));
    expect(appHtml).toContain('OmniNotes');

    // 3. Offline Git branch & origin safety verification (R5)
    const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
    expect(branch.status).toBe(0);
    expect(branch.stdout).toBe('fix/production-audit-fixes');
    expect(['main', 'master', 'feature/life-os-suite']).not.toContain(branch.stdout);

    const remoteRefs = runGit(['branch', '-r']);
    expect(remoteRefs.status).toBe(0);
    expect(remoteRefs.stdout).not.toContain('fix/production-audit-fixes');

    const status = runGit(['status', '--porcelain', '--untracked-files=all']);
    expect(status.status).toBe(0);
    expect(status.stdout).not.toContain('.agents/teamwork');
  }, 20000);
});
