import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { describe, it, expect } from 'vitest';
import { BlockItem as BlockItemType, BlockType, NoteItem } from '../../types/note';
import { MASTER_GUIDE_NOTE } from '../masterGuideData';
import { SlashMenu, SLASH_COMMANDS, filterSlashCommands } from '../../components/editor/SlashMenu';
import { BlockItem, parseSlashTrigger } from '../../components/editor/BlockItem';
import { BlockEditor, isSlashMenuVisible, stripSlashToken } from '../../components/editor/BlockEditor';
import {
  normalizeKanbanData,
  addKanbanCard,
  moveKanbanCard,
  deleteKanbanCard,
  normalizeGTDData,
  toggleGTDStep,
  addGTDItem,
  toggleGTDItem,
  updateGTDItemText,
  deleteGTDItem,
  normalizeOKRData,
  updateOKRObjective,
  updateOKRKeyResult,
  addOKRKeyResult,
  deleteOKRKeyResult,
  normalizeBudgetData,
  computeBudgetSummary,
  updateBudgetMeta,
  addBudgetEntry,
  updateBudgetEntry,
  deleteBudgetEntry,
  normalizeMoodData,
  updateMoodData,
  normalizeSixHatsData,
  updateSixHatsTopic,
  updateSixHatsNote,
  normalizeKakeiboData,
  updateKakeiboField,
  updateKakeiboReflection,
  addKakeiboEntry,
  deleteKakeiboEntry,
  normalizeWeeklyReviewData,
  updateWeeklyReviewMeta,
  addWeeklyReviewItem,
  toggleWeeklyPriority,
  deleteWeeklyReviewItem,
  normalizeCapsuleWardrobeData,
  updateWardrobeSeason,
  addWardrobeItem,
  toggleWardrobeItem,
  deleteWardrobeItem,
  normalizeMediaTrackerData,
  addMediaItem,
  updateMediaItem,
  deleteMediaItem,
  normalizeCalendarData,
  updateCalendarMeta,
  addCalendarSlot,
  toggleCalendarSlot,
  deleteCalendarSlot,
  getDefaultInteractiveData
} from '../../components/slash-blocks/InteractiveFrameworkBlocks';

const noop = () => {};

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

