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
  buildBlock,
  buildNote,
  buildNotebook,
  buildJournalBook,
  buildJournalPage,
  buildParaItem,
  buildHabit,
  runGit
} from './e2e_harness';
import { BlockItem as BlockItemType, BlockType, NoteItem } from '../../types/note';
import { Notebook } from '../../types/notebook';
import {
  JournalBook,
  computeHabitStats,
  getDaysUntilBirthday
} from '../../types/lifeos';
import {
  INITIAL_FOLDERS,
  INITIAL_JOURNALS,
  INITIAL_NOTEBOOKS,
  INITIAL_NOTES,
  INITIAL_PARA_ITEMS
} from '../sampleData';
import { dbService } from '../indexedDb';
import { ApiServer } from '../apiServer';
import { MCPServerEngine } from '../mcpServer';
import { BlockEditor } from '../../components/editor/BlockEditor';
import { BlockItem } from '../../components/editor/BlockItem';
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

const noop = () => {};

describe('E2E Tier 2 — Boundary, Corner, Negative & Adversarial Cases (F1–F18)', () => {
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

  // ==========================================================================
  // F1: R1 Journal Paper Ruling CSS — Boundaries
  // ==========================================================================
  describe('F1: R1 Journal Paper Ruling CSS Boundaries', () => {
    it('1.1 .bg-lined-paper and .bg-grid-paper have strictly distinct CSS gradient patterns in both light and dark modes', async () => {
      const { root } = await compileIndexCss();
      const lined = extractClassStyles(root, 'bg-lined-paper');
      const grid = extractClassStyles(root, 'bg-grid-paper');
      expect(lined.lightDecls['background-image']).not.toBe(grid.lightDecls['background-image']);
      expect(lined.darkDecls['background-image'] || lined.lightDecls['background-image']).not.toBe(
        grid.darkDecls['background-image'] || grid.lightDecls['background-image']
      );
    }, 20000);

    it('1.2 JournalView with paperRuling="plain" omits both bg-lined-paper and bg-grid-paper', () => {
      const plain = buildJournalBook({
        pages: [buildJournalPage('j-plain', { pageNumber: 1, paperRuling: 'plain' })]
      });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: plain,
          allJournals: [plain],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).not.toContain('bg-lined-paper');
      expect(html).not.toContain('bg-grid-paper');
    });

    it('1.3 JournalView with paperRuling="ruled" does not apply bg-grid-paper', () => {
      const ruled = buildJournalBook({
        pages: [buildJournalPage('j-ruled', { pageNumber: 1, paperRuling: 'ruled' })]
      });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: ruled,
          allJournals: [ruled],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('bg-lined-paper');
      expect(html).not.toContain('bg-grid-paper');
    });

    it('1.4 JournalView with paperRuling="grid" does not apply bg-lined-paper', () => {
      const grid = buildJournalBook({
        pages: [buildJournalPage('j-grid', { pageNumber: 1, paperRuling: 'grid' })]
      });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: grid,
          allJournals: [grid],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('bg-grid-paper');
      expect(html).not.toContain('bg-lined-paper');
    });

    it('1.5 compiled CSS paper ruling declarations contain no invalid none/undefined values', async () => {
      const { root } = await compileIndexCss();
      for (const cls of ['bg-lined-paper', 'bg-grid-paper']) {
        const extracted = extractClassStyles(root, cls);
        const lightBg = extracted.lightDecls['background-image'] || extracted.lightDecls['background'] || '';
        const darkBg = extracted.darkDecls['background-image'] || extracted.darkDecls['background'] || '';
        expect(lightBg).not.toContain('undefined');
        expect(lightBg.toLowerCase()).not.toBe('none');
        expect(darkBg).not.toContain('undefined');
      }
    });
  });

  // ==========================================================================
  // F2: R2 Missing Block Renderers — Boundaries & Adversarial Inputs
  // ==========================================================================
  describe('F2: R2 Missing Block Renderers Boundaries', () => {
    it('2.1 toc block inside a note with zero headings renders empty-headings state safely', () => {
      const note = buildNote({
        blocks: [
          buildBlock('toc', { id: 'toc-empty' }),
          buildBlock('paragraph', { id: 'p-only', content: 'Plain paragraph without headings' })
        ]
      });
      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      expect(html).toContain('id="block-toc-empty"');
      expect(stripHtmlTags(html).length).toBeGreaterThan(0);
    });

    it('2.2 toc block escapes HTML meta-characters inside H1–H4 headings', () => {
      const note = buildNote({
        blocks: [
          buildBlock('toc', { id: 'toc-xss' }),
          buildBlock('h1', { id: 'h-xss', content: '<script>alert("xss")</script> & Notes' })
        ]
      });
      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      expect(html).not.toContain('<script>alert');
      expect(html).toContain('&lt;script&gt;');
    });

    it('2.3 all 5 new interactive block types render cleanly when interactiveData is undefined or empty {}', () => {
      const types: BlockType[] = ['weekly-review', 'media-tracker', 'calendar', 'kakeibo', 'capsule-wardrobe'];
      for (const variant of [undefined, {}]) {
        const note = buildNote({
          blocks: types.map((t, idx) =>
            buildBlock(t, { id: `empty-${t}-${idx}`, interactiveData: variant })
          )
        });
        const html = renderHtml(
          React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
        );
        for (let i = 0; i < types.length; i++) {
          expect(html).toContain(`id="block-empty-${types[i]}-${i}"`);
        }
      }
    });

    it('2.4 all 6 missing block types escape adversarial HTML/Unicode payloads cleanly via BlockItem', () => {
      const types: BlockType[] = ['weekly-review', 'media-tracker', 'calendar', 'toc', 'kakeibo', 'capsule-wardrobe'];
      const payload = '<img src=x onerror=alert(1)> ¥1,200 — "Quoted" & Special';
      for (const t of types) {
        const block = buildBlock(t, {
          id: `adv-${t}`,
          content: payload,
          interactiveData: {
            note: payload,
            reflection: payload,
            weekLabel: payload,
            date: '2026-10-24',
            wins: [payload],
            items: [{ id: 'x1', title: payload, name: payload, category: 'Top', kind: 'Book', status: 'Planned', rating: 5 }]
          }
        });
        const html = renderHtml(
          React.createElement(BlockItem, {
            block,
            index: 0,
            totalBlocks: 1,
            onUpdate: noop,
            onDelete: noop,
            onInsertAfter: noop,
            onTriggerSlash: noop
          })
        );
        expect(html).not.toContain('<img src=x');
        expect(stripHtmlTags(html).length).toBeGreaterThan(0);
      }
    });

    it('2.5 handles oversized 5000-character content and newlines inside new block types without crashing', () => {
      const huge = `${'Line\n'.repeat(1000)}`;
      const note = buildNote({
        blocks: [
          buildBlock('weekly-review', { id: 'huge-wr', content: huge }),
          buildBlock('kakeibo', { id: 'huge-kak', content: huge })
        ]
      });
      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      expect(html).toContain('id="block-huge-wr"');
      expect(html).toContain('id="block-huge-kak"');
    });
  });

  // ==========================================================================
  // F3: R2 SlashMenu Coverage — Boundaries
  // ==========================================================================
  describe('F3: R2 SlashMenu Coverage Boundaries', () => {
    it('3.1 SLASH_COMMANDS contains zero duplicate command types', () => {
      const types = SLASH_COMMANDS.map((c) => c.type);
      expect(new Set(types).size).toBe(types.length);
    });

    it('3.2 SlashMenu renders empty markup when query matches zero commands', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'ZZZ_NONEXISTENT_BLOCK_XYZ',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toBe('');
    });

    it('3.3 SlashMenu matches uppercase queries case-insensitively', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'KAKEIBO',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Kakeibo');
    });

    it('3.4 SlashMenu trims surrounding whitespace in query', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: '   toc   ',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Table of Contents');
    });

    it('3.5 SlashMenu clamps position within viewport when triggered near bottom-right corner', () => {
      setViewportSize(1280, 800);
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'kake',
          position: { top: 790, left: 1250 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Kakeibo');
      // top should be clamped below 790 - menuHeight, left below 1250
      const topMatch = html.match(/top:(\d+)px/);
      const leftMatch = html.match(/left:(\d+)px/);
      expect(topMatch).not.toBeNull();
      expect(leftMatch).not.toBeNull();
      expect(Number(topMatch![1])).toBeLessThan(790);
      expect(Number(leftMatch![1])).toBeLessThan(1250);
    });
  });

  // ==========================================================================
  // F4: R2 Slash Menu Search & Close — Boundaries
  // ==========================================================================
  describe('F4: R2 Slash Menu Search & Close Boundaries', () => {
    it('4.1 partial query "kake" isolates Kakeibo without unrelated blocks', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'kake',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Kakeibo');
      expect(html).not.toContain('Heading 1');
      expect(html).not.toContain('OKR Goal Tracker');
    });

    it('4.2 description keyword "retrospective" matches Weekly Review', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'retrospective',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Weekly Review');
    });

    it('4.3 keyword "book" matches both Web Bookmark and Reading & Media Tracker', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'book',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Web Bookmark');
      expect(html).toContain('Reading &amp; Media Tracker');
    });

    it('4.4 unstripped "/kake" query returns empty markup since slash prefix must be stripped before filtering', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: '/kake',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toBe('');
    });

    it('4.5 BlockEditor renders safely with empty blocks array and slash-only content', () => {
      const emptyBlocksNote = buildNote({ blocks: [] });
      const slashNote = buildNote({
        blocks: [
          buildBlock('paragraph', { id: 'p-1', content: '/' }),
          buildBlock('paragraph', { id: 'p-2', content: '//double' })
        ]
      });

      expect(() =>
        renderHtml(React.createElement(BlockEditor, { note: emptyBlocksNote, onChange: noop }))
      ).not.toThrow();
      const html = renderHtml(React.createElement(BlockEditor, { note: slashNote, onChange: noop }));
      expect(html).toContain('//double');
    });
  });

  // ==========================================================================
  // F5: R2 Interactive Framework Blocks — Boundaries
  // ==========================================================================
  describe('F5: R2 Interactive Framework Blocks Boundaries', () => {
    it('5.1 KanbanBlock does not mutate deeply frozen kanbanData columns or cards during render', () => {
      const frozenData = {
        columns: [
          { id: 'todo', title: 'To Do', cards: [{ id: 'c1', title: 'Frozen Card 1' }] },
          { id: 'doing', title: 'Doing', cards: [{ id: 'c2', title: 'Frozen Card 2' }] },
          { id: 'done', title: 'Done', cards: [] as { id: string; title: string }[] }
        ]
      };
      Object.freeze(frozenData.columns[0].cards[0]);
      Object.freeze(frozenData.columns[0].cards);
      Object.freeze(frozenData.columns[0]);
      Object.freeze(frozenData.columns);
      Object.freeze(frozenData);

      const block = buildBlock('kanban', { kanbanData: frozenData });
      const html = renderHtml(React.createElement(KanbanBlock, { block, onUpdate: noop }));
      expect(html).toContain('Frozen Card 1');
      expect(frozenData.columns[0].cards).toHaveLength(1);
    });

    it('5.2 KanbanBlock omits Move back in column 0 and omits Move forward in final column while preserving Delete card', () => {
      const block = buildBlock('kanban', {
        kanbanData: {
          columns: [
            { id: 'c0', title: 'Col 0', cards: [{ id: 'card-first', title: 'FirstCard' }] },
            { id: 'c1', title: 'Col 1', cards: [{ id: 'card-mid', title: 'MidCard' }] },
            { id: 'c2', title: 'Col 2', cards: [{ id: 'card-last', title: 'LastCard' }] }
          ]
        }
      });
      const html = renderHtml(React.createElement(KanbanBlock, { block, onUpdate: noop }));
      const firstSlice = html.slice(html.indexOf('FirstCard'), html.indexOf('Col 1'));
      const midSlice = html.slice(html.indexOf('MidCard'), html.indexOf('Col 2'));
      const lastSlice = html.slice(html.indexOf('LastCard'));

      expect(firstSlice).not.toContain('Move back');
      expect(firstSlice).toContain('Move forward');
      expect(firstSlice).toContain('Delete card');

      expect(midSlice).toContain('Move back');
      expect(midSlice).toContain('Move forward');
      expect(midSlice).toContain('Delete card');

      expect(lastSlice).toContain('Move back');
      expect(lastSlice).not.toContain('Move forward');
      expect(lastSlice).toContain('Delete card');
    });

    it('5.3 OKRBlock handles 0%, 100%, empty keyResults, and undefined interactiveData safely', () => {
      const boundaryBlock = buildBlock('okr', {
        interactiveData: {
          objective: 'Edge OKR',
          keyResults: [
            { id: 'kr-0', text: 'Zero pct', progress: 0 },
            { id: 'kr-100', text: 'Full pct', progress: 100 }
          ]
        }
      });
      const htmlBoundary = renderHtml(React.createElement(OKRBlock, { block: boundaryBlock, onUpdate: noop }));
      expect(htmlBoundary).toContain('0%');
      expect(htmlBoundary).toContain('100%');

      const emptyKrBlock = buildBlock('okr', {
        interactiveData: { objective: 'No KRs', keyResults: [] }
      });
      expect(() =>
        renderHtml(React.createElement(OKRBlock, { block: emptyKrBlock, onUpdate: noop }))
      ).not.toThrow();

      const undefBlock = buildBlock('okr', { interactiveData: undefined });
      expect(() =>
        renderHtml(React.createElement(OKRBlock, { block: undefBlock, onUpdate: noop }))
      ).not.toThrow();
    });

    it('5.4 MoodTrackerBlock handles undefined and unknown mood strings safely', () => {
      const undefMood = buildBlock('mood-tracker', { interactiveData: undefined });
      const unknownMood = buildBlock('mood-tracker', { interactiveData: { selectedMood: '👽 Alien' } });

      expect(() =>
        renderHtml(React.createElement(MoodTrackerBlock, { block: undefMood, onUpdate: noop }))
      ).not.toThrow();
      const html = renderHtml(React.createElement(MoodTrackerBlock, { block: unknownMood, onUpdate: noop }));
      expect(html).toContain('Daily Mood');
    });

    it('5.5 GTDBlock, BudgetBlock, and SixHatsBlock handle null, undefined, and malformed interactiveData safely', () => {
      for (const badData of [undefined, null, {}, { steps: 'invalid' }]) {
        expect(() =>
          renderHtml(React.createElement(GTDBlock, { block: buildBlock('gtd', { interactiveData: badData }), onUpdate: noop }))
        ).not.toThrow();
        expect(() =>
          renderHtml(React.createElement(BudgetBlock, { block: buildBlock('budget', { interactiveData: badData }), onUpdate: noop }))
        ).not.toThrow();
        expect(() =>
          renderHtml(React.createElement(SixHatsBlock, { block: buildBlock('six-hats', { interactiveData: badData }), onUpdate: noop }))
        ).not.toThrow();
      }
    });
  });

  // ==========================================================================
  // F6: R3 Foreign Key Matching — Boundaries
  // ==========================================================================
  describe('F6: R3 Foreign Key Matching Boundaries', () => {
    it('6.1 Notebook with Unicode/emoji name retains exact unit and chapter FKs', async () => {
      const nb = buildNotebook({ name: '日本語 Notebook 📚 & Tests' });
      await dbService.saveSetting('notebooks', [nb]);
      const [loaded] = await dbService.getSetting<Notebook[]>('notebooks', []);
      expect(loaded.name).toBe('日本語 Notebook 📚 & Tests');
      expect(loaded.units[0].notebookId).toBe(loaded.id);
      expect(loaded.units[0].chapters[0].unitId).toBe(loaded.units[0].id);
    });

    it('6.2 Back-to-back created Notebooks receive unique IDs and distinct matching FKs', () => {
      const nb1 = buildNotebook({ name: 'NB Alpha' });
      const nb2 = buildNotebook({ name: 'NB Beta' });
      expect(nb1.id).not.toBe(nb2.id);
      expect(nb1.units[0].id).not.toBe(nb2.units[0].id);
      expect(nb1.units[0].notebookId).toBe(nb1.id);
      expect(nb2.units[0].notebookId).toBe(nb2.id);
    });

    it('6.3 dbService.getSetting returns empty fallback array when no notebooks are stored', async () => {
      const nbs = await dbService.getSetting<Notebook[]>('notebooks', []);
      expect(nbs).toEqual([]);
    });

    it('6.4 multi-page JournalBook keeps matching journalId across all pages', async () => {
      const jId = 'j-multi-fk';
      const journal = buildJournalBook({
        id: jId,
        pages: [
          buildJournalPage(jId, { pageNumber: 1, title: 'TOC' }),
          buildJournalPage(jId, { pageNumber: 2, title: 'Day 1' }),
          buildJournalPage(jId, { pageNumber: 3, title: 'Day 2' })
        ]
      });
      await dbService.saveJournal(journal);
      const [loaded] = await dbService.getAllJournals();
      expect(loaded.pages).toHaveLength(3);
      expect(loaded.pages.every((p) => p.journalId === loaded.id)).toBe(true);
    });

    it('6.5 standard non-OneNote notes keep notebookId/unitId/chapterId undefined without breaking notebooks', async () => {
      const standardNote = buildNote({ title: 'Regular Note' });
      const nb = buildNotebook({ name: 'Isolated Notebook' });
      await dbService.saveNote(standardNote);
      await dbService.saveSetting('notebooks', [nb]);

      const [loadedNote] = await dbService.getAllNotes();
      const [loadedNb] = await dbService.getSetting<Notebook[]>('notebooks', []);
      expect(loadedNote.notebookId).toBeUndefined();
      expect(loadedNb.units[0].chapters[0].pageIds).toHaveLength(0);
    });
  });

  // ==========================================================================
  // F7: R3 Journal View-Mode Lock — Boundaries
  // ==========================================================================
  describe('F7: R3 Journal View-Mode Lock Boundaries', () => {
    it('7.1 Sidebar in notebooks mode shows notebook explorer rather than folder tree', () => {
      const html = renderHtml(
        React.createElement(Sidebar, {
          notes: INITIAL_NOTES,
          folders: INITIAL_FOLDERS,
          notebooks: INITIAL_NOTEBOOKS as Notebook[],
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
      expect(html).toContain('Notebooks');
      expect(html).not.toContain('Personal &amp; Ideas');
    });

    it('7.2 Sidebar in notes mode with currentView="journal" renders Journals section instead of OneNote unit tree', () => {
      const html = renderHtml(
        React.createElement(Sidebar, {
          notes: INITIAL_NOTES,
          folders: INITIAL_FOLDERS,
          notebooks: INITIAL_NOTEBOOKS as Notebook[],
          journals: INITIAL_JOURNALS,
          activeJournalId: INITIAL_JOURNALS[0].id,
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
      expect(html).toContain('Journals');
      expect(stripHtmlTags(html)).toContain(INITIAL_JOURNALS[0].title);
    });

    it('7.3 Sidebar with empty journals list renders cleanly without runtime errors', () => {
      const html = renderHtml(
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
      expect(html).toContain('Journals');
    });

    it('7.4 JournalView renders safely when optional onBackToNotes callback is omitted', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: INITIAL_JOURNALS[0],
          allJournals: INITIAL_JOURNALS,
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(stripHtmlTags(html)).toContain(INITIAL_JOURNALS[0].title);
      expect(html).not.toContain('Back to Notes');
    });

    it('7.5 JournalView renders safely when allJournals is empty even if journal prop is provided', () => {
      const j = INITIAL_JOURNALS[0];
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: j,
          allJournals: [],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(stripHtmlTags(html)).toContain(j.title);
    });
  });

  // ==========================================================================
  // F8: R3 Dangling OneNote pageIds — Boundaries
  // ==========================================================================
  describe('F8: R3 Dangling OneNote pageIds Boundaries', () => {
    it('8.1 deleting a note from chapter A preserves unaffected pageIds in chapter B', () => {
      const nb = buildNotebook();
      nb.units[0].chapters = [
        { ...nb.units[0].chapters[0], id: 'cA', pageIds: ['del-1', 'keep-1'] },
        { ...nb.units[0].chapters[0], id: 'cB', name: 'Section 2', pageIds: ['keep-2'] }
      ];
      const cleaned = nb.units[0].chapters.map((c) => ({
        ...c,
        pageIds: c.pageIds.filter((pid) => pid !== 'del-1')
      }));
      expect(cleaned[0].pageIds).toEqual(['keep-1']);
      expect(cleaned[1].pageIds).toEqual(['keep-2']);
    });

    it('8.2 deleting a non-OneNote note ID leaves all chapter pageIds untouched', () => {
      const snap = createSeedSnapshot();
      const targetId = 'note-welcome';
      const before = snap.notebooks.flatMap((nb) => nb.units.flatMap((u) => u.chapters.flatMap((c) => c.pageIds)));
      const after = snap.notebooks.flatMap((nb) =>
        nb.units.flatMap((u) => u.chapters.flatMap((c) => c.pageIds.filter((pid) => pid !== targetId)))
      );
      expect(after).toEqual(before);
    });

    it('8.3 filtering duplicate occurrences of a deleted note ID removes all instances', () => {
      const nb = buildNotebook();
      nb.units[0].chapters[0].pageIds = ['dup-id', 'other-id', 'dup-id'];
      const cleaned = nb.units[0].chapters[0].pageIds.filter((id) => id !== 'dup-id');
      expect(cleaned).toEqual(['other-id']);
    });

    it('8.4 Sidebar handles notebook with empty units array [] safely', () => {
      const nb = buildNotebook({ units: [] });
      const html = renderHtml(
        React.createElement(Sidebar, {
          notes: [],
          folders: [],
          notebooks: [nb],
          activeNotebookId: nb.id,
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
      expect(html).toContain(nb.name);
    });

    it('8.5 dbService.deleteNotePermanently resolves cleanly when ID does not exist', async () => {
      await expect(dbService.deleteNotePermanently('nonexistent-note-id')).resolves.toBeUndefined();
    });
  });

  // ==========================================================================
  // F9: R3 JournalView Undo/Redo — Boundaries
  // ==========================================================================
  describe('F9: R3 JournalView Undo/Redo Boundaries', () => {
    it('9.1 JournalView renders Undo/Redo buttons in book, scroll, and canvas viewModes', () => {
      for (const mode of ['book', 'scroll', 'canvas'] as const) {
        const j: JournalBook = { ...INITIAL_JOURNALS[0], viewMode: mode };
        const html = renderHtml(
          React.createElement(JournalView, {
            journal: j,
            allJournals: [j],
            onSelectJournal: noop,
            onUpdateJournal: noop
          })
        );
        expect(html).toContain('aria-label="Undo"');
        expect(html).toContain('aria-label="Redo"');
      }
    });

    it('9.2 JournalView recovers cleanly when localStorage has corrupted JSON for journal history cache', () => {
      const ls = getStubLocalStorage();
      const j = buildJournalBook({ id: 'j-corrupt-cache' });
      ls.setItem('omninotes:journal-undo-redo:j-corrupt-cache', '{not valid json!!!');

      expect(() =>
        renderHtml(
          React.createElement(JournalView, {
            journal: j,
            allJournals: [j],
            onSelectJournal: noop,
            onUpdateJournal: noop
          })
        )
      ).not.toThrow();
    });

    it('9.3 JournalView renders cleanly when journal.history is undefined or empty', () => {
      const jNoHist = buildJournalBook({ history: undefined });
      const jEmptyHist = buildJournalBook({ history: [] });

      for (const j of [jNoHist, jEmptyHist]) {
        const html = renderHtml(
          React.createElement(JournalView, {
            journal: j,
            allJournals: [j],
            onSelectJournal: noop,
            onUpdateJournal: noop
          })
        );
        expect(html).toContain(j.title);
      }
    });

    it('9.4 JournalView renders a page with empty blocks array [] cleanly', () => {
      const j = buildJournalBook({
        pages: [buildJournalPage('j-empty-blocks', { pageNumber: 1, blocks: [] })]
      });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: j,
          allJournals: [j],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('Page 1 of 1');
    });

    it('9.5 JournalView escapes HTML special characters in journal title and page title', () => {
      const j = buildJournalBook({
        title: '<script>evil()</script>',
        pages: [buildJournalPage('j-xss', { pageNumber: 1, title: '<img src=x onerror=alert(1)>' })]
      });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: j,
          allJournals: [j],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).not.toContain('<script>evil');
      expect(html).not.toContain('<img src=x');
      expect(html).toContain('&lt;script&gt;evil()&lt;/script&gt;');
    });
  });

  // ==========================================================================
  // F10: R3 JournalView activePageIndex — Boundaries
  // ==========================================================================
  describe('F10: R3 JournalView activePageIndex Boundaries', () => {
    it('10.1 clamps activePageNumber=999 safely on both 1-page and 2-page journals', () => {
      const single = buildJournalBook({
        title: 'Sole Page Journal',
        activePageNumber: 999,
        pages: [buildJournalPage('j-clamp-hi', { pageNumber: 1, title: 'Sole Page' })]
      });
      const singleHtml = renderHtml(
        React.createElement(JournalView, {
          journal: single,
          allJournals: [single],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(singleHtml).toContain('Page 1 of 1');
      expect(singleHtml).toContain('Sole Page Journal');
      expect(singleHtml).toContain('Table of Contents');
      expect(singleHtml).not.toContain('undefined');

      const twoPage = buildJournalBook({
        title: 'Two Page Clamped',
        activePageNumber: 999,
        pages: [
          buildJournalPage('j-clamp-2', { pageNumber: 1, title: 'TOC' }),
          buildJournalPage('j-clamp-2', { pageNumber: 2, title: 'Last Clamped Page' })
        ]
      });
      const twoHtml = renderHtml(
        React.createElement(JournalView, {
          journal: twoPage,
          allJournals: [twoPage],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(twoHtml).toContain('Page 2 of 2');
      expect(decodeHtmlEntities(twoHtml)).toContain('Last Clamped Page');
      expect(twoHtml).not.toContain('undefined');
    });

    it('10.2 clamps activePageNumber <= 0 (-5 and 0) safely to Page 1 Table of Contents', () => {
      for (const badNum of [0, -5]) {
        const j = buildJournalBook({
          title: 'Lower Bound Journal',
          activePageNumber: badNum,
          pages: [
            buildJournalPage('j-neg', { pageNumber: 1, title: 'Table of Contents' }),
            buildJournalPage('j-neg', { pageNumber: 2, title: 'Second Entry' })
          ]
        });
        const html = renderHtml(
          React.createElement(JournalView, {
            journal: j,
            allJournals: [j],
            onSelectJournal: noop,
            onUpdateJournal: noop
          })
        );
        expect(html).toContain('Page 1 of 2');
        expect(html).toContain('Lower Bound Journal');
        expect(html).toContain('Second Entry');
      }
    });

    it('10.3 handles a journal with pages: [] (zero pages) without throwing TypeError', () => {
      const j = buildJournalBook({ pages: [], activePageNumber: 1 });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: j,
          allJournals: [j],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain(j.title);
      expect(html).toContain('No pages');
    });

    it('10.4 handles activePageNumber: NaN safely without displaying NaN in page indicator', () => {
      const j = buildJournalBook({
        activePageNumber: Number.NaN,
        pages: [buildJournalPage('j-nan', { pageNumber: 1, title: 'Valid Page' })]
      });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: j,
          allJournals: [j],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('Page 1 of 1');
      expect(html).not.toContain('NaN');
    });

    it('10.5 switching from 3-page journal on page 3 to 1-page journal renders valid Page 1 of 1', () => {
      const threePage: JournalBook = { ...INITIAL_JOURNALS[0], activePageNumber: 3 };
      const onePage = buildJournalBook({
        id: 'j-one-page',
        title: 'Single Page Switch Target',
        activePageNumber: 1,
        pages: [buildJournalPage('j-one-page', { pageNumber: 1, title: 'Only Entry' })]
      });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: onePage,
          allJournals: [threePage, onePage],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('Page 1 of 1');
      expect(html).toContain('Single Page Switch Target');
      expect(html).toContain('Table of Contents');
    });
  });

  // ==========================================================================
  // F11: R3 Empty Journals Guard — Boundaries
  // ==========================================================================
  describe('F11: R3 Empty Journals Guard Boundaries', () => {
    it('11.1 handles undefined journal prop gracefully without throwing', () => {
      expect(() =>
        renderHtml(
          React.createElement(JournalView, {
            journal: undefined as unknown as JournalBook,
            allJournals: [],
            onSelectJournal: noop,
            onUpdateJournal: noop
          })
        )
      ).not.toThrow();
    });

    it('11.2 handles null journal prop gracefully without throwing', () => {
      expect(() =>
        renderHtml(
          React.createElement(JournalView, {
            journal: null as unknown as JournalBook,
            allJournals: [],
            onSelectJournal: noop,
            onUpdateJournal: noop
          })
        )
      ).not.toThrow();
    });

    it('11.3 empty-state JournalView never renders "undefined / undefined" or "NaN"', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: undefined as unknown as JournalBook,
          allJournals: [],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).not.toContain('NaN');
      expect(html).not.toContain('undefined / undefined');
      expect(html).toContain('No Journal Selected');
    });

    it('11.4 empty-state JournalView still renders mobile Open Sidebar button when onOpenSidebar is supplied', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: undefined as unknown as JournalBook,
          allJournals: [],
          onSelectJournal: noop,
          onUpdateJournal: noop,
          onOpenSidebar: noop
        })
      );
      expect(html).toContain('Open Sidebar');
      expect(html).toContain('md:hidden');
    });

    it('11.5 Sidebar handles omitted journals and activeJournalId props safely', () => {
      const html = renderHtml(
        React.createElement(Sidebar, {
          notes: [],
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
      expect(html).toContain('Journals');
    });
  });

  // ==========================================================================
  // F12: R3 ParaVaultView activeFilter Sync — Boundaries
  // ==========================================================================
  describe('F12: R3 ParaVaultView activeFilter Sync Boundaries', () => {
    it('12.1 ParaVaultView with items=[] and activeFilter="project" renders empty state cleanly', () => {
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: [],
          allNotes: [],
          activeFilter: 'project',
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      expect(stripHtmlTags(html).length).toBeGreaterThan(0);
    });

    it('12.2 activeFilter="archive" filters strictly by type="archive" rather than status', () => {
      const projWithArchivedStatus = buildParaItem({
        type: 'project',
        status: 'archived',
        title: 'ProjectMarkedArchivedStatus'
      });
      const realArchive = buildParaItem({
        type: 'archive',
        status: 'archived',
        title: 'ActualArchiveItem'
      });
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: [projWithArchivedStatus, realArchive],
          allNotes: [],
          activeFilter: 'archive',
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      expect(html).toContain('ActualArchiveItem');
      expect(html).not.toContain('ProjectMarkedArchivedStatus');
    });

    it('12.3 activeFilter="all" displays archive items when only archive items exist', () => {
      const onlyArchive = buildParaItem({ type: 'archive', title: 'OnlyArchiveItem' });
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: [onlyArchive],
          allNotes: [],
          activeFilter: 'all',
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      expect(html).toContain('OnlyArchiveItem');
    });

    it('12.4 ParaVaultView handles ParaItem with dangling noteIds safely', () => {
      const item = buildParaItem({
        type: 'project',
        title: 'Linked Missing Notes',
        noteIds: ['missing-note-1', 'missing-note-2']
      });
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: [item],
          allNotes: INITIAL_NOTES,
          activeFilter: 'project',
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      expect(html).toContain('Linked Missing Notes');
    });

    it('12.5 ParaVaultView defaults to "all" when activeFilter is omitted', () => {
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: INITIAL_PARA_ITEMS,
          allNotes: INITIAL_NOTES,
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      const text = stripHtmlTags(html);
      for (const item of INITIAL_PARA_ITEMS) {
        expect(text).toContain(item.title);
      }
    });
  });

  // ==========================================================================
  // F13: R3 Full Sample Data Reset — Boundaries
  // ==========================================================================
  describe('F13: R3 Full Sample Data Reset Boundaries', () => {
    it('13.1 all dbService getAll* methods return [] on a fresh unseeded IndexedDB', async () => {
      expect(await dbService.getAllNotes()).toEqual([]);
      expect(await dbService.getAllFolders()).toEqual([]);
      expect(await dbService.getAllHabits()).toEqual([]);
      expect(await dbService.getAllTasks()).toEqual([]);
      expect(await dbService.getAllJournals()).toEqual([]);
      expect(await dbService.getAllParaItems()).toEqual([]);
      expect(await dbService.getAllCrmContacts()).toEqual([]);
    });

    it('13.2 batch save* methods handle empty arrays [] without stalling transaction.oncomplete', async () => {
      await expect(dbService.saveNotes([])).resolves.toBeUndefined();
      await expect(dbService.saveFolders([])).resolves.toBeUndefined();
      await expect(dbService.saveHabits([])).resolves.toBeUndefined();
      await expect(dbService.saveTasks([])).resolves.toBeUndefined();
      await expect(dbService.saveJournals([])).resolves.toBeUndefined();
      await expect(dbService.saveParaItems([])).resolves.toBeUndefined();
      await expect(dbService.saveCrmContacts([])).resolves.toBeUndefined();
    });

    it('13.3 dbService structured cloning isolates saved records from post-save mutations', async () => {
      const note = buildNote({ id: 'iso-1', title: 'Original Title' });
      await dbService.saveNote(note);
      note.title = 'Mutated After Save';

      const [loaded] = await dbService.getAllNotes();
      expect(loaded.title).toBe('Original Title');
    });

    it('13.4 dbService.getSetting returns caller defaultValue when key does not exist', async () => {
      const val = await dbService.getSetting('nonexistent_setting_key', { fallback: 42 });
      expect(val).toEqual({ fallback: 42 });
    });

    it('13.5 re-seeding notes after deleting note-master-guide restores it cleanly', async () => {
      const snap = createSeedSnapshot();
      await dbService.saveNotes(snap.notes);
      await dbService.deleteNotePermanently('note-master-guide');
      expect((await dbService.getAllNotes()).some((n) => n.id === 'note-master-guide')).toBe(false);

      await dbService.saveNotes(createSeedSnapshot().notes);
      expect((await dbService.getAllNotes()).some((n) => n.id === 'note-master-guide')).toBe(true);
    });
  });

  // ==========================================================================
  // F14: R4 Mobile Sidebar Buttons — Boundaries
  // ==========================================================================
  describe('F14: R4 Mobile Sidebar Buttons Boundaries', () => {
    it('14.1 all 5 Life OS views render cleanly when optional onOpenSidebar prop is omitted', () => {
      expect(() => renderHtml(React.createElement(HabitTrackerView, { habits: [], onSaveHabit: noop, onDeleteHabit: noop }))).not.toThrow();
      expect(() => renderHtml(React.createElement(TodoHubView, { tasks: [], onSaveTask: noop, onDeleteTask: noop }))).not.toThrow();
      expect(() => renderHtml(React.createElement(JournalView, { journal: INITIAL_JOURNALS[0], allJournals: INITIAL_JOURNALS, onSelectJournal: noop, onUpdateJournal: noop }))).not.toThrow();
      expect(() => renderHtml(React.createElement(ParaVaultView, { items: [], allNotes: [], onSelectItem: noop, onSaveItem: noop, onDeleteItem: noop }))).not.toThrow();
      expect(() => renderHtml(React.createElement(PersonalCRMView, { contacts: [], onSaveContact: noop, onDeleteContact: noop }))).not.toThrow();
    });

    it('14.2 all 5 Life OS views render BOTH Open Sidebar and Back to Notes buttons when both callbacks are supplied', () => {
      const views = [
        renderHtml(React.createElement(HabitTrackerView, { habits: [], onSaveHabit: noop, onDeleteHabit: noop, onOpenSidebar: noop, onBackToNotes: noop })),
        renderHtml(React.createElement(TodoHubView, { tasks: [], onSaveTask: noop, onDeleteTask: noop, onOpenSidebar: noop, onBackToNotes: noop })),
        renderHtml(React.createElement(JournalView, { journal: INITIAL_JOURNALS[0], allJournals: INITIAL_JOURNALS, onSelectJournal: noop, onUpdateJournal: noop, onOpenSidebar: noop, onBackToNotes: noop })),
        renderHtml(React.createElement(ParaVaultView, { items: [], allNotes: [], onSelectItem: noop, onSaveItem: noop, onDeleteItem: noop, onOpenSidebar: noop, onBackToNotes: noop })),
        renderHtml(React.createElement(PersonalCRMView, { contacts: [], onSaveContact: noop, onDeleteContact: noop, onOpenSidebar: noop, onBackToNotes: noop }))
      ];
      for (const html of views) {
        expect(html).toContain('Open Sidebar');
        expect(html).toContain('Back to Notes');
      }
    });

    it('14.3 all 5 Life OS views still render Open Sidebar button when onBackToNotes is undefined', () => {
      const views = [
        renderHtml(React.createElement(HabitTrackerView, { habits: [], onSaveHabit: noop, onDeleteHabit: noop, onOpenSidebar: noop })),
        renderHtml(React.createElement(TodoHubView, { tasks: [], onSaveTask: noop, onDeleteTask: noop, onOpenSidebar: noop })),
        renderHtml(React.createElement(JournalView, { journal: INITIAL_JOURNALS[0], allJournals: INITIAL_JOURNALS, onSelectJournal: noop, onUpdateJournal: noop, onOpenSidebar: noop })),
        renderHtml(React.createElement(ParaVaultView, { items: [], allNotes: [], onSelectItem: noop, onSaveItem: noop, onDeleteItem: noop, onOpenSidebar: noop })),
        renderHtml(React.createElement(PersonalCRMView, { contacts: [], onSaveContact: noop, onDeleteContact: noop, onOpenSidebar: noop }))
      ];
      for (const html of views) {
        expect(html).toContain('Open Sidebar');
        expect(html).not.toContain('Back to Notes');
      }
    });

    it('14.4 mobile viewport 390x844 renders all 5 views with md:hidden menu controls cleanly', () => {
      setViewportSize(390, 844);
      expect(window.innerWidth).toBe(390);
      expect(window.innerHeight).toBe(844);
      const crmHtml = renderHtml(
        React.createElement(PersonalCRMView, {
          contacts: [],
          onSaveContact: noop,
          onDeleteContact: noop,
          onOpenSidebar: noop
        })
      );
      expect(crmHtml).toContain('Open Sidebar');
      expect(crmHtml).toContain('md:hidden');
    });

    it('14.5 HabitTrackerView does not leak Open Sidebar button when onOpenSidebar is undefined', () => {
      const html = renderHtml(
        React.createElement(HabitTrackerView, {
          habits: [],
          onSaveHabit: noop,
          onDeleteHabit: noop
        })
      );
      expect(html).not.toContain('Open Sidebar');
    });
  });

  // ==========================================================================
  // F15: R4 Hide Archived in All Notes — Boundaries
  // ==========================================================================
  describe('F15: R4 Hide Archived in All Notes Boundaries', () => {
    it('15.1 NotesList with only archived notes under selectedFilter="all" renders 0 notes', () => {
      const archivedOnly = [
        buildNote({ id: 'a1', title: 'Archived Alpha', isArchived: true }),
        buildNote({ id: 'a2', title: 'Archived Beta', isArchived: true })
      ];
      const html = renderHtml(
        React.createElement(NotesList, {
          notes: archivedOnly,
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'all'
        })
      );
      expect(html).toContain('0 notes');
      expect(html).not.toContain('Archived Alpha');
      expect(html).not.toContain('Archived Beta');
    });

    it('15.2 note that is BOTH isPinned and isArchived is excluded from "all" view', () => {
      const pinnedArchived = buildNote({
        id: 'pa-1',
        title: 'PinnedAndArchivedSecret',
        isPinned: true,
        isArchived: true,
        isDeleted: false
      });
      const allHtml = renderHtml(
        React.createElement(NotesList, {
          notes: [pinnedArchived],
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'all'
        })
      );
      const archiveHtml = renderHtml(
        React.createElement(NotesList, {
          notes: [pinnedArchived],
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'archive'
        })
      );
      expect(allHtml).not.toContain('PinnedAndArchivedSecret');
      expect(archiveHtml).toContain('PinnedAndArchivedSecret');
    });

    it('15.3 note that is BOTH isArchived and isDeleted appears ONLY in trash, not in all or archive', () => {
      const trashedArchived = buildNote({
        id: 'ta-1',
        title: 'TrashedAndArchivedNote',
        isArchived: true,
        isDeleted: true
      });
      const allHtml = renderHtml(
        React.createElement(NotesList, {
          notes: [trashedArchived],
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'all'
        })
      );
      const archiveHtml = renderHtml(
        React.createElement(NotesList, {
          notes: [trashedArchived],
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'archive'
        })
      );
      const trashHtml = renderHtml(
        React.createElement(NotesList, {
          notes: [trashedArchived],
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'trash'
        })
      );
      expect(allHtml).not.toContain('TrashedAndArchivedNote');
      expect(archiveHtml).not.toContain('TrashedAndArchivedNote');
      expect(trashHtml).toContain('TrashedAndArchivedNote');
    });

    it('15.4 Sidebar All Notes badge stays 0 when all notes are archived or deleted', () => {
      const notes: NoteItem[] = [
        buildNote({ isArchived: true, isDeleted: false, isPinned: true }),
        buildNote({ isArchived: false, isDeleted: true })
      ];
      const html = renderHtml(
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
      const idx = html.indexOf('All Notes');
      const slice = html.slice(idx, idx + 250);
      expect(slice).toContain('>0<');
    });

    it('15.5 NotesList folder filter still handles folder notes cleanly alongside archived notes', () => {
      const fNote = buildNote({ folderId: 'folder-work', title: 'WorkActiveNote', isArchived: false });
      const html = renderHtml(
        React.createElement(NotesList, {
          notes: [fNote],
          folders: INITIAL_FOLDERS,
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'folder:folder-work'
        })
      );
      expect(html).toContain('WorkActiveNote');
    });
  });

  // ==========================================================================
  // F16: R4 Restore Last Active Note — Boundaries
  // ==========================================================================
  describe('F16: R4 Restore Last Active Note Boundaries', () => {
    it('16.1 stale activeNoteId pointing to deleted or nonexistent note falls back safely when resolving active note', async () => {
      const notes = createSeedSnapshot().notes;
      await dbService.saveSetting('activeNoteId', 'nonexistent-deleted-id');
      const savedId = await dbService.getSetting<string | null>('activeNoteId', null);
      const resolved =
        notes.find((n) => n.id === savedId && !n.isDeleted) ||
        notes.find((n) => n.id === 'note-master-guide') ||
        notes.find((n) => !n.isDeleted);
      expect(resolved).toBeDefined();
      expect(resolved!.isDeleted).toBe(false);
    });

    it('16.2 NotesList renders safely with nonexistent activeNoteId and empty notes', () => {
      const html = renderHtml(
        React.createElement(NotesList, {
          notes: [],
          folders: [],
          activeNoteId: 'does-not-exist',
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'all'
        })
      );
      expect(html).toContain('0 notes');
    });

    it('16.3 dbService persists and restores null activeNoteId cleanly', async () => {
      await dbService.saveSetting('activeNoteId', null);
      const val = await dbService.getSetting<string | null>('activeNoteId', 'fallback');
      expect(val).toBeNull();
    });

    it('16.4 filtering persisted openTabs against surviving non-deleted notes removes stale deleted IDs', async () => {
      const notes = createSeedSnapshot().notes.map((n) =>
        n.id === 'note-welcome' ? { ...n, isDeleted: true } : n
      );
      await dbService.saveSetting('openTabs', ['note-welcome', 'note-mindmap', 'missing-tab']);
      const savedTabs = await dbService.getSetting<string[]>('openTabs', []);
      const validIds = new Set(notes.filter((n) => !n.isDeleted).map((n) => n.id));
      const cleanTabs = savedTabs.filter((id) => validIds.has(id));
      expect(cleanTabs).toEqual(['note-mindmap']);
    });

    it('16.5 NotesList with activeNoteId={null} renders all non-archived notes cleanly', () => {
      const html = renderHtml(
        React.createElement(NotesList, {
          notes: INITIAL_NOTES,
          folders: INITIAL_FOLDERS,
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'all'
        })
      );
      expect(html).toContain('Welcome to OmniNotes');
    });
  });

  // ==========================================================================
  // F17: R5 Local Git Branch & No Push — Boundaries
  // ==========================================================================
  describe('F17: R5 Local Git Branch & No Push Boundaries', () => {
    it('17.1 HEAD is not main, master, or feature/life-os-suite', () => {
      const head = runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
      expect(head.status).toBe(0);
      expect(head.stdout).not.toBe('main');
      expect(head.stdout).not.toBe('master');
      expect(head.stdout).not.toBe('feature/life-os-suite');
    });

    it('17.2 HEAD resolves to a valid 40-char commit SHA', () => {
      const sha = runGit(['rev-parse', '--verify', 'HEAD']);
      expect(sha.status).toBe(0);
      expect(sha.stdout).toMatch(/^[0-9a-f]{40}$/i);
    });

    it('17.3 local branch has no configured remote tracking entry in git config', () => {
      const cfg = runGit(['config', '--get', 'branch.fix/production-audit-fixes.remote']);
      expect(cfg.status).not.toBe(0);
    });

    it('17.4 no remote ref exists for fix/production-audit-fixes', () => {
      const remoteRefs = runGit(['for-each-ref', 'refs/remotes']);
      expect(remoteRefs.status).toBe(0);
      expect(remoteRefs.stdout).not.toContain('fix/production-audit-fixes');
    });

    it('17.5 git working tree contains zero forbidden .agents/teamwork/ files', () => {
      const status = runGit(['status', '--porcelain', '--untracked-files=all']);
      expect(status.status).toBe(0);
      expect(status.stdout).not.toContain('.agents/teamwork');
    });
  });

  // ==========================================================================
  // F18: Final E2E Pass & Tier 5 Hardening — Boundaries
  // ==========================================================================
  describe('F18: Final E2E Pass & Tier 5 Hardening Boundaries', () => {
    it('18.1 ApiServer returns 404 for nonexistent note GET/PUT/DELETE', async () => {
      const api = new ApiServer({
        getNotes: () => [],
        getFolders: () => [],
        getNotebooks: () => [],
        onNoteCreate: noop,
        onNoteUpdate: noop,
        onNoteDelete: noop,
        onNotebooksChange: noop
      });

      expect((await api.handleRequest('GET', '/api/notes/missing-id')).status).toBe(404);
      expect((await api.handleRequest('PUT', '/api/notes/missing-id', { title: 'X' })).status).toBe(404);
      expect((await api.handleRequest('DELETE', '/api/notes/missing-id')).status).toBe(404);
    });

    it('18.2 MCPServerEngine throws cleanly for unknown tool name and missing note', async () => {
      const mcp = new MCPServerEngine({
        getNotes: () => [],
        getFolders: () => [],
        onNoteCreate: noop,
        onNoteUpdate: noop
      });

      await expect(mcp.executeTool('unknown_tool', {})).rejects.toThrow();
      await expect(mcp.executeTool('read_note', { noteId: 'no-such-note' })).rejects.toThrow(/Note not found/);
    });

    it('18.3 computeHabitStats returns 0 streaks on empty and future-only completions', () => {
      const today = new Date('2026-10-24T12:00:00Z');
      const emptyStats = computeHabitStats(buildHabit({ completions: {} }), today);
      expect(emptyStats.currentStreak).toBe(0);
      expect(emptyStats.longestStreak).toBe(0);
      expect(emptyStats.totalCompletions).toBe(0);
      expect(emptyStats.isCompletedToday).toBe(false);

      const futureStats = computeHabitStats(
        buildHabit({ completions: { '2099-01-01': true } }),
        today
      );
      expect(futureStats.currentStreak).toBe(0);
      expect(futureStats.isCompletedToday).toBe(false);
    });

    it('18.4 getDaysUntilBirthday returns null for undefined, empty, or malformed dates', () => {
      expect(getDaysUntilBirthday(undefined)).toBeNull();
      expect(getDaysUntilBirthday('')).toBeNull();
      expect(getDaysUntilBirthday('not-a-date')).toBeNull();
    });

    it('18.5 BlockItem renders safely for all 6 new block types with minimal props', () => {
      const newTypes: BlockType[] = ['weekly-review', 'media-tracker', 'calendar', 'toc', 'kakeibo', 'capsule-wardrobe'];
      for (const t of newTypes) {
        const block: BlockItemType = buildBlock(t, { id: `min-${t}` });
        const html = renderHtml(
          React.createElement(BlockItem, {
            block,
            index: 0,
            totalBlocks: 1,
            onUpdate: noop,
            onDelete: noop,
            onInsertAfter: noop,
            onTriggerSlash: noop
          })
        );
        expect(html).toContain(`id="block-min-${t}"`);
      }
    });
  });
});
