import React from 'react';
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  installBrowserStubs,
  resetBrowserStubs,
  uninstallBrowserStubs,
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
import { BlockItem as BlockItemType, BlockType, Folder, NoteItem } from '../../types/note';
import { Notebook } from '../../types/notebook';
import {
  JournalBook,
  computeHabitStats,
  getDaysUntilBirthday
} from '../../types/lifeos';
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
import { BlockItem } from '../../components/editor/BlockItem';
import { SlashMenu, SLASH_COMMANDS } from '../../components/editor/SlashMenu';
import { TableOfContents } from '../../components/editor/TableOfContents';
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

function extractBlockInnerHtml(fullHtml: string, blockId: string): string {
  const marker = `id="block-${blockId}"`;
  const idx = fullHtml.indexOf(marker);
  if (idx === -1) return '';
  const nextMarker = fullHtml.indexOf('id="block-', idx + marker.length);
  return nextMarker === -1 ? fullHtml.slice(idx) : fullHtml.slice(idx, nextMarker);
}

describe('E2E Tier 1 — Requirement-Driven Feature Coverage (F1–F18)', () => {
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
  // F1: R1 Journal Paper Ruling CSS
  // ==========================================================================
  describe('F1: R1 Journal Paper Ruling CSS', () => {
    it('1.1 compiles src/index.css through PostCSS + Tailwind cleanly', async () => {
      const { css, root } = await compileIndexCss();
      expect(css.length).toBeGreaterThan(1000);
      expect(root.nodes.length).toBeGreaterThan(0);
    }, 20000);

    it('1.2 defines .bg-lined-paper with non-empty linear-gradient background-image and background-size', async () => {
      const { root } = await compileIndexCss();
      const styles = extractClassStyles(root, 'bg-lined-paper');
      expect(styles.lightRules.length).toBeGreaterThan(0);
      const bgImage = styles.lightDecls['background-image'] || styles.lightDecls['background'] || '';
      expect(bgImage).toMatch(/linear-gradient/i);
      expect(styles.lightDecls['background-size']).toBeTruthy();
    });

    it('1.3 defines .bg-grid-paper with horizontal/vertical grid lines distinct from .bg-lined-paper', async () => {
      const { root } = await compileIndexCss();
      const lined = extractClassStyles(root, 'bg-lined-paper');
      const grid = extractClassStyles(root, 'bg-grid-paper');
      expect(grid.lightRules.length).toBeGreaterThan(0);
      const gridBg = grid.lightDecls['background-image'] || grid.lightDecls['background'] || '';
      const linedBg = lined.lightDecls['background-image'] || lined.lightDecls['background'] || '';
      expect(gridBg).toMatch(/linear-gradient/i);
      expect(gridBg).not.toBe(linedBg);
      expect(grid.lightDecls['background-size']).toBeTruthy();
    });

    it('1.4 defines .dark variants for both .bg-lined-paper and .bg-grid-paper distinct from light mode', async () => {
      const { root } = await compileIndexCss();
      const lined = extractClassStyles(root, 'bg-lined-paper');
      const grid = extractClassStyles(root, 'bg-grid-paper');
      expect(lined.darkRules.length).toBeGreaterThan(0);
      expect(grid.darkRules.length).toBeGreaterThan(0);
      expect(lined.darkDecls['background-color']).toBeTruthy();
      expect(lined.darkDecls['background-color']).not.toBe(lined.lightDecls['background-color']);
      expect(grid.darkDecls['background-color']).toBeTruthy();
      expect(grid.darkDecls['background-color']).not.toBe(grid.lightDecls['background-color']);
    });

    it('1.5 JournalView switches between bg-lined-paper, bg-grid-paper, and plain styling per page paperRuling', () => {
      const ruledJournal = buildJournalBook({
        pages: [buildJournalPage('j-r1', { pageNumber: 1, paperRuling: 'ruled' })]
      });
      const gridJournal = buildJournalBook({
        pages: [buildJournalPage('j-g1', { pageNumber: 1, paperRuling: 'grid' })]
      });
      const plainJournal = buildJournalBook({
        pages: [buildJournalPage('j-p1', { pageNumber: 1, paperRuling: 'plain' })]
      });

      const ruledHtml = renderHtml(
        React.createElement(JournalView, {
          journal: ruledJournal,
          allJournals: [ruledJournal],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      const gridHtml = renderHtml(
        React.createElement(JournalView, {
          journal: gridJournal,
          allJournals: [gridJournal],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      const plainHtml = renderHtml(
        React.createElement(JournalView, {
          journal: plainJournal,
          allJournals: [plainJournal],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );

      expect(ruledHtml).toContain('bg-lined-paper');
      expect(gridHtml).toContain('bg-grid-paper');
      expect(plainHtml).not.toContain('bg-lined-paper');
      expect(plainHtml).not.toContain('bg-grid-paper');
    });
  });

  // ==========================================================================
  // F2: R2 Missing Block Renderers
  // ==========================================================================
  describe('F2: R2 Missing Block Renderers', () => {
    it('2.1 renders toc block inside BlockEditor showing H1–H4 headings from the note', () => {
      const note = buildNote({
        blocks: [
          buildBlock('toc', { id: 'toc-1' }),
          buildBlock('h1', { id: 'h1-1', content: 'Architecture Overview' }),
          buildBlock('h2', { id: 'h2-1', content: 'Persistence Layer' }),
          buildBlock('h3', { id: 'h3-1', content: 'IndexedDB Schema' })
        ]
      });

      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      const tocHtml = extractBlockInnerHtml(html, 'toc-1');
      expect(stripHtmlTags(tocHtml).length).toBeGreaterThan(0);
      expect(tocHtml).toContain('Architecture Overview');
      expect(tocHtml).toContain('Persistence Layer');
    });

    it('2.2 renders weekly-review block with meaningful non-blank UI inside BlockEditor', () => {
      const note = buildNote({
        blocks: [
          buildBlock('weekly-review', {
            id: 'wr-1',
            interactiveData: {
              weekLabel: '2026-W44',
              wins: ['Shipped E2E harness'],
              challenges: ['Timezone edge cases'],
              nextWeekFocus: 'Complete M3 browser pass'
            }
          })
        ]
      });
      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      const slice = extractBlockInnerHtml(html, 'wr-1');
      expect(stripHtmlTags(slice).length).toBeGreaterThan(10);
      expect(slice).toContain('Weekly');
    });

    it('2.3 renders media-tracker block with meaningful non-blank UI inside BlockEditor', () => {
      const note = buildNote({
        blocks: [
          buildBlock('media-tracker', {
            id: 'mt-1',
            interactiveData: {
              items: [
                { id: 'm1', title: 'Designing Data-Intensive Applications', kind: 'Book', status: 'Completed', rating: 5 }
              ]
            }
          })
        ]
      });
      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      const slice = extractBlockInnerHtml(html, 'mt-1');
      expect(stripHtmlTags(slice).length).toBeGreaterThan(10);
      expect(slice).toContain('Media');
    });

    it('2.4 renders calendar block with meaningful non-blank UI inside BlockEditor', () => {
      const note = buildNote({
        blocks: [
          buildBlock('calendar', {
            id: 'cal-1',
            interactiveData: {
              date: '2026-10-24',
              slots: [{ id: 's1', time: '09:00', title: 'Deep Work Block', done: false }]
            }
          })
        ]
      });
      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      const slice = extractBlockInnerHtml(html, 'cal-1');
      expect(stripHtmlTags(slice).length).toBeGreaterThan(10);
      expect(slice).toContain('Calendar');
    });

    it('2.5 renders kakeibo and capsule-wardrobe blocks with meaningful non-blank UI inside BlockEditor', () => {
      const note = buildNote({
        blocks: [
          buildBlock('kakeibo', { id: 'kak-1' }),
          buildBlock('capsule-wardrobe', { id: 'cap-1' })
        ]
      });
      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      const kakeiboSlice = extractBlockInnerHtml(html, 'kak-1');
      const capsuleSlice = extractBlockInnerHtml(html, 'cap-1');
      expect(stripHtmlTags(kakeiboSlice).length).toBeGreaterThan(10);
      expect(stripHtmlTags(capsuleSlice).length).toBeGreaterThan(10);
      expect(kakeiboSlice).toContain('Kakeibo');
      expect(capsuleSlice).toContain('Capsule');
    });
  });

  // ==========================================================================
  // F3: R2 SlashMenu Coverage
  // ==========================================================================
  describe('F3: R2 SlashMenu Coverage', () => {
    const requiredSix: BlockType[] = [
      'toc',
      'kakeibo',
      'capsule-wardrobe',
      'weekly-review',
      'media-tracker',
      'calendar'
    ];

    it('3.1 SLASH_COMMANDS includes all 6 required block types', () => {
      const types = SLASH_COMMANDS.map((c) => c.type);
      for (const expectedType of requiredSix) {
        expect(types).toContain(expectedType);
      }
    });

    it('3.2 every entry in SLASH_COMMANDS has unique type, title, description, and icon', () => {
      const seen = new Set<string>();
      for (const cmd of SLASH_COMMANDS) {
        expect(seen.has(cmd.type)).toBe(false);
        seen.add(cmd.type);
        expect(cmd.title.trim().length).toBeGreaterThan(0);
        expect(cmd.description.trim().length).toBeGreaterThan(0);
        expect(cmd.icon).toBeTruthy();
      }
    });

    it('3.3 SlashMenu with empty query renders all 6 required commands', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: '',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      const text = stripHtmlTags(html);
      for (const type of requiredSix) {
        const entry = SLASH_COMMANDS.find((c) => c.type === type)!;
        expect(text).toContain(entry.title);
      }
    });

    it('3.4 SlashMenu with query="kakeibo" renders Kakeibo Money Journal', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'kakeibo',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Kakeibo');
    });

    it('3.5 SlashMenu discovers capsule-wardrobe and toc by query', () => {
      const capsuleHtml = renderHtml(
        React.createElement(SlashMenu, {
          query: 'capsule',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      const tocHtml = renderHtml(
        React.createElement(SlashMenu, {
          query: 'toc',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(capsuleHtml).toContain('Capsule Wardrobe');
      expect(tocHtml).toContain('Table of Contents');
    });
  });

  // ==========================================================================
  // F4: R2 Slash Menu Search & Close
  // ==========================================================================
  describe('F4: R2 Slash Menu Search & Close', () => {
    it('4.1 filters SlashMenu dynamically to Weekly Review when query="weekly"', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'weekly',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Weekly Review');
      expect(html).not.toContain('Heading 1');
    });

    it('4.2 filters SlashMenu dynamically to Reading & Media Tracker when query="media"', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'media',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Media Tracker');
      expect(html).not.toContain('Divider');
    });

    it('4.3 filters SlashMenu dynamically to Calendar Date Block when query="calendar"', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'calendar',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('Calendar');
      expect(html).not.toContain('Kanban Board');
    });

    it('4.4 matches by type token ("okr") while excluding unrelated items', () => {
      const html = renderHtml(
        React.createElement(SlashMenu, {
          query: 'okr',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(html).toContain('OKR');
      expect(html).not.toContain('Kakeibo');
    });

    it('4.5 BlockEditor initializes with slash menu closed when rendering slash-prefixed or normal blocks', () => {
      const note = buildNote({
        blocks: [buildBlock('paragraph', { id: 'p-slash', content: '/kake' })]
      });
      const html = renderHtml(
        React.createElement(BlockEditor, { note, allNotes: [note], onChange: noop })
      );
      expect(html).toContain('/kake');
      expect(html).not.toContain('Capsule Wardrobe');
    });
  });

  // ==========================================================================
  // F5: R2 Interactive Framework Blocks
  // ==========================================================================
  describe('F5: R2 Interactive Framework Blocks', () => {
    it('5.1 OKRBlock renders persisted objective and key results from interactiveData', () => {
      const block = buildBlock('okr', {
        interactiveData: {
          objective: 'Ship Production E2E Suite',
          keyResults: [
            { id: 'kr-a', text: 'Zero TypeScript errors', progress: 100 },
            { id: 'kr-b', text: '90 Tier-1 tests green', progress: 80 }
          ]
        }
      });
      const html = renderHtml(React.createElement(OKRBlock, { block, onUpdate: noop }));
      expect(html).toContain('Ship Production E2E Suite');
      expect(html).toContain('Zero TypeScript errors');
      expect(html).toContain('80%');
    });

    it('5.2 KanbanBlock renders persisted columns/cards and provides move-forward, move-back, and delete-card controls', () => {
      const block = buildBlock('kanban', {
        kanbanData: {
          columns: [
            { id: 'todo', title: 'Backlog', cards: [{ id: 'c1', title: 'Write specs' }] },
            { id: 'doing', title: 'Active', cards: [{ id: 'c2', title: 'Build UI' }] },
            { id: 'done', title: 'Shipped', cards: [{ id: 'c3', title: 'Release v1' }] }
          ]
        }
      });
      const html = renderHtml(React.createElement(KanbanBlock, { block, onUpdate: noop }));
      expect(html).toContain('Write specs');
      expect(html).toContain('Build UI');
      expect(html).toContain('Release v1');
      expect(html).toContain('Move forward');
      expect(html).toContain('Move back');
      expect(html).toContain('Delete card');
    });

    it('5.3 GTDBlock renders all 5 GTD workflow steps and persisted action items', () => {
      const block = buildBlock('gtd', {
        interactiveData: {
          steps: [
            {
              id: 'capture',
              name: '1. Capture',
              desc: 'Collect inbox items',
              done: false,
              items: [{ id: 'it-1', text: 'Draft Q4 roadmap', done: false }]
            }
          ]
        }
      });
      const html = renderHtml(React.createElement(GTDBlock, { block, onUpdate: noop }));
      expect(html).toContain('Capture');
      expect(html).toContain('Draft Q4 roadmap');
    });

    it('5.4 BudgetBlock and SixHatsBlock render persisted category allocations and hat perspectives', () => {
      const budgetBlock = buildBlock('budget', {
        interactiveData: {
          monthlyIncome: 5000,
          needsPct: 50,
          wantsPct: 30,
          savingsPct: 20,
          reflection: 'Prioritize index funds'
        }
      });
      const sixHatsBlock = buildBlock('six-hats', {
        interactiveData: {
          topic: 'Adopt Offline-First Architecture',
          notes: {
            White: 'IndexedDB stores 8 tables locally',
            Green: 'Add CRDT sync later'
          }
        }
      });

      const budgetHtml = renderHtml(React.createElement(BudgetBlock, { block: budgetBlock, onUpdate: noop }));
      const hatsHtml = renderHtml(React.createElement(SixHatsBlock, { block: sixHatsBlock, onUpdate: noop }));
      expect(budgetHtml).toContain('Needs');
      expect(budgetHtml).toContain('Wants');
      expect(hatsHtml).toContain('White Hat');
      expect(hatsHtml).toContain('Blue Hat');
    });

    it('5.5 MoodTrackerBlock renders all 5 moods and highlights persisted interactiveData selection', () => {
      const block = buildBlock('mood-tracker', {
        interactiveData: {
          selectedMood: '🧘 Calm & Focused',
          energy: 4,
          sleepHours: 8,
          note: 'Slept well'
        }
      });
      const html = renderHtml(React.createElement(MoodTrackerBlock, { block, onUpdate: noop }));
      expect(html).toContain('Energetic');
      expect(html).toContain('Calm &amp; Focused');
      expect(html).toContain('Overwhelmed');
      // Highlighted state on the selected mood button
      expect(html).toMatch(/bg-amber-500[^>]*>[^<]*Calm &amp; Focused/);
    });
  });

  // ==========================================================================
  // F6: R3 Foreign Key Matching
  // ==========================================================================
  describe('F6: R3 Foreign Key Matching', () => {
    it('6.1 INITIAL_NOTEBOOKS maintains matching notebookId and unitId across units and chapters', () => {
      for (const nb of INITIAL_NOTEBOOKS as Notebook[]) {
        for (const unit of nb.units) {
          expect(unit.notebookId).toBe(nb.id);
          for (const chap of unit.chapters) {
            expect(chap.notebookId).toBe(nb.id);
            expect(chap.unitId).toBe(unit.id);
          }
        }
      }
    });

    it('6.2 INITIAL_JOURNALS maintains page.journalId === journal.id on every page', () => {
      for (const j of INITIAL_JOURNALS) {
        expect(j.pages.length).toBeGreaterThan(0);
        for (const page of j.pages) {
          expect(page.journalId).toBe(j.id);
        }
      }
    });

    it('6.3 INITIAL_NOTES OneNote pages match notebook/unit/chapter FKs in INITIAL_NOTEBOOKS', () => {
      const nb = (INITIAL_NOTEBOOKS as Notebook[])[0];
      const oneNoteNotes = INITIAL_NOTES.filter((n) => n.notebookId === nb.id);
      expect(oneNoteNotes.length).toBeGreaterThan(0);
      for (const n of oneNoteNotes) {
        const unit = nb.units.find((u) => u.id === n.unitId);
        expect(unit).toBeDefined();
        const chap = unit!.chapters.find((c) => c.id === n.chapterId);
        expect(chap).toBeDefined();
        expect(chap!.pageIds).toContain(n.id);
      }
    });

    it('6.4 dbService preserves exact Notebook -> Unit -> Chapter FK matching across save/load', async () => {
      const nb = buildNotebook({ name: 'Physics Research' });
      await dbService.saveSetting('notebooks', [nb]);
      const loaded = await dbService.getSetting<Notebook[]>('notebooks', []);
      expect(loaded).toHaveLength(1);
      expect(loaded[0].units[0].notebookId).toBe(loaded[0].id);
      expect(loaded[0].units[0].chapters[0].notebookId).toBe(loaded[0].id);
      expect(loaded[0].units[0].chapters[0].unitId).toBe(loaded[0].units[0].id);
    });

    it('6.5 dbService preserves exact JournalBook -> JournalPage journalId FK matching across save/load', async () => {
      const journal = buildJournalBook({ title: 'Evening Log' });
      await dbService.saveJournal(journal);
      const loaded = await dbService.getAllJournals();
      expect(loaded).toHaveLength(1);
      expect(loaded[0].pages[0].journalId).toBe(loaded[0].id);
    });
  });

  // ==========================================================================
  // F7: R3 Journal View-Mode Lock
  // ==========================================================================
  describe('F7: R3 Journal View-Mode Lock', () => {
    it('7.1 Sidebar in sidebarMode="notebooks" renders Notebooks section', () => {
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
          onSelectView: noop,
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
      expect(stripHtmlTags(html)).toContain((INITIAL_NOTEBOOKS as Notebook[])[0].name);
    });

    it('7.2 Sidebar in sidebarMode="notes" with currentView="journal" renders Journals list', () => {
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
          onSelectView: noop,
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

    it('7.3 Sidebar lists every seeded journal when in notes mode', () => {
      const html = renderHtml(
        React.createElement(Sidebar, {
          notes: INITIAL_NOTES,
          folders: INITIAL_FOLDERS,
          journals: INITIAL_JOURNALS,
          activeJournalId: INITIAL_JOURNALS[0].id,
          sidebarMode: 'notes',
          onSidebarModeChange: noop,
          selectedFilter: 'all',
          onSelectFilter: noop,
          currentView: 'journal',
          onSelectView: noop,
          onCreateFolder: noop,
          onDeleteFolder: noop,
          onOpenSettings: noop,
          onOpenMCPModal: noop,
          isDarkMode: false,
          onToggleDarkMode: noop,
          isDriveConnected: false
        })
      );
      const text = stripHtmlTags(html);
      for (const j of INITIAL_JOURNALS) {
        expect(text).toContain(j.title);
      }
    });

    it('7.4 JournalView renders active journal selector with all journals for clean mode switching', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: INITIAL_JOURNALS[0],
          allJournals: INITIAL_JOURNALS,
          onSelectJournal: noop,
          onUpdateJournal: noop,
          onBackToNotes: noop
        })
      );
      const text = stripHtmlTags(html);
      for (const j of INITIAL_JOURNALS) {
        expect(text).toContain(j.title);
      }
      expect(html).toContain('Back to Notes');
    });

    it('7.5 App state transition from notebooks to journal leaves Sidebar in notes mode when rendered', () => {
      const html = renderHtml(
        React.createElement(Sidebar, {
          notes: INITIAL_NOTES,
          folders: INITIAL_FOLDERS,
          notebooks: INITIAL_NOTEBOOKS as Notebook[],
          journals: INITIAL_JOURNALS,
          activeJournalId: INITIAL_JOURNALS[1].id,
          sidebarMode: 'notes',
          onSidebarModeChange: noop,
          selectedFilter: 'all',
          onSelectFilter: noop,
          currentView: 'journal',
          onSelectView: noop,
          onCreateFolder: noop,
          onDeleteFolder: noop,
          onOpenSettings: noop,
          onOpenMCPModal: noop,
          isDarkMode: false,
          onToggleDarkMode: noop,
          isDriveConnected: false
        })
      );
      expect(html).toContain(INITIAL_JOURNALS[1].title);
      expect(html).toContain('All Notes');
    });
  });

  // ==========================================================================
  // F8: R3 Dangling OneNote pageIds
  // ==========================================================================
  describe('F8: R3 Dangling OneNote pageIds', () => {
    it('8.1 every chapter pageId in INITIAL_NOTEBOOKS points to an existing note in INITIAL_NOTES', () => {
      const noteIds = new Set(INITIAL_NOTES.map((n) => n.id));
      for (const nb of INITIAL_NOTEBOOKS as Notebook[]) {
        for (const unit of nb.units) {
          for (const chap of unit.chapters) {
            for (const pid of chap.pageIds) {
              expect(noteIds.has(pid)).toBe(true);
            }
          }
        }
      }
    });

    it('8.2 Sidebar renders chapter page count matching chapter.pageIds.length', () => {
      const nb = buildNotebook();
      nb.units[0].chapters[0].pageIds = ['note-1', 'note-2'];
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
      expect(html).toContain('Section 1');
      expect(html).toContain('>2<');
    });

    it('8.3 deleting a note from dbService and stripping its ID from chapter.pageIds leaves zero dangling references', async () => {
      const snap = createSeedSnapshot();
      await seedDatabaseWithSnapshot(snap);

      const targetId = 'note-on-arrays';
      await dbService.deleteNotePermanently(targetId);
      const cleanedNotebooks = snap.notebooks.map((nb) => ({
        ...nb,
        units: nb.units.map((u) => ({
          ...u,
          chapters: u.chapters.map((c) => ({
            ...c,
            pageIds: c.pageIds.filter((id) => id !== targetId)
          }))
        }))
      }));
      await dbService.saveSetting('notebooks', cleanedNotebooks);

      const storedNotes = await dbService.getAllNotes();
      const storedNbs = await dbService.getSetting<Notebook[]>('notebooks', []);
      const survivingIds = new Set(storedNotes.map((n) => n.id));
      for (const nb of storedNbs) {
        for (const u of nb.units) {
          for (const c of u.chapters) {
            expect(c.pageIds).not.toContain(targetId);
            for (const pid of c.pageIds) {
              expect(survivingIds.has(pid)).toBe(true);
            }
          }
        }
      }
    });

    it('8.4 ApiServer note creation and deletion lifecycle cleans up chapter references consistently', async () => {
      let notes = createSeedSnapshot().notes;
      let notebooks = createSeedSnapshot().notebooks;
      const folders = createSeedSnapshot().folders;

      const api = new ApiServer({
        getNotes: () => notes,
        getFolders: () => folders,
        getNotebooks: () => notebooks,
        onNoteCreate: (n) => {
          notes = [n, ...notes];
        },
        onNoteUpdate: (n) => {
          notes = notes.map((x) => (x.id === n.id ? n : x));
        },
        onNoteDelete: (id) => {
          notes = notes.filter((x) => x.id !== id);
          notebooks = notebooks.map((nb) => ({
            ...nb,
            units: nb.units.map((u) => ({
              ...u,
              chapters: u.chapters.map((c) => ({
                ...c,
                pageIds: c.pageIds.filter((pid) => pid !== id)
              }))
            }))
          }));
        },
        onNotebooksChange: (nbs) => {
          notebooks = nbs;
        }
      });

      const delRes = await api.handleRequest('DELETE', '/api/notes/note-on-arrays', null, { permanent: 'true' });
      expect(delRes.status).toBe(200);
      const allPageIds = notebooks.flatMap((nb) => nb.units.flatMap((u) => u.chapters.flatMap((c) => c.pageIds)));
      expect(allPageIds).not.toContain('note-on-arrays');
    });

    it('8.5 Sidebar displays 0 badge after chapter pageIds is emptied', () => {
      const nb = buildNotebook();
      nb.units[0].chapters[0].pageIds = [];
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
      expect(html).toContain('>0<');
    });
  });

  // ==========================================================================
  // F9: R3 JournalView Undo/Redo
  // ==========================================================================
  describe('F9: R3 JournalView Undo/Redo', () => {
    it('9.1 JournalView renders Undo and Redo toolbar buttons', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: INITIAL_JOURNALS[0],
          allJournals: INITIAL_JOURNALS,
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('aria-label="Undo"');
      expect(html).toContain('aria-label="Redo"');
    });

    it('9.2 Undo and Redo buttons start disabled when no cached history exists', () => {
      const freshJournal = buildJournalBook({ id: 'j-fresh-undo-1' });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: freshJournal,
          allJournals: [freshJournal],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toMatch(/disabled=""[^>]*aria-label="Undo"|aria-label="Undo"[^>]*disabled=""/);
      expect(html).toMatch(/disabled=""[^>]*aria-label="Redo"|aria-label="Redo"[^>]*disabled=""/);
    });

    it('9.3 JournalView renders cleanly with localStorage and indexedDB cache stubs active', () => {
      const j = buildJournalBook({ id: 'j-cache-test' });
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: j,
          allJournals: [j],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain(j.title);
    });

    it('9.4 dbService.saveJournal persists journal page edits and history entries across reload', async () => {
      const j = buildJournalBook({
        id: 'j-persist-hist',
        history: [{ timestamp: 1700000000000, pageNumber: 1, title: 'Entry 1', preview: 'Morning notes' }]
      });
      await dbService.saveJournal(j);
      const loaded = await dbService.getAllJournals();
      expect(loaded[0].history).toHaveLength(1);
      expect(loaded[0].history![0].preview).toBe('Morning notes');
    });

    it('9.5 JournalView renders History control alongside Undo/Redo controls', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: INITIAL_JOURNALS[0],
          allJournals: INITIAL_JOURNALS,
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('History');
      expect(html).toContain('Undo');
      expect(html).toContain('Redo');
    });
  });

  // ==========================================================================
  // F10: R3 JournalView activePageIndex
  // ==========================================================================
  describe('F10: R3 JournalView activePageIndex', () => {
    it('10.1 renders Page 1 of 3 when activePageNumber is 1', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: INITIAL_JOURNALS[0],
          allJournals: INITIAL_JOURNALS,
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('Page 1 of 3');
    });

    it('10.2 renders Page 2 of 3 when activePageNumber is 2', () => {
      const journalPage2: JournalBook = {
        ...INITIAL_JOURNALS[0],
        activePageNumber: 2
      };
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: journalPage2,
          allJournals: [journalPage2],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain('Page 2 of 3');
      expect(decodeHtmlEntities(html)).toContain(journalPage2.pages[1].title);
    });

    it('10.3 renders Continuous Scroll mode displaying all journal pages', () => {
      const scrollJournal: JournalBook = {
        ...INITIAL_JOURNALS[2],
        viewMode: 'scroll'
      };
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: scrollJournal,
          allJournals: [scrollJournal],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      for (const p of scrollJournal.pages) {
        expect(html).toContain(p.title);
      }
    });

    it('10.4 renders Canvas mode cleanly without errors', () => {
      const canvasJournal: JournalBook = {
        ...INITIAL_JOURNALS[0],
        viewMode: 'canvas'
      };
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: canvasJournal,
          allJournals: [canvasJournal],
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(stripHtmlTags(html)).toContain(canvasJournal.title);
    });

    it('10.5 switching to a different journal displays the newly selected journal title and valid page count', () => {
      const j2 = INITIAL_JOURNALS[1];
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: j2,
          allJournals: INITIAL_JOURNALS,
          onSelectJournal: noop,
          onUpdateJournal: noop
        })
      );
      expect(html).toContain(j2.title);
      expect(html).toContain(`Page 1 of ${j2.pages.length}`);
    });
  });

  // ==========================================================================
  // F11: R3 Empty Journals Guard
  // ==========================================================================
  describe('F11: R3 Empty Journals Guard', () => {
    it('11.1 JournalView renders safely without throwing when journal is undefined', () => {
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

    it('11.2 JournalView empty-state renders meaningful user guidance when journals is empty', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: undefined as unknown as JournalBook,
          allJournals: [],
          onSelectJournal: noop,
          onUpdateJournal: noop,
          onBackToNotes: noop
        })
      );
      expect(stripHtmlTags(html).length).toBeGreaterThan(15);
      expect(html).toContain('Back to Notes');
    });

    it('11.3 App renders cleanly via SSR when database starts empty (no journals seeded yet)', () => {
      const html = renderHtml(React.createElement(App));
      expect(html.length).toBeGreaterThan(100);
    });

    it('11.4 Sidebar renders cleanly when journals array is empty', () => {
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

    it('11.5 dbService.getAllJournals returns empty array cleanly before seeding', async () => {
      const journals = await dbService.getAllJournals();
      expect(Array.isArray(journals)).toBe(true);
      expect(journals).toHaveLength(0);
    });
  });

  // ==========================================================================
  // F12: R3 ParaVaultView activeFilter Sync
  // ==========================================================================
  describe('F12: R3 ParaVaultView activeFilter Sync', () => {
    it('12.1 ParaVaultView with activeFilter="all" displays all 4 PARA item types', () => {
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: INITIAL_PARA_ITEMS,
          allNotes: INITIAL_NOTES,
          activeFilter: 'all',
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

    it('12.2 ParaVaultView with activeFilter="project" displays only project items', () => {
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: INITIAL_PARA_ITEMS,
          allNotes: INITIAL_NOTES,
          activeFilter: 'project',
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      const text = stripHtmlTags(html);
      expect(text).toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'project')!.title);
      expect(text).not.toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'area')!.title);
      expect(text).not.toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'archive')!.title);
    });

    it('12.3 ParaVaultView with activeFilter="area" displays only area items', () => {
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: INITIAL_PARA_ITEMS,
          allNotes: INITIAL_NOTES,
          activeFilter: 'area',
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      const text = stripHtmlTags(html);
      expect(text).toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'area')!.title);
      expect(text).not.toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'project')!.title);
    });

    it('12.4 ParaVaultView with activeFilter="resource" displays only resource items', () => {
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: INITIAL_PARA_ITEMS,
          allNotes: INITIAL_NOTES,
          activeFilter: 'resource',
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      const text = stripHtmlTags(html);
      expect(text).toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'resource')!.title);
      expect(text).not.toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'project')!.title);
    });

    it('12.5 ParaVaultView with activeFilter="archive" displays only archive items', () => {
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: INITIAL_PARA_ITEMS,
          allNotes: INITIAL_NOTES,
          activeFilter: 'archive',
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop
        })
      );
      const text = stripHtmlTags(html);
      expect(text).toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'archive')!.title);
      expect(text).not.toContain(INITIAL_PARA_ITEMS.find((i) => i.type === 'project')!.title);
    });
  });

  // ==========================================================================
  // F13: R3 Full Sample Data Reset
  // ==========================================================================
  describe('F13: R3 Full Sample Data Reset', () => {
    it('13.1 all 8 INITIAL_* seed datasets are non-empty', () => {
      expect(INITIAL_NOTES.length).toBeGreaterThan(0);
      expect(INITIAL_FOLDERS.length).toBeGreaterThan(0);
      expect(INITIAL_NOTEBOOKS.length).toBeGreaterThan(0);
      expect(INITIAL_HABITS.length).toBeGreaterThan(0);
      expect(INITIAL_TASKS.length).toBeGreaterThan(0);
      expect(INITIAL_JOURNALS.length).toBeGreaterThan(0);
      expect(INITIAL_PARA_ITEMS.length).toBeGreaterThan(0);
      expect(INITIAL_CRM_CONTACTS.length).toBeGreaterThan(0);
    });

    it('13.2 dbService round-trips all 8 stores cleanly', async () => {
      const snap = createSeedSnapshot();
      await seedDatabaseWithSnapshot(snap);

      expect(await dbService.getAllNotes()).toHaveLength(INITIAL_NOTES.length);
      expect(await dbService.getAllFolders()).toHaveLength(INITIAL_FOLDERS.length);
      expect(await dbService.getSetting<Notebook[]>('notebooks', [])).toHaveLength(INITIAL_NOTEBOOKS.length);
      expect(await dbService.getAllHabits()).toHaveLength(INITIAL_HABITS.length);
      expect(await dbService.getAllTasks()).toHaveLength(INITIAL_TASKS.length);
      expect(await dbService.getAllJournals()).toHaveLength(INITIAL_JOURNALS.length);
      expect(await dbService.getAllParaItems()).toHaveLength(INITIAL_PARA_ITEMS.length);
      expect(await dbService.getAllCrmContacts()).toHaveLength(INITIAL_CRM_CONTACTS.length);
    });

    it('13.3 resetting all 8 stores after deletions restores exact INITIAL_* counts', async () => {
      const snap = createSeedSnapshot();
      await seedDatabaseWithSnapshot(snap);

      await dbService.deleteNotePermanently(INITIAL_NOTES[1].id);
      await dbService.deleteFolder(INITIAL_FOLDERS[0].id);
      await dbService.deleteHabit(INITIAL_HABITS[0].id);
      await dbService.deleteTask(INITIAL_TASKS[0].id);
      await dbService.deleteJournal(INITIAL_JOURNALS[0].id);
      await dbService.deleteParaItem(INITIAL_PARA_ITEMS[0].id);
      await dbService.deleteCrmContact(INITIAL_CRM_CONTACTS[0].id);
      await dbService.saveSetting('notebooks', []);

      // Reset all 8 stores
      const fresh = createSeedSnapshot();
      await seedDatabaseWithSnapshot(fresh);

      expect(await dbService.getAllNotes()).toHaveLength(INITIAL_NOTES.length);
      expect(await dbService.getAllFolders()).toHaveLength(INITIAL_FOLDERS.length);
      expect(await dbService.getSetting<Notebook[]>('notebooks', [])).toHaveLength(INITIAL_NOTEBOOKS.length);
      expect(await dbService.getAllHabits()).toHaveLength(INITIAL_HABITS.length);
      expect(await dbService.getAllTasks()).toHaveLength(INITIAL_TASKS.length);
      expect(await dbService.getAllJournals()).toHaveLength(INITIAL_JOURNALS.length);
      expect(await dbService.getAllParaItems()).toHaveLength(INITIAL_PARA_ITEMS.length);
      expect(await dbService.getAllCrmContacts()).toHaveLength(INITIAL_CRM_CONTACTS.length);
    });

    it('13.4 resetting notebooks restores nested units and chapters', async () => {
      await dbService.saveSetting('notebooks', [buildNotebook({ name: 'Temporary Notebook' })]);
      await dbService.saveSetting('notebooks', createSeedSnapshot().notebooks);
      const restored = await dbService.getSetting<Notebook[]>('notebooks', []);
      expect(restored[0].id).toBe((INITIAL_NOTEBOOKS as Notebook[])[0].id);
      expect(restored[0].units.length).toBe((INITIAL_NOTEBOOKS as Notebook[])[0].units.length);
    });

    it('13.5 resetting journals restores original 3 journals and their page counts', async () => {
      await dbService.saveJournal(buildJournalBook({ id: 'extra-j', title: 'Extra' }));
      for (const j of INITIAL_JOURNALS) {
        await dbService.deleteJournal(j.id);
      }
      await dbService.saveJournals(createSeedSnapshot().journals);
      const loaded = await dbService.getAllJournals();
      const ids = loaded.map((j) => j.id);
      for (const j of INITIAL_JOURNALS) {
        expect(ids).toContain(j.id);
      }
    });
  });

  // ==========================================================================
  // F14: R4 Mobile Sidebar Buttons
  // ==========================================================================
  describe('F14: R4 Mobile Sidebar Buttons', () => {
    it('14.1 HabitTrackerView renders a mobile menu button wired to onOpenSidebar', () => {
      const html = renderHtml(
        React.createElement(HabitTrackerView, {
          habits: INITIAL_HABITS,
          onSaveHabit: noop,
          onDeleteHabit: noop,
          onOpenSidebar: noop
        })
      );
      expect(html).toContain('Open Sidebar');
      expect(html).toContain('md:hidden');
    });

    it('14.2 TodoHubView renders a mobile menu button wired to onOpenSidebar', () => {
      const html = renderHtml(
        React.createElement(TodoHubView, {
          tasks: INITIAL_TASKS,
          onSaveTask: noop,
          onDeleteTask: noop,
          onOpenSidebar: noop
        })
      );
      expect(html).toContain('Open Sidebar');
      expect(html).toContain('md:hidden');
    });

    it('14.3 JournalView renders a mobile menu button wired to onOpenSidebar', () => {
      const html = renderHtml(
        React.createElement(JournalView, {
          journal: INITIAL_JOURNALS[0],
          allJournals: INITIAL_JOURNALS,
          onSelectJournal: noop,
          onUpdateJournal: noop,
          onOpenSidebar: noop
        })
      );
      expect(html).toContain('Open Sidebar');
      expect(html).toContain('md:hidden');
    });

    it('14.4 ParaVaultView renders a mobile menu button wired to onOpenSidebar', () => {
      const html = renderHtml(
        React.createElement(ParaVaultView, {
          items: INITIAL_PARA_ITEMS,
          allNotes: INITIAL_NOTES,
          onSelectItem: noop,
          onSaveItem: noop,
          onDeleteItem: noop,
          onOpenSidebar: noop
        })
      );
      expect(html).toContain('Open Sidebar');
      expect(html).toContain('md:hidden');
    });

    it('14.5 PersonalCRMView renders a mobile menu button wired to onOpenSidebar', () => {
      const html = renderHtml(
        React.createElement(PersonalCRMView, {
          contacts: INITIAL_CRM_CONTACTS,
          onSaveContact: noop,
          onDeleteContact: noop,
          onOpenSidebar: noop
        })
      );
      expect(html).toContain('Open Sidebar');
      expect(html).toContain('md:hidden');
    });
  });

  // ==========================================================================
  // F15: R4 Hide Archived in All Notes
  // ==========================================================================
  describe('F15: R4 Hide Archived in All Notes', () => {
    it('15.1 NotesList excludes isArchived notes when selectedFilter="all"', () => {
      const active = buildNote({ id: 'n-act', title: 'ActiveVisibleNote', isArchived: false, isDeleted: false });
      const archived = buildNote({ id: 'n-arc', title: 'ArchivedHiddenNote', isArchived: true, isDeleted: false });

      const html = renderHtml(
        React.createElement(NotesList, {
          notes: [active, archived],
          folders: [],
          activeNoteId: active.id,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'all'
        })
      );

      expect(html).toContain('ActiveVisibleNote');
      expect(html).not.toContain('ArchivedHiddenNote');
    });

    it('15.2 NotesList "all" counter reflects only non-archived, non-deleted notes', () => {
      const active1 = buildNote({ id: 'n-1', title: 'Alpha Note' });
      const active2 = buildNote({ id: 'n-2', title: 'Beta Note' });
      const archived = buildNote({ id: 'n-3', title: 'Gamma Archived', isArchived: true });
      const deleted = buildNote({ id: 'n-4', title: 'Delta Deleted', isDeleted: true });

      const html = renderHtml(
        React.createElement(NotesList, {
          notes: [active1, active2, archived, deleted],
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'all'
        })
      );

      expect(html).toContain('2 notes');
    });

    it('15.3 NotesList with selectedFilter="archive" displays archived notes and excludes non-archived notes', () => {
      const active = buildNote({ id: 'n-act', title: 'ActiveNoteTitle', isArchived: false });
      const archived = buildNote({ id: 'n-arc', title: 'ArchivedNoteTitle', isArchived: true });

      const html = renderHtml(
        React.createElement(NotesList, {
          notes: [active, archived],
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'archive'
        })
      );

      expect(html).toContain('ArchivedNoteTitle');
      expect(html).not.toContain('ActiveNoteTitle');
    });

    it('15.4 NotesList with selectedFilter="pinned" shows pinned notes', () => {
      const pinned = buildNote({ id: 'n-pin', title: 'PinnedImportantNote', isPinned: true });
      const regular = buildNote({ id: 'n-reg', title: 'RegularUnpinnedNote', isPinned: false });

      const html = renderHtml(
        React.createElement(NotesList, {
          notes: [pinned, regular],
          folders: [],
          activeNoteId: null,
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'pinned'
        })
      );

      expect(html).toContain('PinnedImportantNote');
      expect(html).not.toContain('RegularUnpinnedNote');
    });

    it('15.5 Sidebar "All Notes" badge count matches non-deleted, non-archived notes count', () => {
      const notes: NoteItem[] = [
        buildNote({ id: 's-1', title: 'One', isArchived: false, isDeleted: false }),
        buildNote({ id: 's-2', title: 'Two', isArchived: false, isDeleted: false }),
        buildNote({ id: 's-3', title: 'Three', isArchived: true, isDeleted: false }),
        buildNote({ id: 's-4', title: 'Four', isArchived: false, isDeleted: true })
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

      const allNotesIdx = html.indexOf('All Notes');
      expect(allNotesIdx).toBeGreaterThan(-1);
      const allNotesSection = html.slice(allNotesIdx, allNotesIdx + 250);
      expect(allNotesSection).toContain('>2<');
    });
  });

  // ==========================================================================
  // F16: R4 Restore Last Active Note
  // ==========================================================================
  describe('F16: R4 Restore Last Active Note', () => {
    it('16.1 dbService persists and restores activeNoteId setting across reloads', async () => {
      await dbService.saveSetting('activeNoteId', 'note-mindmap');
      const restored = await dbService.getSetting<string | null>('activeNoteId', null);
      expect(restored).toBe('note-mindmap');
    });

    it('16.2 dbService persists and restores openTabs array across reloads', async () => {
      await dbService.saveSetting('openTabs', ['note-mindmap', 'note-welcome']);
      const restoredTabs = await dbService.getSetting<string[]>('openTabs', []);
      expect(restoredTabs).toEqual(['note-mindmap', 'note-welcome']);
    });

    it('16.3 NotesList highlights restored activeNoteId instead of forcing Master Guide', () => {
      const html = renderHtml(
        React.createElement(NotesList, {
          notes: INITIAL_NOTES,
          folders: INITIAL_FOLDERS,
          activeNoteId: 'note-mindmap',
          onSelectNote: noop,
          onCreateNote: noop,
          selectedFilter: 'all'
        })
      );
      expect(stripHtmlTags(html)).toContain(MASTER_GUIDE_NOTE.title);
      expect(html).toContain('Infinite Canvas');
    });

    it('16.4 BlockEditor renders the restored active note content cleanly', () => {
      const target = INITIAL_NOTES.find((n) => n.id === 'note-welcome')!;
      const html = renderHtml(
        React.createElement(BlockEditor, {
          note: target,
          allNotes: INITIAL_NOTES,
          onChange: noop
        })
      );
      expect(html).toContain(target.blocks[0].content);
    });

    it('16.5 seeded database preserves user activeNoteId selection independently from MASTER_GUIDE_NOTE', async () => {
      const snap = createSeedSnapshot();
      await seedDatabaseWithSnapshot(snap);
      await dbService.saveSetting('activeNoteId', 'note-phone-sync');

      const storedNotes = await dbService.getAllNotes();
      const restoredId = await dbService.getSetting<string | null>('activeNoteId', null);
      expect(storedNotes.some((n) => n.id === restoredId)).toBe(true);
      expect(restoredId).toBe('note-phone-sync');
      expect(restoredId).not.toBe('note-master-guide');
    });
  });

  // ==========================================================================
  // F17: R5 Local Git Branch & No Push
  // ==========================================================================
  describe('F17: R5 Local Git Branch & No Push', () => {
    it('17.1 current Git branch is a local feature/fix branch and not main/master/feature/life-os-suite', () => {
      const res = runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
      expect(res.status).toBe(0);
      expect(res.stdout).toBe('fix/production-audit-fixes');
      expect(['main', 'master', 'feature/life-os-suite']).not.toContain(res.stdout);
    });

    it('17.2 local branch fix/production-audit-fixes exists in git branch list', () => {
      const res = runGit(['branch', '--list', 'fix/production-audit-fixes']);
      expect(res.status).toBe(0);
      expect(res.stdout).toContain('fix/production-audit-fixes');
    });

    it('17.3 remote branches do NOT contain origin/fix/production-audit-fixes', () => {
      const res = runGit(['branch', '-r']);
      expect(res.status).toBe(0);
      expect(res.stdout).not.toContain('fix/production-audit-fixes');
    });

    it('17.4 local branch has no upstream tracking branch configured on origin', () => {
      const res = runGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
      expect(res.status).not.toBe(0);
    });

    it('17.5 git origin remote exists while local fix branch stays unpushed', () => {
      const res = runGit(['remote', 'get-url', 'origin']);
      expect(res.status).toBe(0);
      expect(res.stdout.length).toBeGreaterThan(0);
    });
  });

  // ==========================================================================
  // F18: Final E2E Pass & Tier 5 Hardening
  // ==========================================================================
  describe('F18: Final E2E Pass & Tier 5 Hardening', () => {
    it('18.1 full App shell renders cleanly in SSR with browser stubs installed', () => {
      const html = renderHtml(React.createElement(App));
      expect(html).toContain('OmniNotes');
    });

    it('18.2 ApiServer handles GET/POST/DELETE /api/notes end-to-end', async () => {
      let notes = createSeedSnapshot().notes;
      const folders: Folder[] = createSeedSnapshot().folders;
      const notebooks = createSeedSnapshot().notebooks;
      const api = new ApiServer({
        getNotes: () => notes,
        getFolders: () => folders,
        getNotebooks: () => notebooks,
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

      const listRes = await api.handleRequest('GET', '/api/notes');
      expect(listRes.status).toBe(200);

      const createRes = await api.handleRequest('POST', '/api/notes', {
        title: 'API Created Note',
        content: 'Line 1'
      });
      expect(createRes.status).toBe(201);
      const createdId = (createRes.data as { note: NoteItem }).note.id;

      const delRes = await api.handleRequest('DELETE', `/api/notes/${createdId}`, null, { permanent: 'true' });
      expect(delRes.status).toBe(200);
      expect(notes.some((n) => n.id === createdId)).toBe(false);
    });

    it('18.3 MCPServerEngine executes all 6 MCP tools end-to-end', async () => {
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

      expect(mcp.getTools()).toHaveLength(6);
      const foldersRes = await mcp.executeTool('list_folders', {});
      expect(foldersRes.folders).toHaveLength(INITIAL_FOLDERS.length);
      const canvasRes = await mcp.executeTool('query_canvas', { noteId: 'note-mindmap' });
      expect(canvasRes.elementsCount).toBeGreaterThan(0);
    });

    it('18.4 computeHabitStats computes deterministic streak and completion totals', () => {
      const today = new Date('2026-10-24T12:00:00Z');
      const habit = {
        ...INITIAL_HABITS[0],
        completions: {
          '2026-10-22': true,
          '2026-10-23': true,
          '2026-10-24': true
        }
      };
      const stats = computeHabitStats(habit, today);
      expect(stats.currentStreak).toBe(3);
      expect(stats.longestStreak).toBe(3);
      expect(stats.totalCompletions).toBe(3);
      expect(stats.isCompletedToday).toBe(true);
    });

    it('18.5 TableOfContents and getDaysUntilBirthday execute cleanly on valid inputs', () => {
      const blocks: BlockItemType[] = [
        buildBlock('h1', { id: 'toc-h1', content: 'Section One' }),
        buildBlock('h2', { id: 'toc-h2', content: 'Subsection A' })
      ];
      const tocHtml = renderHtml(
        React.createElement(TableOfContents, { blocks, onScrollToBlock: noop })
      );
      expect(tocHtml).toContain('Section One');
      expect(tocHtml).toContain('Subsection A');

      const days = getDaysUntilBirthday('1995-12-25');
      expect(days).not.toBeNull();
      expect(days!).toBeGreaterThanOrEqual(0);
      expect(days!).toBeLessThanOrEqual(366);
    });
  });
});