describe('M1 — Journal Paper Ruling, SlashMenu, BlockItem & Interactive Frameworks', () => {
  describe('R1: Journal Paper Ruling CSS Compilation', () => {
    it('compiles .bg-lined-paper, .bg-grid-paper and .dark variants with distinct backgrounds', async () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const configPath = path.resolve(process.cwd(), 'tailwind.config.js');
      const rawCss = fs.readFileSync(cssPath, 'utf8');

      const result = await postcss([tailwindcss(configPath)]).process(rawCss, {
        from: cssPath
      });
      const compiled = result.css;

      expect(compiled).toContain('.bg-lined-paper');
      expect(compiled).toContain('.dark .bg-lined-paper');
      expect(compiled).toContain('.bg-grid-paper');
      expect(compiled).toContain('.dark .bg-grid-paper');

      const linedMatch = compiled.match(/\.bg-lined-paper\s*\{([^}]*)\}/);
      const darkLinedMatch = compiled.match(/\.dark\s+\.bg-lined-paper\s*\{([^}]*)\}/);
      const gridMatch = compiled.match(/\.bg-grid-paper\s*\{([^}]*)\}/);
      const darkGridMatch = compiled.match(/\.dark\s+\.bg-grid-paper\s*\{([^}]*)\}/);

      expect(linedMatch?.[1]).toContain('background-color: #ffffff');
      expect(linedMatch?.[1]).toContain('linear-gradient');
      expect(linedMatch?.[1]).toContain('background-attachment: local');

      expect(darkLinedMatch?.[1]).toContain('background-color: #1E1E1E');
      expect(darkLinedMatch?.[1]).toContain('linear-gradient');

      expect(gridMatch?.[1]).toContain('background-color: #ffffff');
      expect(gridMatch?.[1]).toContain('linear-gradient');
      expect(gridMatch?.[1]).toContain('background-attachment: local');

      expect(darkGridMatch?.[1]).toContain('background-color: #1E1E1E');
      expect(darkGridMatch?.[1]).toContain('linear-gradient');

      // Ensure lined and grid produce distinct background-image definitions
      expect(linedMatch?.[1]).not.toEqual(gridMatch?.[1]);
    });
  });

  describe('R2: SlashMenu Commands, Filtering & SSR Rendering', () => {
    it('exposes all 6 missing block types in SLASH_COMMANDS and resolves /kakeibo without collision', () => {
      const types = SLASH_COMMANDS.map((c) => c.type);
      const required: BlockType[] = [
        'toc',
        'kakeibo',
        'capsule-wardrobe',
        'weekly-review',
        'media-tracker',
        'calendar'
      ];
      for (const t of required) {
        expect(types).toContain(t);
      }

      expect(filterSlashCommands('kakeibo')[0].type).toBe('kakeibo');
      expect(filterSlashCommands('toc')[0].type).toBe('toc');
      expect(filterSlashCommands('capsule')[0].type).toBe('capsule-wardrobe');
      expect(filterSlashCommands('weekly review')[0].type).toBe('weekly-review');
      expect(filterSlashCommands('media')[0].type).toBe('media-tracker');
      expect(filterSlashCommands('calendar')[0].type).toBe('calendar');
      expect(filterSlashCommands('nonexistent-zzz-query')).toEqual([]);
      expect(filterSlashCommands('NONEXISTENT')).toHaveLength(0);
    });

    it('renders SlashMenu via react-dom/server with all new commands and handles empty results', () => {
      const fullMarkup = renderToStaticMarkup(
        React.createElement(SlashMenu, {
          query: '',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(fullMarkup).toContain('Table of Contents');
      expect(fullMarkup).toContain('Kakeibo Money Journal');
      expect(fullMarkup).toContain('Capsule Wardrobe');
      expect(fullMarkup).toContain('Weekly Review');
      expect(fullMarkup).toContain('Reading &amp; Media Tracker');
      expect(fullMarkup).toContain('Calendar Date Block');

      const kakeiboMarkup = renderToStaticMarkup(
        React.createElement(SlashMenu, {
          query: 'kakeibo',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(kakeiboMarkup).toContain('Kakeibo Money Journal');
      expect(kakeiboMarkup).not.toContain('Zero-Based Budget');

      const emptyMarkup = renderToStaticMarkup(
        React.createElement(SlashMenu, {
          query: 'no-such-command-xyz',
          position: { top: 100, left: 100 },
          onSelect: noop,
          onClose: noop
        })
      );
      expect(emptyMarkup).toBe('');
    });

    it('treats zero-match slash queries as closed for BlockEditor keyboard handling and renders BlockEditor cleanly', () => {
      expect(isSlashMenuVisible(false, '')).toBe(false);
      expect(isSlashMenuVisible(false, 'kakeibo')).toBe(false);
      expect(isSlashMenuVisible(true, '')).toBe(true);
      expect(isSlashMenuVisible(true, 'kakeibo')).toBe(true);
      expect(isSlashMenuVisible(true, 'no-such-command-xyz')).toBe(false);

      const sampleNote: NoteItem = {
        id: 'note-slash-check',
        title: 'Slash Check',
        folderId: 'folder-personal',
        isPinned: false,
        isArchived: false,
        isDeleted: false,
        tags: [],
        color: '#FFFFFF',
        pageColor: '#FFFFFF',
        fontFamily: 'sans',
        fontSize: 16,
        viewMode: 'document',
        createdAt: 1,
        updatedAt: 1,
        blocks: [
          { id: 'h1-1', type: 'h1', content: 'Intro' },
          { id: 'p-1', type: 'paragraph', content: '/no-such-command-xyz' }
        ],
        canvasElements: []
      };
      const editorMarkup = renderToStaticMarkup(
        React.createElement(BlockEditor, { note: sampleNote, onChange: noop })
      );
      expect(editorMarkup).toContain('Intro');
      expect(editorMarkup).toContain('/no-such-command-xyz');
    });
  });

  describe('R2: Slash Trigger Parsing & Token Stripping', () => {
    it('parses slash queries across start, mid-line, multiline, and ignores invalid triggers', () => {
      expect(parseSlashTrigger('/')).toBe('');
      expect(parseSlashTrigger('/kan')).toBe('kan');
      expect(parseSlashTrigger('/weekly review')).toBe('weekly review');
      expect(parseSlashTrigger('todo /kan')).toBe('kan');
      expect(parseSlashTrigger('line1\n/toc')).toBe('toc');
      expect(parseSlashTrigger('/kanban', 4)).toBe('kan');

      // Deleting slash or invalid contexts must return null
      expect(parseSlashTrigger('')).toBeNull();
      expect(parseSlashTrigger('plain text')).toBeNull();
      expect(parseSlashTrigger('https://example.com')).toBeNull();
      expect(parseSlashTrigger('// comment')).toBeNull();
      expect(parseSlashTrigger('/ space')).toBeNull();
      expect(parseSlashTrigger('todo /kan ')).toBeNull();
    });

    it('strips slash query tokens cleanly in stripSlashToken', () => {
      expect(stripSlashToken('/', '')).toBe('');
      expect(stripSlashToken('/kan', 'kan')).toBe('');
      expect(stripSlashToken('/weekly review', 'weekly review')).toBe('');
      expect(stripSlashToken('todo /kan', 'kan')).toBe('todo');
      expect(stripSlashToken('todo /kan next', 'kan')).toBe('todo next');
      expect(stripSlashToken('line1\n/toc', 'toc')).toBe('line1\n');
      expect(stripSlashToken('See https://example.com /kan', 'kan')).toBe(
        'See https://example.com'
      );
    });
  });

  describe('R2: BlockItem Rendering for All 6 Missing + 6 Existing Framework Blocks', () => {
    const baseProps = {
      index: 0,
      totalBlocks: 1,
      onUpdate: noop,
      onDelete: noop,
      onInsertAfter: noop,
      onTriggerSlash: noop
    };

    it('renders non-blank markup for all 6 newly wired block types', () => {
      const tocStandalone = renderToStaticMarkup(
        React.createElement(BlockItem, {
          ...baseProps,
          block: { id: 'b-toc', type: 'toc', content: '' }
        })
      );
      expect(tocStandalone).toContain('Table of Contents');

      const tocWithHeadings = renderToStaticMarkup(
        React.createElement(BlockItem, {
          ...baseProps,
          block: { id: 'b-toc', type: 'toc', content: '' },
          allBlocks: [
            { id: 'h1', type: 'h1', content: 'Architecture Overview' },
            { id: 'h2', type: 'h2', content: 'Data Flow' }
          ]
        })
      );
      expect(tocWithHeadings).toContain('Architecture Overview');
      expect(tocWithHeadings).toContain('Data Flow');

      const expectations: Array<{ type: BlockType; expectedText: string }> = [
        { type: 'kakeibo', expectedText: 'Kakeibo Mindful Money Journal' },
        { type: 'weekly-review', expectedText: 'Weekly Review &amp; Retrospective' },
        { type: 'capsule-wardrobe', expectedText: 'Capsule Wardrobe Planner' },
        { type: 'media-tracker', expectedText: 'Reading &amp; Media Tracker' },
        { type: 'calendar', expectedText: 'Calendar Date &amp; Time-Block Schedule' }
      ];

      for (const { type, expectedText } of expectations) {
        const html = renderToStaticMarkup(
          React.createElement(BlockItem, {
            ...baseProps,
            block: { id: `b-${type}`, type, content: '' }
          })
        );
        expect(html).toContain(expectedText);
      }
    });

    it('renders all 6 MASTER_GUIDE_NOTE framework blocks cleanly via BlockItem', () => {
      const targetIds = [
        'mg-kanban-block',
        'mg-gtd-block',
        'mg-okr-block',
        'mg-budget-block',
        'mg-mood-block',
        'mg-sixhats-block'
      ];

      for (const id of targetIds) {
        const block = MASTER_GUIDE_NOTE.blocks.find((b) => b.id === id) as BlockItemType;
        expect(block).toBeDefined();
        const html = renderToStaticMarkup(
          React.createElement(BlockItem, { ...baseProps, block })
        );
        expect(html.length).toBeGreaterThan(100);
      }

      const kanbanBlock = MASTER_GUIDE_NOTE.blocks.find(
        (b) => b.id === 'mg-kanban-block'
      ) as BlockItemType;
      const kanbanHtml = renderToStaticMarkup(
        React.createElement(BlockItem, { ...baseProps, block: kanbanBlock })
      );
      expect(kanbanHtml).toContain('Plan Q4 roadmap');
      expect(kanbanHtml).toContain('title="Move forward"');
      expect(kanbanHtml).toContain('title="Move back"');
      expect(kanbanHtml).toContain('title="Delete card"');

      const okrBlock = MASTER_GUIDE_NOTE.blocks.find(
        (b) => b.id === 'mg-okr-block'
      ) as BlockItemType;
      const okrHtml = renderToStaticMarkup(
        React.createElement(BlockItem, { ...baseProps, block: okrBlock })
      );
      expect(okrHtml).toContain('Achieve Peak Personal Productivity &amp; Mental Clarity');
      expect(okrHtml).toContain('Complete daily deep work sprints 5 days/week');
    });
  });

  describe('R2: Interactive Framework Immutability & Persistence Helpers', () => {
    it('KanbanBlock helpers never mutate frozen input columns or cards', () => {
      const frozenInput = deepFreeze({
        columns: [
          { id: 'todo', title: 'To Do', cards: [{ id: 'c1', title: 'First' }] },
          { id: 'doing', title: 'In Progress', cards: [{ id: 'c2', title: 'Second' }] },
          { id: 'done', title: 'Done', cards: [] }
        ]
      });

      const added = addKanbanCard(frozenInput, 0, 'New Card');
      expect(added).not.toBe(frozenInput);
      expect(added.columns).not.toBe(frozenInput.columns);
      expect(added.columns[0].cards).toHaveLength(2);
      expect(frozenInput.columns[0].cards).toHaveLength(1);

      const movedForward = moveKanbanCard(added, 0, 1, 1);
      expect(movedForward.columns[0].cards).toHaveLength(1);
      expect(movedForward.columns[1].cards.map((c) => c.title)).toEqual(['Second', 'New Card']);

      const movedBack = moveKanbanCard(movedForward, 1, 0, 1);
      expect(movedBack.columns[0].cards.map((c) => c.title)).toEqual(['First', 'New Card']);
      expect(movedBack.columns[1].cards).toHaveLength(1);

      const deleted = deleteKanbanCard(movedBack, 0, 0);
      expect(deleted.columns[0].cards.map((c) => c.title)).toEqual(['New Card']);
    });

    it('OKRBlock preserves { objective, keyResults: { id, text, progress }[] } schema', () => {
      const mgOkr = MASTER_GUIDE_NOTE.blocks.find((b) => b.id === 'mg-okr-block');
      const normalized = normalizeOKRData(mgOkr?.interactiveData);
      expect(normalized.objective).toBe('Achieve Peak Personal Productivity & Mental Clarity');
      expect(normalized.keyResults).toHaveLength(3);

      const updatedObj = updateOKRObjective(normalized, 'New Objective');
      expect(updatedObj.objective).toBe('New Objective');

      const updatedKr = updateOKRKeyResult(updatedObj, 'kr2', { progress: 140 });
      expect(updatedKr.keyResults.find((k) => k.id === 'kr2')?.progress).toBe(100);

      const addedKr = addOKRKeyResult(updatedKr, 'Ship M1');
      expect(addedKr.keyResults).toHaveLength(4);
      expect(Object.keys(addedKr)).toEqual(['objective', 'keyResults']);
      expect(Object.keys(addedKr.keyResults[3]).sort()).toEqual(['id', 'progress', 'text']);

      const removedKr = deleteOKRKeyResult(addedKr, 'kr1');
      expect(removedKr.keyResults).toHaveLength(3);
    });

    it('MoodTracker, GTD, Budget, and SixHats helpers support full CRUD/toggle persistence', () => {
      // MoodTracker
      const mood0 = normalizeMoodData(undefined);
      const mood1 = updateMoodData(mood0, {
        selectedMood: '🧘 Calm & Focused',
        energy: 9,
        sleepHours: 8,
        notes: 'Rested'
      });
      expect(mood1).toEqual({
        selectedMood: '🧘 Calm & Focused',
        energy: 9,
        sleepHours: 8,
        notes: 'Rested'
      });

      // GTD
      const gtd0 = normalizeGTDData(undefined);
      const gtd1 = toggleGTDStep(gtd0, 0);
      expect(gtd1.steps[0].done).toBe(true);
      const gtd2 = addGTDItem(gtd1, 0, 'Inbox zero');
      expect(gtd2.steps[0].items).toHaveLength(1);
      const itemId = gtd2.steps[0].items[0].id;
      const gtd3 = toggleGTDItem(gtd2, 0, itemId);
      expect(gtd3.steps[0].items[0].done).toBe(true);
      const gtd4 = updateGTDItemText(gtd3, 0, itemId, 'Inbox zero daily');
      expect(gtd4.steps[0].items[0].text).toBe('Inbox zero daily');
      const gtd5 = deleteGTDItem(gtd4, 0, itemId);
      expect(gtd5.steps[0].items).toHaveLength(0);

      // Budget
      const bud0 = normalizeBudgetData(undefined);
      expect(computeBudgetSummary(bud0).needsPct).toBe(50);
      const bud1 = updateBudgetMeta(bud0, { monthlyIncome: 6000, reflection: 'Focused' });
      const bud2 = addBudgetEntry(bud1, { label: 'Books', category: 'wants', amount: 100 });
      expect(bud2.entries).toHaveLength(4);
      const addedId = bud2.entries[3].id;
      const bud3 = updateBudgetEntry(bud2, addedId, { amount: 200 });
      expect(bud3.entries[3].amount).toBe(200);
      const bud4 = deleteBudgetEntry(bud3, addedId);
      expect(bud4.entries).toHaveLength(3);

      // Six Hats
      const hats0 = normalizeSixHatsData(undefined);
      const hats1 = updateSixHatsTopic(hats0, 'Architecture Migration');
      const hats2 = updateSixHatsNote(hats1, 'Black', 'Check backwards compatibility');
      expect(hats2.topic).toBe('Architecture Migration');
      expect(hats2.notes.Black).toBe('Check backwards compatibility');
    });

    it('Kakeibo, WeeklyReview, CapsuleWardrobe, MediaTracker, CalendarDate & default factory work cleanly', () => {
      // Kakeibo
      const kak0 = normalizeKakeiboData(undefined);
      const kak1 = updateKakeiboField(kak0, { income: 5000, savingsGoal: 1000 });
      const kak2 = updateKakeiboReflection(kak1, 'improve', 'Cook at home');
      const kak3 = addKakeiboEntry(kak2, { label: 'Museum', pillar: 'culture', amount: 40 });
      expect(kak3.reflections.improve).toBe('Cook at home');
      expect(kak3.entries).toHaveLength(1);
      expect(deleteKakeiboEntry(kak3, kak3.entries[0].id).entries).toHaveLength(0);

      // Weekly Review
      const wr0 = normalizeWeeklyReviewData(undefined);
      const wr1 = updateWeeklyReviewMeta(wr0, { weekLabel: 'W48', rating: 5 });
      const wr2 = addWeeklyReviewItem(wr1, 'wins', 'Shipped M1');
      const wr3 = addWeeklyReviewItem(wr2, 'priorities', 'Verify M2');
      const prioId = wr3.priorities[0].id;
      const wr4 = toggleWeeklyPriority(wr3, prioId);
      expect(wr4.rating).toBe(5);
      expect(wr4.priorities[0].done).toBe(true);
      expect(deleteWeeklyReviewItem(wr4, 'priorities', prioId).priorities).toHaveLength(0);

      // Capsule Wardrobe
      const cw0 = normalizeCapsuleWardrobeData(undefined);
      const cw1 = updateWardrobeSeason(cw0, 'Winter');
      const cw2 = addWardrobeItem(cw1, { name: 'Wool Coat', category: 'Outerwear', color: 'Camel' });
      const gId = cw2.items[0].id;
      const cw3 = toggleWardrobeItem(cw2, gId);
      expect(cw3.season).toBe('Winter');
      expect(cw3.items[0].active).toBe(false);
      expect(deleteWardrobeItem(cw3, gId).items).toHaveLength(0);

      // Media Tracker
      const mt0 = normalizeMediaTrackerData(undefined);
      const mt1 = addMediaItem(mt0, { title: 'Designing Data-Intensive Applications', mediaType: 'Book' });
      const mId = mt1.items[0].id;
      const mt2 = updateMediaItem(mt1, mId, { status: 'Completed', rating: 5, takeaway: 'Logs everywhere' });
      expect(mt2.items[0].status).toBe('Completed');
      expect(mt2.items[0].rating).toBe(5);
      expect(deleteMediaItem(mt2, mId).items).toHaveLength(0);

      // Calendar Date
      const cal0 = normalizeCalendarData(undefined);
      const cal1 = updateCalendarMeta(cal0, { date: '2026-11-28', focus: 'Deep Work' });
      const cal2 = addCalendarSlot(cal1, { time: '10:00', title: 'Write tests' });
      const sId = cal2.slots[0].id;
      const cal3 = toggleCalendarSlot(cal2, sId);
      expect(cal3.focus).toBe('Deep Work');
      expect(cal3.slots[0].done).toBe(true);
      expect(deleteCalendarSlot(cal3, sId).slots).toHaveLength(0);

      // Default factory coverage
      const interactiveTypes: BlockType[] = [
        'gtd',
        'okr',
        'budget',
        'mood-tracker',
        'six-hats',
        'kakeibo',
        'weekly-review',
        'capsule-wardrobe',
        'media-tracker',
        'calendar'
      ];
      for (const t of interactiveTypes) {
        expect(getDefaultInteractiveData(t)).toBeDefined();
      }
      expect(getDefaultInteractiveData('paragraph')).toBeUndefined();
    });

    it('guards CapsuleWardrobe empty season round-trip and non-finite / invalid-category inputs', () => {
      // CapsuleWardrobe season cleared to "" persists instead of snapping back
      expect(normalizeCapsuleWardrobeData(undefined).season).toBe('All-Season Core');
      const clearedWardrobe = normalizeCapsuleWardrobeData(updateWardrobeSeason(undefined, ''));
      expect(clearedWardrobe.season).toBe('');

      // MediaTracker updateMediaItem ignores NaN / Infinity ratings and preserves valid finite rating
      const mt0 = addMediaItem(normalizeMediaTrackerData(undefined), { title: 'Clean Code' });
      const mediaId = mt0.items[0].id;
      const mtRated = updateMediaItem(mt0, mediaId, { rating: 4 });
      expect(mtRated.items[0].rating).toBe(4);
      const mtNaN = updateMediaItem(mtRated, mediaId, { rating: Number.NaN });
      expect(Number.isFinite(mtNaN.items[0].rating)).toBe(true);
      expect(mtNaN.items[0].rating).toBe(4);
      const mtInf = updateMediaItem(mtRated, mediaId, { rating: Number.POSITIVE_INFINITY });
      expect(Number.isFinite(mtInf.items[0].rating)).toBe(true);
      expect(mtInf.items[0].rating).toBe(4);

      // Budget helpers guard Infinity/NaN and invalid categories so computeBudgetSummary stays finite
      const bud0 = normalizeBudgetData(undefined);
      const budInfMeta = updateBudgetMeta(bud0, { monthlyIncome: Number.POSITIVE_INFINITY });
      expect(Number.isFinite(budInfMeta.monthlyIncome)).toBe(true);
      expect(budInfMeta.monthlyIncome).toBe(bud0.monthlyIncome);

      const budInfAdd = addBudgetEntry(bud0, {
        label: 'Test',
        category: 'invalid-cat' as unknown as 'needs',
        amount: Number.POSITIVE_INFINITY
      });
      const addedBudgetEntry = budInfAdd.entries[budInfAdd.entries.length - 1];
      expect(addedBudgetEntry.category).toBe('needs');
      expect(Number.isFinite(addedBudgetEntry.amount)).toBe(true);
      expect(addedBudgetEntry.amount).toBe(0);

      const budUpdated = updateBudgetEntry(budInfAdd, addedBudgetEntry.id, {
        category: 'bogus' as unknown as 'wants',
        amount: Number.POSITIVE_INFINITY
      });
      const updatedEntry = budUpdated.entries.find((e) => e.id === addedBudgetEntry.id)!;
      expect(updatedEntry.category).toBe('needs');
      expect(Number.isFinite(updatedEntry.amount)).toBe(true);
      expect(updatedEntry.amount).toBe(0);

      const summary = computeBudgetSummary(budUpdated);
      expect(Number.isFinite(summary.totals.needs)).toBe(true);
      expect(Number.isFinite(summary.allocated)).toBe(true);
      expect(Number.isFinite(summary.remaining)).toBe(true);

      // Kakeibo helpers guard Infinity/NaN and invalid pillars
      const kak0 = normalizeKakeiboData(undefined);
      const kakInf = updateKakeiboField(kak0, {
        income: Number.POSITIVE_INFINITY,
        savingsGoal: Number.NaN
      });
      expect(Number.isFinite(kakInf.income)).toBe(true);
      expect(kakInf.income).toBe(kak0.income);
      expect(Number.isFinite(kakInf.savingsGoal)).toBe(true);
      expect(kakInf.savingsGoal).toBe(kak0.savingsGoal);

      const kakEntryInf = addKakeiboEntry(kakInf, {
        label: 'Transit',
        pillar: 'unknown' as unknown as 'needs',
        amount: Number.POSITIVE_INFINITY
      });
      expect(kakEntryInf.entries).toHaveLength(1);
      expect(kakEntryInf.entries[0].pillar).toBe('needs');
      expect(Number.isFinite(kakEntryInf.entries[0].amount)).toBe(true);
      expect(kakEntryInf.entries[0].amount).toBe(0);
    });
  });
});
