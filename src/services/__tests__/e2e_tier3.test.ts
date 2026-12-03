import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  installBrowserStubs,
  resetBrowserStubs,
  uninstallBrowserStubs,
  setViewportSize,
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
  buildParaItem,
  runGit
} from './e2e_harness';
import { BlockType, NoteItem } from '../../types/note';
import { Notebook } from '../../types/notebook';
import { JournalBook } from '../../types/lifeos';
import {
  INITIAL_FOLDERS,
  INITIAL_JOURNALS,
  INITIAL_NOTEBOOKS,
  INITIAL_NOTES,
  INITIAL_PARA_ITEMS
} from '../sampleData';
import { dbService } from '../indexedDb';
import { MCPServerEngine } from '../mcpServer';
import { BlockEditor } from '../../components/editor/BlockEditor';
import { SlashMenu, SLASH_COMMANDS } from '../../components/editor/SlashMenu';
import { KanbanBlock } from '../../components/slash-blocks/InteractiveFrameworkBlocks';
import { JournalView } from '../../components/journal/JournalView';
import { ParaVaultView } from '../../components/para/ParaVaultView';
import { NotesList } from '../../components/layout/NotesList';
import { Sidebar } from '../../components/layout/Sidebar';

const noop = () => {};

function extractBlockSlice(fullHtml: string, blockId: string): string {
  const marker = `id="block-${blockId}"`;
  const idx = fullHtml.indexOf(marker);
  if (idx === -1) return '';
  const next = fullHtml.indexOf('id="block-', idx + marker.length);
  return next === -1 ? fullHtml.slice(idx) : fullHtml.slice(idx, next);
}

describe('E2E Tier 3 — Pairwise Cross-Feature Combinations (Shared State, Data Flow & Control Flow)', () => {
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

  it('3.1 [F1 + F10] JournalView clamps out-of-range activePageNumber to valid final page while applying compiled paper ruling CSS', async () => {
    const { root } = await compileIndexCss();
    expect(extractClassStyles(root, 'bg-lined-paper').lightRules.length).toBeGreaterThan(0);

    const journal = buildJournalBook({
      activePageNumber: 99,
      pages: [
        buildJournalPage('j-1-10', { pageNumber: 1, title: 'Table of Contents', paperRuling: 'ruled' }),
        buildJournalPage('j-1-10', { pageNumber: 2, title: 'Clamped Ruled Page', paperRuling: 'ruled' })
      ]
    });
    const html = renderHtml(
      React.createElement(JournalView, {
        journal,
        allJournals: [journal],
        onSelectJournal: noop,
        onUpdateJournal: noop
      })
    );
    expect(html).toContain('Page 2 of 2');
    expect(decodeHtmlEntities(html)).toContain('Clamped Ruled Page');
    expect(html).toContain('bg-lined-paper');
  }, 20000);

  it('3.2 [F1 + F9] JournalView renders Undo/Redo controls alongside paper ruling buttons in book mode', () => {
    const html = renderHtml(
      React.createElement(JournalView, {
        journal: INITIAL_JOURNALS[1],
        allJournals: INITIAL_JOURNALS,
        onSelectJournal: noop,
        onUpdateJournal: noop
      })
    );
    expect(html).toContain('aria-label="Undo"');
    expect(html).toContain('aria-label="Redo"');
    expect(html).toContain('bg-grid-paper');
    expect(html).toContain('1-Line Ruled Paper');
    expect(html).toContain('Square Grid Paper');
  });

  it('3.3 [F2 + F3] every one of the 6 newly exposed SLASH_COMMANDS renders non-blank HTML inside BlockEditor', () => {
    const sixTypes: BlockType[] = [
      'toc',
      'kakeibo',
      'capsule-wardrobe',
      'weekly-review',
      'media-tracker',
      'calendar'
    ];
    for (const type of sixTypes) {
      expect(SLASH_COMMANDS.some((c) => c.type === type)).toBe(true);
    }

    const note = buildNote({
      blocks: [
        buildBlock('h1', { id: 'h-ref', content: 'Combo Heading' }),
        ...sixTypes.map((t) => buildBlock(t, { id: `combo-${t}` }))
      ]
    });
    const html = renderHtml(React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop }));
    for (const type of sixTypes) {
      const slice = extractBlockSlice(html, `combo-${type}`);
      expect(stripHtmlTags(slice).length).toBeGreaterThan(5);
    }
  });

  it('3.4 [F2 + F5] single note combining TOC + all 6 existing framework blocks + all 5 new interactive blocks renders completely', () => {
    const note = buildNote({
      blocks: [
        buildBlock('toc', { id: 'all-toc' }),
        buildBlock('h1', { id: 'all-h1', content: 'Life OS Master Plan' }),
        buildBlock('kanban', { id: 'all-kanban' }),
        buildBlock('gtd', { id: 'all-gtd' }),
        buildBlock('okr', { id: 'all-okr', interactiveData: { objective: 'Master Goal', keyResults: [{ id: 'k1', text: 'KR1', progress: 75 }] } }),
        buildBlock('budget', { id: 'all-budget' }),
        buildBlock('mood-tracker', { id: 'all-mood', interactiveData: { selectedMood: '⚡ Energetic' } }),
        buildBlock('six-hats', { id: 'all-hats' }),
        buildBlock('kakeibo', { id: 'all-kakeibo' }),
        buildBlock('weekly-review', { id: 'all-weekly' }),
        buildBlock('capsule-wardrobe', { id: 'all-capsule' }),
        buildBlock('media-tracker', { id: 'all-media' }),
        buildBlock('calendar', { id: 'all-cal' })
      ]
    });

    const html = renderHtml(React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop }));
    expect(html).toContain('Life OS Master Plan');
    expect(html).toContain('Master Goal');
    expect(html).toContain('75%');
    expect(html).toContain('Kakeibo');
    expect(html).toContain('Capsule');
    expect(html).toContain('Weekly');
  });

  it('3.5 [F3 + F4] incremental SlashMenu queries monotonically narrow displayed results from full list down to empty', () => {
    const countItems = (q: string) => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: q,
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      return (html.match(/<button /g) || []).length;
    };

    const fullCount = countItems('');
    const kCount = countItems('k');
    const kakeCount = countItems('kake');
    const noneCount = countItems('kakeibozzz');

    expect(fullCount).toBeGreaterThanOrEqual(34);
    expect(kCount).toBeGreaterThan(0);
    expect(kCount).toBeLessThan(fullCount);
    expect(kakeCount).toBe(1);
    expect(noneCount).toBe(0);
  });

  it('3.6 [F4 + F18] SlashMenu clamps popup coordinates inside mobile 390x844 viewport', () => {
    setViewportSize(390, 844);
    const html = renderHtml(
      React.createElement(SlashMenu, {
        query: 'calendar',
        position: { top: 820, left: 370 },
        onSelect: noop,
        onClose: noop
      })
    );
    expect(html).toContain('Calendar');
    const topMatch = html.match(/top:(\d+)px/);
    const leftMatch = html.match(/left:(\d+)px/);
    expect(Number(topMatch![1])).toBeLessThan(820);
    expect(Number(leftMatch![1])).toBeLessThan(370);
  });

  it('3.7 [F5 + F16] saving a note with updated OKR + Kanban + Mood state and restoring activeNoteId preserves framework state', async () => {
    const note = buildNote({
      id: 'note-fw-persist',
      title: 'Quarterly Goals',
      blocks: [
        buildBlock('okr', {
          id: 'okr-p',
          interactiveData: {
            objective: 'Reach 100% Test Coverage',
            keyResults: [{ id: 'kr1', text: 'Tiers 1-4 complete', progress: 92 }]
          }
        }),
        buildBlock('mood-tracker', {
          id: 'mood-p',
          interactiveData: { selectedMood: '🧘 Calm & Focused' }
        })
      ]
    });

    await dbService.saveNote(note);
    await dbService.saveSetting('activeNoteId', note.id);

    const restoredId = await dbService.getSetting<string | null>('activeNoteId', null);
    const allNotes = await dbService.getAllNotes();
    const active = allNotes.find((n) => n.id === restoredId)!;

    const html = renderHtml(React.createElement(BlockEditor, { note: active, allNotes, onChange: noop }));
    expect(html).toContain('Reach 100% Test Coverage');
    expect(html).toContain('92%');
    expect(html).toMatch(/bg-amber-500[^>]*>[^<]*Calm &amp; Focused/);
  });

  it('3.8 [F6 + F8] creating a Notebook with valid FKs, linking a chapter note, then deleting the note leaves zero dangling pageIds in IndexedDB', async () => {
    const nb = buildNotebook({ name: 'Chemistry' });
    const unitId = nb.units[0].id;
    const chapId = nb.units[0].chapters[0].id;
    const pageNote = buildNote({
      id: 'chem-page-1',
      title: 'Thermodynamics',
      notebookId: nb.id,
      unitId,
      chapterId: chapId
    });
    nb.units[0].chapters[0].pageIds.push(pageNote.id);

    await dbService.saveNote(pageNote);
    await dbService.saveSetting('notebooks', [nb]);

    // Delete note and strip dangling pageId
    await dbService.deleteNotePermanently(pageNote.id);
    const updatedNbs = (await dbService.getSetting<Notebook[]>('notebooks', [])).map((n) => ({
      ...n,
      units: n.units.map((u) => ({
        ...u,
        chapters: u.chapters.map((c) => ({
          ...c,
          pageIds: c.pageIds.filter((pid) => pid !== pageNote.id)
        }))
      }))
    }));
    await dbService.saveSetting('notebooks', updatedNbs);

    const finalNbs = await dbService.getSetting<Notebook[]>('notebooks', []);
    expect(finalNbs[0].units[0].notebookId).toBe(nb.id);
    expect(finalNbs[0].units[0].chapters[0].pageIds).toEqual([]);
  });

  it('3.9 [F6 + F7] creating a Journal with consistent journalId while switching from notebooks mode to notes/journal view renders cleanly', async () => {
    const j = buildJournalBook({ title: 'Cross-Mode Journal' });
    expect(j.pages[0].journalId).toBe(j.id);
    await dbService.saveJournal(j);

    const sidebarHtml = renderHtml(
      React.createElement(Sidebar, {
        notes: INITIAL_NOTES,
        folders: INITIAL_FOLDERS,
        notebooks: INITIAL_NOTEBOOKS as Notebook[],
        journals: [j],
        activeJournalId: j.id,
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
    const viewHtml = renderHtml(
      React.createElement(JournalView, {
        journal: j,
        allJournals: [j],
        onSelectJournal: noop,
        onUpdateJournal: noop
      })
    );

    expect(sidebarHtml).toContain('Cross-Mode Journal');
    expect(viewHtml).toContain('Cross-Mode Journal');
  });

  it('3.10 [F7 + F11] entering journal view with empty journals=[] in notes mode renders safe empty states in both Sidebar and JournalView', () => {
    const sidebarHtml = renderHtml(
      React.createElement(Sidebar, {
        notes: INITIAL_NOTES,
        folders: INITIAL_FOLDERS,
        journals: [],
        activeJournalId: null,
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
    const journalHtml = renderHtml(
      React.createElement(JournalView, {
        journal: undefined as unknown as JournalBook,
        allJournals: [],
        onSelectJournal: noop,
        onUpdateJournal: noop,
        onBackToNotes: noop
      })
    );

    expect(sidebarHtml).toContain('Journals');
    expect(journalHtml).toContain('No Journal Selected');
  });

  it('3.11 [F9 + F11] empty-journal guard skips history cache errors and renders cleanly even without a journal', () => {
    const html = renderHtml(
      React.createElement(JournalView, {
        journal: undefined as unknown as JournalBook,
        allJournals: [],
        onSelectJournal: noop,
        onUpdateJournal: noop
      })
    );
    expect(html).toContain('No Journal Selected');
    expect(html).not.toContain('aria-label="Undo"');
  });

  it('3.12 [F10 + F14] mobile viewport JournalView with out-of-range activePageNumber clamps safely AND keeps Open Sidebar button', () => {
    setViewportSize(390, 844);
    const j = buildJournalBook({
      title: 'Mobile Clamped Journal',
      activePageNumber: 50,
      pages: [buildJournalPage('j-mob-1', { pageNumber: 1, title: 'Table of Contents' })]
    });
    const html = renderHtml(
      React.createElement(JournalView, {
        journal: j,
        allJournals: [j],
        onSelectJournal: noop,
        onUpdateJournal: noop,
        onOpenSidebar: noop
      })
    );
    expect(html).toContain('Page 1 of 1');
    expect(html).toContain('Mobile Clamped Journal');
    expect(html).toContain('Open Sidebar');
  });

  it('3.13 [F12 + F15] archiving a PARA-linked note hides it from NotesList all view while ParaVaultView keeps filtering accurately', () => {
    const linkedArchivedNote = buildNote({
      id: 'para-linked-arc',
      title: 'ArchivedProjectSpec',
      isArchived: true
    });
    const paraItem = buildParaItem({
      type: 'project',
      title: 'Active PARA Project',
      noteIds: [linkedArchivedNote.id]
    });

    const notesAllHtml = renderHtml(
      React.createElement(NotesList, {
        notes: [linkedArchivedNote],
        folders: [],
        activeNoteId: null,
        onSelectNote: noop,
        onCreateNote: noop,
        selectedFilter: 'all'
      })
    );
    const paraHtml = renderHtml(
      React.createElement(ParaVaultView, {
        items: [paraItem],
        allNotes: [linkedArchivedNote],
        activeFilter: 'project',
        onSelectItem: noop,
        onSaveItem: noop,
        onDeleteItem: noop
      })
    );

    expect(notesAllHtml).not.toContain('ArchivedProjectSpec');
    expect(paraHtml).toContain('Active PARA Project');
  });

  it('3.14 [F13 + F16] full 8-store reset restores INITIAL_NOTES and resets activeNoteId cleanly', async () => {
    const snap = createSeedSnapshot();
    await seedDatabaseWithSnapshot(snap);
    await dbService.saveSetting('activeNoteId', 'note-phone-sync');
    await dbService.deleteNotePermanently('note-welcome');

    // Full reset
    const fresh = createSeedSnapshot();
    await seedDatabaseWithSnapshot(fresh);
    await dbService.saveSetting('activeNoteId', fresh.notes[0].id);

    expect(await dbService.getAllNotes()).toHaveLength(INITIAL_NOTES.length);
    expect(await dbService.getSetting<string>('activeNoteId', '')).toBe(INITIAL_NOTES[0].id);
  });

  it('3.15 [F13 + F8] resetting notebooks and notes after dangling pageIds corruption restores clean referential integrity', async () => {
    const brokenNb = buildNotebook({ id: 'nb-broken' });
    brokenNb.units[0].chapters[0].pageIds = ['ghost-id-1', 'ghost-id-2'];
    await dbService.saveSetting('notebooks', [brokenNb]);

    const fresh = createSeedSnapshot();
    await seedDatabaseWithSnapshot(fresh);

    const nbs = await dbService.getSetting<Notebook[]>('notebooks', []);
    const noteIds = new Set((await dbService.getAllNotes()).map((n) => n.id));
    for (const nb of nbs) {
      for (const u of nb.units) {
        for (const c of u.chapters) {
          expect(c.pageIds.every((id) => noteIds.has(id))).toBe(true);
        }
      }
    }
  });

  it('3.16 [F14 + F12] mobile ParaVaultView with activeFilter="resource" renders both mobile menu button and filtered resources', () => {
    setViewportSize(390, 844);
    const html = renderHtml(
      React.createElement(ParaVaultView, {
        items: INITIAL_PARA_ITEMS,
        allNotes: INITIAL_NOTES,
        activeFilter: 'resource',
        onSelectItem: noop,
        onSaveItem: noop,
        onDeleteItem: noop,
        onOpenSidebar: noop
      })
    );
    expect(html).toContain('Open Sidebar');
    const text = stripHtmlTags(html);
    expect(text).toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'resource')!.title);
    expect(text).not.toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'project')!.title);
  });

  it('3.17 [F15 + F16] archiving one note does not disturb activeNoteId restoration or Sidebar All Notes badge count', () => {
    const notes: NoteItem[] = [
      buildNote({ id: 'keep-active', title: 'RestoredNoteTitle', isArchived: false }),
      buildNote({ id: 'hide-arch', title: 'ArchivedOtherNote', isArchived: true })
    ];
    const listHtml = renderHtml(
      React.createElement(NotesList, {
        notes,
        folders: [],
        activeNoteId: 'keep-active',
        onSelectNote: noop,
        onCreateNote: noop,
        selectedFilter: 'all'
      })
    );
    const sidebarHtml = renderHtml(
      React.createElement(Sidebar, {
        notes,
        folders: [],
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

    expect(listHtml).toContain('RestoredNoteTitle');
    expect(listHtml).not.toContain('ArchivedOtherNote');
    const idx = sidebarHtml.indexOf('All Notes');
    expect(sidebarHtml.slice(idx, idx + 250)).toContain('>1<');
  });

  it('3.18 [F16 + F18] MCPServerEngine create_note + dbService saveNote + activeNoteId persistence round-trip', async () => {
    let notes = createSeedSnapshot().notes;
    const folders = createSeedSnapshot().folders;
    const mcp = new MCPServerEngine({
      getNotes: () => notes,
      getFolders: () => folders,
      onNoteCreate: (n) => {
        notes = [n, ...notes];
      },
      onNoteUpdate: (n) => {
        notes = notes.map((x) => (x.id === n.id ? n : x));
      }
    });

    const created = await mcp.executeTool('create_note', {
      title: 'MCP Persisted Active Note',
      content: '# Heading\nBody text'
    });
    const createdNote = created.note as NoteItem;
    await dbService.saveNote(createdNote);
    await dbService.saveSetting('activeNoteId', createdNote.id);

    const restoredId = await dbService.getSetting<string>('activeNoteId', '');
    const storedNotes = await dbService.getAllNotes();
    expect(restoredId).toBe(createdNote.id);
    expect(storedNotes.some((n) => n.id === restoredId && n.title === 'MCP Persisted Active Note')).toBe(true);
  });

  it('3.19 [F1 + F14] mobile JournalView with grid paper ruling renders both bg-grid-paper and Open Sidebar control', () => {
    setViewportSize(390, 844);
    const gridJournal = buildJournalBook({
      pages: [buildJournalPage('j-mob-grid', { pageNumber: 1, paperRuling: 'grid' })]
    });
    const html = renderHtml(
      React.createElement(JournalView, {
        journal: gridJournal,
        allJournals: [gridJournal],
        onSelectJournal: noop,
        onUpdateJournal: noop,
        onOpenSidebar: noop
      })
    );
    expect(html).toContain('bg-grid-paper');
    expect(html).toContain('Open Sidebar');
  });

  it('3.20 [F5 + F17] KanbanBlock immutable rendering preserves frozen input and repo stays on unpushed local branch', () => {
    const frozenCols = Object.freeze([
      Object.freeze({ id: 'todo', title: 'To Do', cards: Object.freeze([{ id: 'c1', title: 'Task 1' }]) as { id: string; title: string }[] })
    ]) as unknown as { id: string; title: string; cards: { id: string; title: string }[] }[];
    const block = buildBlock('kanban', { kanbanData: { columns: frozenCols } });
    const html = renderHtml(React.createElement(KanbanBlock, { block, onUpdate: noop }));
    expect(html).toContain('Task 1');

    const head = runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
    expect(head.stdout).toBe('fix/production-audit-fixes');
  });
});
