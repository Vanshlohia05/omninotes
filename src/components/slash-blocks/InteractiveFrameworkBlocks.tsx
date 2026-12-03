import React, { useState } from 'react';
import {
  Plus,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Check,
  Star,
  X
} from 'lucide-react';
import { BlockItem, BlockType, KanbanColumn } from '../../types/note';

interface SlashBlockProps {
  block: BlockItem;
  onUpdate: (updated: BlockItem) => void;
}

const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

// ============================================================================
// 1. KANBAN BOARD SLASH BLOCK (IMMUTABLE)
// ============================================================================
export interface KanbanData {
  columns: KanbanColumn[];
}

const DEFAULT_KANBAN_COLUMNS: KanbanColumn[] = [
  { id: 'todo', title: 'To Do', cards: [{ id: 'c1', title: 'Scope requirements' }] },
  { id: 'doing', title: 'In Progress', cards: [{ id: 'c2', title: 'Design architecture' }] },
  { id: 'done', title: 'Done', cards: [{ id: 'c3', title: 'Project setup' }] }
];

export function normalizeKanbanData(data?: { columns?: KanbanColumn[] } | null): KanbanData {
  const sourceCols = Array.isArray(data?.columns) && data.columns.length > 0
    ? data.columns
    : DEFAULT_KANBAN_COLUMNS;
  return {
    columns: sourceCols.map((col, idx) => ({
      id: col?.id || `col-${idx}`,
      title: typeof col?.title === 'string' ? col.title : `Column ${idx + 1}`,
      cards: Array.isArray(col?.cards)
        ? col.cards.map((card, cIdx) => ({
            id: card?.id || `card-${idx}-${cIdx}`,
            title: typeof card?.title === 'string' ? card.title : '',
            ...(card?.tag ? { tag: card.tag } : {})
          }))
        : []
    }))
  };
}

export function addKanbanCard(
  data: { columns?: KanbanColumn[] } | undefined | null,
  colIndex: number,
  title: string,
  tag?: string
): KanbanData {
  const normalized = normalizeKanbanData(data);
  const trimmed = title.trim();
  if (!trimmed || colIndex < 0 || colIndex >= normalized.columns.length) {
    return normalized;
  }
  const newCard: { id: string; title: string; tag?: string } = {
    id: makeId('card'),
    title: trimmed,
    ...(tag?.trim() ? { tag: tag.trim() } : {})
  };
  return {
    columns: normalized.columns.map((col, idx) =>
      idx === colIndex ? { ...col, cards: [...col.cards, newCard] } : col
    )
  };
}

export function moveKanbanCard(
  data: { columns?: KanbanColumn[] } | undefined | null,
  fromCol: number,
  toCol: number,
  cardIndex: number
): KanbanData {
  const normalized = normalizeKanbanData(data);
  if (
    fromCol === toCol ||
    fromCol < 0 ||
    fromCol >= normalized.columns.length ||
    toCol < 0 ||
    toCol >= normalized.columns.length
  ) {
    return normalized;
  }
  const sourceCards = normalized.columns[fromCol].cards;
  if (cardIndex < 0 || cardIndex >= sourceCards.length) {
    return normalized;
  }
  const cardToMove = sourceCards[cardIndex];
  return {
    columns: normalized.columns.map((col, idx) => {
      if (idx === fromCol) {
        return {
          ...col,
          cards: col.cards.filter((_, cIdx) => cIdx !== cardIndex)
        };
      }
      if (idx === toCol) {
        return {
          ...col,
          cards: [...col.cards, cardToMove]
        };
      }
      return col;
    })
  };
}

export function deleteKanbanCard(
  data: { columns?: KanbanColumn[] } | undefined | null,
  colIndex: number,
  cardIndex: number
): KanbanData {
  const normalized = normalizeKanbanData(data);
  if (colIndex < 0 || colIndex >= normalized.columns.length) {
    return normalized;
  }
  const targetCards = normalized.columns[colIndex].cards;
  if (cardIndex < 0 || cardIndex >= targetCards.length) {
    return normalized;
  }
  return {
    columns: normalized.columns.map((col, idx) =>
      idx === colIndex
        ? { ...col, cards: col.cards.filter((_, cIdx) => cIdx !== cardIndex) }
        : col
    )
  };
}

export const KanbanBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const kanban = normalizeKanbanData(block.kanbanData);
  const [addingColIdx, setAddingColIdx] = useState<number | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const commitAddCard = (colIndex: number) => {
    if (!draftTitle.trim()) return;
    const next = addKanbanCard(kanban, colIndex, draftTitle);
    onUpdate({ ...block, kanbanData: next });
    setDraftTitle('');
    setAddingColIdx(null);
  };

  const handleMoveCard = (fromCol: number, toCol: number, cardIndex: number) => {
    const next = moveKanbanCard(kanban, fromCol, toCol, cardIndex);
    onUpdate({ ...block, kanbanData: next });
  };

  const handleDeleteCard = (colIndex: number, cardIndex: number) => {
    const next = deleteKanbanCard(kanban, colIndex, cardIndex);
    onUpdate({ ...block, kanbanData: next });
  };

  return (
    <div className="my-3 p-4 rounded-2xl border border-black/10 dark:border-white/10 bg-slate-50 dark:bg-neutral-900/60 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
          <span>📋</span>
          <span>Interactive Kanban Board</span>
        </h4>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {kanban.columns.map((col, colIdx) => (
          <div
            key={col.id}
            className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 space-y-2"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>
                {col.title}{' '}
                <span className="text-[10px] font-normal text-slate-400">({col.cards.length})</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setAddingColIdx(addingColIdx === colIdx ? null : colIdx);
                  setDraftTitle('');
                }}
                className="p-1 rounded hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-600 transition"
                title="Add card"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {addingColIdx === colIdx && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitAddCard(colIdx);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setAddingColIdx(null);
                      setDraftTitle('');
                    }
                  }}
                  placeholder="Card title..."
                  autoFocus
                  className="flex-1 min-w-0 text-xs px-2 py-1 rounded-lg bg-slate-50 dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={() => commitAddCard(colIdx)}
                  className="px-2 py-1 text-[11px] font-medium rounded-lg bg-amber-500 text-white hover:bg-amber-600 transition"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingColIdx(null);
                    setDraftTitle('');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  title="Cancel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="space-y-1.5 min-h-[60px]">
              {col.cards.map((card, cardIdx) => (
                <div
                  key={card.id}
                  className="p-2 rounded-lg bg-black/[0.02] dark:bg-white/[0.02] border border-black/5 dark:border-white/5 text-xs flex items-center justify-between gap-1.5 group"
                >
                  <span className="truncate text-slate-700 dark:text-slate-200">{card.title}</span>
                  <div className="flex items-center gap-0.5 shrink-0 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition">
                    {colIdx > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMoveCard(colIdx, colIdx - 1, cardIdx)}
                        className="p-0.5 rounded text-slate-400 hover:text-amber-500 transition"
                        title="Move back"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {colIdx < kanban.columns.length - 1 && (
                      <button
                        type="button"
                        onClick={() => handleMoveCard(colIdx, colIdx + 1, cardIdx)}
                        className="p-0.5 rounded text-slate-400 hover:text-amber-500 transition"
                        title="Move forward"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteCard(colIdx, cardIdx)}
                      className="p-0.5 rounded text-slate-400 hover:text-red-500 transition"
                      title="Delete card"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// 2. GTD 5-STEP WORKFLOW BLOCK
// ============================================================================
export interface GTDActionItem {
  id: string;
  text: string;
  done: boolean;
}

export interface GTDStep {
  id: string;
  name: string;
  desc: string;
  done: boolean;
  items: GTDActionItem[];
}

export interface GTDData {
  steps: GTDStep[];
}

const DEFAULT_GTD_STEPS: GTDStep[] = [
  { id: 'capture', name: '1. Capture', desc: 'Collect what has your attention into an inbox.', done: false, items: [] },
  { id: 'clarify', name: '2. Clarify', desc: 'Process what it means (Actionable? <2 min? Delegate? Project?).', done: false, items: [] },
  { id: 'organize', name: '3. Organize', desc: 'Put it where it belongs (Contexts, Calendars, Next Actions).', done: false, items: [] },
  { id: 'reflect', name: '4. Reflect', desc: 'Review frequently to stay clear and updated.', done: false, items: [] },
  { id: 'engage', name: '5. Engage', desc: 'Execute with confidence knowing you picked the right task.', done: false, items: [] }
];

export function normalizeGTDData(data?: any): GTDData {
  const sourceSteps = Array.isArray(data?.steps) && data.steps.length > 0
    ? data.steps
    : DEFAULT_GTD_STEPS;
  return {
    steps: sourceSteps.map((s: any, idx: number) => ({
      id: s?.id || DEFAULT_GTD_STEPS[idx]?.id || `step-${idx}`,
      name: typeof s?.name === 'string' ? s.name : (DEFAULT_GTD_STEPS[idx]?.name || `Step ${idx + 1}`),
      desc: typeof s?.desc === 'string' ? s.desc : (DEFAULT_GTD_STEPS[idx]?.desc || ''),
      done: Boolean(s?.done),
      items: Array.isArray(s?.items)
        ? s.items.map((item: any, iIdx: number) => ({
            id: item?.id || `gtd-item-${idx}-${iIdx}`,
            text: typeof item?.text === 'string' ? item.text : '',
            done: Boolean(item?.done)
          }))
        : []
    }))
  };
}

export function toggleGTDStep(data: any, stepIdx: number): GTDData {
  const normalized = normalizeGTDData(data);
  return {
    steps: normalized.steps.map((s, idx) =>
      idx === stepIdx ? { ...s, done: !s.done } : s
    )
  };
}

export function addGTDItem(data: any, stepIdx: number, text: string): GTDData {
  const normalized = normalizeGTDData(data);
  const trimmed = text.trim();
  if (!trimmed || stepIdx < 0 || stepIdx >= normalized.steps.length) return normalized;
  return {
    steps: normalized.steps.map((s, idx) =>
      idx === stepIdx
        ? { ...s, items: [...s.items, { id: makeId('gtd'), text: trimmed, done: false }] }
        : s
    )
  };
}

export function toggleGTDItem(data: any, stepIdx: number, itemId: string): GTDData {
  const normalized = normalizeGTDData(data);
  return {
    steps: normalized.steps.map((s, idx) =>
      idx === stepIdx
        ? {
            ...s,
            items: s.items.map((it) =>
              it.id === itemId ? { ...it, done: !it.done } : it
            )
          }
        : s
    )
  };
}

export function updateGTDItemText(data: any, stepIdx: number, itemId: string, text: string): GTDData {
  const normalized = normalizeGTDData(data);
  return {
    steps: normalized.steps.map((s, idx) =>
      idx === stepIdx
        ? {
            ...s,
            items: s.items.map((it) => (it.id === itemId ? { ...it, text } : it))
          }
        : s
    )
  };
}

export function deleteGTDItem(data: any, stepIdx: number, itemId: string): GTDData {
  const normalized = normalizeGTDData(data);
  return {
    steps: normalized.steps.map((s, idx) =>
      idx === stepIdx
        ? { ...s, items: s.items.filter((it) => it.id !== itemId) }
        : s
    )
  };
}

export const GTDBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeGTDData(block.interactiveData);
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const commit = (next: GTDData) => {
    onUpdate({ ...block, interactiveData: next });
  };

  return (
    <div className="my-3 p-4 rounded-2xl border border-sky-500/20 bg-sky-50/20 dark:bg-sky-950/10 shadow-sm space-y-2.5">
      <h4 className="text-xs font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
        <span>⚡</span>
        <span>Getting Things Done (GTD) 5-Step Workflow</span>
      </h4>
      <div className="space-y-2 text-xs">
        {data.steps.map((s, idx) => (
          <div
            key={s.id}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 space-y-2"
          >
            <div className="flex items-start gap-2.5">
              <button
                type="button"
                onClick={() => commit(toggleGTDStep(data, idx))}
                title={`Toggle ${s.name}`}
                className={`w-5 h-5 rounded-full font-mono text-[10px] flex items-center justify-center font-bold shrink-0 transition ${
                  s.done
                    ? 'bg-sky-600 text-white'
                    : 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-200 dark:hover:bg-sky-900'
                }`}
              >
                {s.done ? <Check className="w-3 h-3" /> : idx + 1}
              </button>
              <div className="flex-1 min-w-0">
                <span
                  className={`font-semibold ${
                    s.done
                      ? 'line-through text-slate-400 dark:text-slate-500'
                      : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {s.name}:{' '}
                </span>
                <span className="text-slate-500 dark:text-slate-400">{s.desc}</span>
              </div>
            </div>

            {s.items.length > 0 && (
              <div className="pl-7 space-y-1">
                {s.items.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 group">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() => commit(toggleGTDItem(data, idx, item.id))}
                      className="w-3.5 h-3.5 rounded accent-sky-600 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => commit(updateGTDItemText(data, idx, item.id, e.target.value))}
                      className={`flex-1 min-w-0 bg-transparent text-xs focus:outline-none ${
                        item.done
                          ? 'line-through text-slate-400'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => commit(deleteGTDItem(data, idx, item.id))}
                      className="p-0.5 text-slate-400 hover:text-red-500 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition"
                      title="Delete action item"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pl-7 flex items-center gap-1.5">
              <input
                type="text"
                value={drafts[idx] || ''}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [idx]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (drafts[idx] || '').trim()) {
                    e.preventDefault();
                    commit(addGTDItem(data, idx, drafts[idx]));
                    setDrafts((prev) => ({ ...prev, [idx]: '' }));
                  }
                }}
                placeholder="+ Add action item..."
                className="flex-1 min-w-0 text-[11px] px-2 py-1 rounded-lg bg-slate-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <button
                type="button"
                onClick={() => {
                  if (!(drafts[idx] || '').trim()) return;
                  commit(addGTDItem(data, idx, drafts[idx]));
                  setDrafts((prev) => ({ ...prev, [idx]: '' }));
                }}
                className="px-2 py-1 text-[11px] font-medium rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 transition"
              >
                Add
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// 3. OKR TRACKER BLOCK (PRESERVES { objective, keyResults: { id, text, progress }[] })
// ============================================================================
export interface OKRKeyResult {
  id: string;
  text: string;
  progress: number;
}

export interface OKRData {
  objective: string;
  keyResults: OKRKeyResult[];
}

const DEFAULT_OKR_DATA: OKRData = {
  objective: 'Launch OmniNotes v2.0 Production Experience',
  keyResults: [
    { id: 'kr1', text: 'Achieve 100% test pass on Life OS Suite', progress: 100 },
    { id: 'kr2', text: 'Sub-50ms editor keystroke responsiveness', progress: 95 },
    { id: 'kr3', text: 'Zero data sync conflicts on Google Drive', progress: 90 }
  ]
};

const clampProgress = (val: number) => Math.max(0, Math.min(100, Number.isFinite(val) ? Math.round(val) : 0));

export function normalizeOKRData(data?: any): OKRData {
  const objective = typeof data?.objective === 'string'
    ? data.objective
    : DEFAULT_OKR_DATA.objective;
  const keyResults = Array.isArray(data?.keyResults)
    ? data.keyResults.map((kr: any, idx: number) => ({
        id: kr?.id || `kr-${idx}`,
        text: typeof kr?.text === 'string' ? kr.text : '',
        progress: clampProgress(Number(kr?.progress ?? 0))
      }))
    : DEFAULT_OKR_DATA.keyResults.map((kr) => ({ ...kr }));

  return { objective, keyResults };
}

export function updateOKRObjective(data: any, objective: string): OKRData {
  const normalized = normalizeOKRData(data);
  return { ...normalized, objective };
}

export function updateOKRKeyResult(
  data: any,
  krId: string,
  patch: Partial<Pick<OKRKeyResult, 'text' | 'progress'>>
): OKRData {
  const normalized = normalizeOKRData(data);
  return {
    ...normalized,
    keyResults: normalized.keyResults.map((kr) =>
      kr.id === krId
        ? {
            ...kr,
            ...(patch.text !== undefined ? { text: patch.text } : {}),
            ...(patch.progress !== undefined ? { progress: clampProgress(patch.progress) } : {})
          }
        : kr
    )
  };
}

export function addOKRKeyResult(data: any, text: string): OKRData {
  const normalized = normalizeOKRData(data);
  const trimmed = text.trim();
  if (!trimmed) return normalized;
  return {
    ...normalized,
    keyResults: [
      ...normalized.keyResults,
      { id: makeId('kr'), text: trimmed, progress: 0 }
    ]
  };
}

export function deleteOKRKeyResult(data: any, krId: string): OKRData {
  const normalized = normalizeOKRData(data);
  return {
    ...normalized,
    keyResults: normalized.keyResults.filter((kr) => kr.id !== krId)
  };
}

export const OKRBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeOKRData(block.interactiveData);
  const [newKrText, setNewKrText] = useState('');

  const avgProgress =
    data.keyResults.length > 0
      ? Math.round(data.keyResults.reduce((sum, kr) => sum + kr.progress, 0) / data.keyResults.length)
      : 0;

  const commit = (next: OKRData) => {
    onUpdate({ ...block, interactiveData: next });
  };

  return (
    <div className="my-3 p-4 rounded-2xl border border-indigo-500/20 bg-indigo-50/20 dark:bg-indigo-950/10 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
          <span>🎯</span>
          <span>Objective & Key Results (OKR)</span>
        </h4>
        <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
          {avgProgress}% Overall
        </span>
      </div>

      <div className="flex items-center gap-2 text-xs">
        <span className="font-bold text-slate-600 dark:text-slate-400 shrink-0">Objective:</span>
        <input
          type="text"
          value={data.objective}
          onChange={(e) => commit(updateOKRObjective(data, e.target.value))}
          placeholder="Define objective..."
          className="flex-1 min-w-0 font-bold text-slate-800 dark:text-slate-100 bg-white/70 dark:bg-neutral-800/70 px-2.5 py-1.5 rounded-lg border border-black/5 dark:border-white/5 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
      </div>

      <div className="space-y-2.5">
        {data.keyResults.map((kr) => (
          <div
            key={kr.id}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 space-y-1.5 group"
          >
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="text"
                value={kr.text}
                onChange={(e) => commit(updateOKRKeyResult(data, kr.id, { text: e.target.value }))}
                placeholder="Key result..."
                className="flex-1 min-w-0 bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={kr.progress}
                onChange={(e) =>
                  commit(updateOKRKeyResult(data, kr.id, { progress: Number(e.target.value) }))
                }
                aria-label={`Progress percentage for ${kr.text}`}
                className="w-14 text-right font-mono font-semibold bg-slate-50 dark:bg-neutral-900 px-1.5 py-0.5 rounded border border-black/10 dark:border-white/10 focus:outline-none"
              />
              <span className="font-mono text-[11px] text-slate-400">%</span>
              <button
                type="button"
                onClick={() => commit(deleteOKRKeyResult(data, kr.id))}
                className="p-1 text-slate-400 hover:text-red-500 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition"
                title="Delete key result"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all"
                  style={{ width: `${kr.progress}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={kr.progress}
                onChange={(e) =>
                  commit(updateOKRKeyResult(data, kr.id, { progress: Number(e.target.value) }))
                }
                aria-label={`Slider for ${kr.text}`}
                className="w-24 accent-indigo-500 cursor-pointer"
              />
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={newKrText}
          onChange={(e) => setNewKrText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newKrText.trim()) {
              e.preventDefault();
              commit(addOKRKeyResult(data, newKrText));
              setNewKrText('');
            }
          }}
          placeholder="+ Add Key Result..."
          className="flex-1 min-w-0 text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <button
          type="button"
          onClick={() => {
            if (!newKrText.trim()) return;
            commit(addOKRKeyResult(data, newKrText));
            setNewKrText('');
          }}
          className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition"
        >
          Add KR
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 4. ZERO-BASED BUDGET LEDGER BLOCK
// ============================================================================
export type BudgetCategory = 'needs' | 'wants' | 'savings';

export interface BudgetEntry {
  id: string;
  label: string;
  category: BudgetCategory;
  amount: number;
}

export interface BudgetData {
  monthlyIncome: number;
  currency: string;
  reflection: string;
  entries: BudgetEntry[];
}

const DEFAULT_BUDGET_DATA: BudgetData = {
  monthlyIncome: 5000,
  currency: '$',
  reflection: 'Mindful spending',
  entries: [
    { id: 'b1', label: 'Housing & Groceries', category: 'needs', amount: 2500 },
    { id: 'b2', label: 'Dining & Leisure', category: 'wants', amount: 1500 },
    { id: 'b3', label: 'Index Funds & Emergency', category: 'savings', amount: 1000 }
  ]
};

export function normalizeBudgetData(data?: any): BudgetData {
  const monthlyIncome = typeof data?.monthlyIncome === 'number' && Number.isFinite(data.monthlyIncome)
    ? Math.max(0, data.monthlyIncome)
    : DEFAULT_BUDGET_DATA.monthlyIncome;
  const currency = typeof data?.currency === 'string' && data.currency.trim()
    ? data.currency
    : DEFAULT_BUDGET_DATA.currency;
  const reflection = typeof data?.reflection === 'string'
    ? data.reflection
    : DEFAULT_BUDGET_DATA.reflection;
  const entries = Array.isArray(data?.entries)
    ? data.entries.map((entry: any, idx: number) => ({
        id: entry?.id || `b-${idx}`,
        label: typeof entry?.label === 'string' ? entry.label : '',
        category: (['needs', 'wants', 'savings'].includes(entry?.category)
          ? entry.category
          : 'needs') as BudgetCategory,
        amount: Number.isFinite(Number(entry?.amount)) ? Math.max(0, Number(entry.amount)) : 0
      }))
    : DEFAULT_BUDGET_DATA.entries.map((e) => ({ ...e }));

  return { monthlyIncome, currency, reflection, entries };
}

export function computeBudgetSummary(data: BudgetData) {
  const totals = { needs: 0, wants: 0, savings: 0 };
  for (const entry of data.entries) {
    totals[entry.category] += entry.amount;
  }
  const allocated = totals.needs + totals.wants + totals.savings;
  const denominator = data.monthlyIncome > 0 ? data.monthlyIncome : (allocated > 0 ? allocated : 1);
  return {
    totals,
    allocated,
    remaining: data.monthlyIncome - allocated,
    needsPct: Math.round((totals.needs / denominator) * 100),
    wantsPct: Math.round((totals.wants / denominator) * 100),
    savingsPct: Math.round((totals.savings / denominator) * 100)
  };
}

export function updateBudgetMeta(
  data: any,
  patch: Partial<Pick<BudgetData, 'monthlyIncome' | 'currency' | 'reflection'>>
): BudgetData {
  const normalized = normalizeBudgetData(data);
  const parsedIncome = Number(patch.monthlyIncome);
  return {
    ...normalized,
    ...(patch.monthlyIncome !== undefined
      ? {
          monthlyIncome: Number.isFinite(parsedIncome)
            ? Math.max(0, parsedIncome)
            : normalized.monthlyIncome
        }
      : {}),
    ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
    ...(patch.reflection !== undefined ? { reflection: patch.reflection } : {})
  };
}

export function addBudgetEntry(
  data: any,
  entry: { label: string; category: BudgetCategory; amount: number }
): BudgetData {
  const normalized = normalizeBudgetData(data);
  const label = entry.label.trim();
  if (!label) return normalized;
  const validCategories: BudgetCategory[] = ['needs', 'wants', 'savings'];
  const category: BudgetCategory = validCategories.includes(entry.category)
    ? entry.category
    : 'needs';
  const parsedAmount = Number(entry.amount);
  return {
    ...normalized,
    entries: [
      ...normalized.entries,
      {
        id: makeId('budget'),
        label,
        category,
        amount: Number.isFinite(parsedAmount) ? Math.max(0, parsedAmount) : 0
      }
    ]
  };
}

export function updateBudgetEntry(
  data: any,
  id: string,
  patch: Partial<Pick<BudgetEntry, 'label' | 'category' | 'amount'>>
): BudgetData {
  const normalized = normalizeBudgetData(data);
  const validCategories: BudgetCategory[] = ['needs', 'wants', 'savings'];
  const parsedAmount = Number(patch.amount);
  return {
    ...normalized,
    entries: normalized.entries.map((e) =>
      e.id === id
        ? {
            ...e,
            ...(patch.label !== undefined ? { label: patch.label } : {}),
            ...(patch.category !== undefined
              ? {
                  category: validCategories.includes(patch.category)
                    ? patch.category
                    : e.category
                }
              : {}),
            ...(patch.amount !== undefined
              ? {
                  amount: Number.isFinite(parsedAmount)
                    ? Math.max(0, parsedAmount)
                    : e.amount
                }
              : {})
          }
        : e
    )
  };
}

export function deleteBudgetEntry(data: any, id: string): BudgetData {
  const normalized = normalizeBudgetData(data);
  return {
    ...normalized,
    entries: normalized.entries.filter((e) => e.id !== id)
  };
}

export const BudgetBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeBudgetData(block.interactiveData);
  const summary = computeBudgetSummary(data);
  const [newLabel, setNewLabel] = useState('');
  const [newCategory, setNewCategory] = useState<BudgetCategory>('needs');
  const [newAmount, setNewAmount] = useState('');

  const commit = (next: BudgetData) => {
    onUpdate({ ...block, interactiveData: next });
  };

  const handleAdd = () => {
    if (!newLabel.trim()) return;
    commit(addBudgetEntry(data, { label: newLabel, category: newCategory, amount: Number(newAmount) || 0 }));
    setNewLabel('');
    setNewAmount('');
  };

  return (
    <div className="my-3 p-4 rounded-2xl border border-emerald-500/20 bg-emerald-50/20 dark:bg-emerald-950/10 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
          <span>💰</span>
          <span>Zero-Based Budget Ledger</span>
        </h4>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Income ({data.currency}):</span>
          <input
            type="number"
            min={0}
            value={data.monthlyIncome}
            onChange={(e) => commit(updateBudgetMeta(data, { monthlyIncome: Number(e.target.value) }))}
            className="w-24 px-2 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 font-mono text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
          />
          <span
            className={`font-mono text-[11px] font-semibold ${
              summary.remaining === 0
                ? 'text-emerald-600'
                : summary.remaining > 0
                ? 'text-amber-600'
                : 'text-red-500'
            }`}
          >
            Left: {data.currency}
            {summary.remaining}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5">
          <span className="text-[10px] text-slate-400 uppercase block">Needs (Survival)</span>
          <span className="text-sm font-bold text-emerald-600">{summary.needsPct}%</span>
          <span className="block text-[11px] text-slate-400 font-mono">
            {data.currency}
            {summary.totals.needs}
          </span>
        </div>
        <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5">
          <span className="text-[10px] text-slate-400 uppercase block">Wants (Comfort)</span>
          <span className="text-sm font-bold text-blue-600">{summary.wantsPct}%</span>
          <span className="block text-[11px] text-slate-400 font-mono">
            {data.currency}
            {summary.totals.wants}
          </span>
        </div>
        <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5">
          <span className="text-[10px] text-slate-400 uppercase block">Savings / Invest</span>
          <span className="text-sm font-bold text-purple-600">{summary.savingsPct}%</span>
          <span className="block text-[11px] text-slate-400 font-mono">
            {data.currency}
            {summary.totals.savings}
          </span>
        </div>
        <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5">
          <span className="text-[10px] text-slate-400 uppercase block">Reflection</span>
          <input
            type="text"
            value={data.reflection}
            onChange={(e) => commit(updateBudgetMeta(data, { reflection: e.target.value }))}
            placeholder="Mindful spending"
            className="w-full text-xs bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none mt-0.5"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        {data.entries.map((entry) => (
          <div
            key={entry.id}
            className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 text-xs group"
          >
            <input
              type="text"
              value={entry.label}
              onChange={(e) => commit(updateBudgetEntry(data, entry.id, { label: e.target.value }))}
              className="flex-1 min-w-0 bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
            />
            <select
              value={entry.category}
              onChange={(e) =>
                commit(updateBudgetEntry(data, entry.id, { category: e.target.value as BudgetCategory }))
              }
              className="text-[11px] px-2 py-1 rounded bg-slate-50 dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="needs">Needs</option>
              <option value="wants">Wants</option>
              <option value="savings">Savings</option>
            </select>
            <input
              type="number"
              min={0}
              value={entry.amount}
              onChange={(e) =>
                commit(updateBudgetEntry(data, entry.id, { amount: Number(e.target.value) }))
              }
              className="w-20 text-right font-mono px-2 py-1 rounded bg-slate-50 dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => commit(deleteBudgetEntry(data, entry.id))}
              className="p-1 text-slate-400 hover:text-red-500 transition"
              title="Delete budget entry"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder="+ Category item..."
          className="flex-1 min-w-[140px] text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value as BudgetCategory)}
          className="text-xs px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 focus:outline-none"
        >
          <option value="needs">Needs</option>
          <option value="wants">Wants</option>
          <option value="savings">Savings</option>
        </select>
        <input
          type="number"
          min={0}
          value={newAmount}
          onChange={(e) => setNewAmount(e.target.value)}
          placeholder="Amount"
          className="w-24 text-xs font-mono px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
        >
          Add
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 5. MOOD, SLEEP & RECOVERY TRACKER BLOCK (PERSISTED VIA onUpdate)
// ============================================================================
export interface MoodTrackerData {
  selectedMood: string;
  energy: number;
  sleepHours: number;
  notes: string;
}

const DEFAULT_MOOD_DATA: MoodTrackerData = {
  selectedMood: '⚡ Energetic',
  energy: 8,
  sleepHours: 7.5,
  notes: ''
};

export function normalizeMoodData(data?: any): MoodTrackerData {
  return {
    selectedMood:
      typeof data?.selectedMood === 'string' && data.selectedMood
        ? data.selectedMood
        : DEFAULT_MOOD_DATA.selectedMood,
    energy:
      typeof data?.energy === 'number' && Number.isFinite(data.energy)
        ? Math.max(1, Math.min(10, Math.round(data.energy)))
        : DEFAULT_MOOD_DATA.energy,
    sleepHours:
      typeof data?.sleepHours === 'number' && Number.isFinite(data.sleepHours)
        ? Math.max(0, Math.min(24, data.sleepHours))
        : DEFAULT_MOOD_DATA.sleepHours,
    notes: typeof data?.notes === 'string' ? data.notes : ''
  };
}

export function updateMoodData(data: any, patch: Partial<MoodTrackerData>): MoodTrackerData {
  const normalized = normalizeMoodData(data);
  return normalizeMoodData({ ...normalized, ...patch });
}

export const MoodTrackerBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeMoodData(block.interactiveData);
  const moods = ['⚡ Energetic', '🧘 Calm & Focused', '☕ Moderate', '😴 Fatigued', '🤯 Overwhelmed'];

  const commit = (patch: Partial<MoodTrackerData>) => {
    onUpdate({ ...block, interactiveData: updateMoodData(data, patch) });
  };

  return (
    <div className="my-3 p-4 rounded-2xl border border-amber-500/20 bg-amber-50/20 dark:bg-amber-950/10 shadow-sm space-y-3">
      <h4 className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
        <span>🌱</span>
        <span>Daily Mood, Sleep & Readiness Log</span>
      </h4>
      <div className="flex items-center gap-2 flex-wrap">
        {moods.map((m) => (
          <button
            type="button"
            key={m}
            onClick={() => commit({ selectedMood: m })}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
              data.selectedMood === m
                ? 'bg-amber-500 text-white shadow-sm font-semibold'
                : 'bg-white dark:bg-neutral-800 text-slate-700 dark:text-slate-300 border border-black/5 dark:border-white/5'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5">
          <span className="text-slate-600 dark:text-slate-300 font-medium">
            Energy ({data.energy}/10)
          </span>
          <input
            type="range"
            min={1}
            max={10}
            value={data.energy}
            onChange={(e) => commit({ energy: Number(e.target.value) })}
            className="w-28 accent-amber-500 cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5">
          <span className="text-slate-600 dark:text-slate-300 font-medium">Sleep (hrs)</span>
          <input
            type="number"
            min={0}
            max={24}
            step={0.5}
            value={data.sleepHours}
            onChange={(e) => commit({ sleepHours: Number(e.target.value) })}
            className="w-20 text-right font-mono px-2 py-1 rounded bg-slate-50 dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
          />
        </label>
      </div>

      <input
        type="text"
        value={data.notes}
        onChange={(e) => commit({ notes: e.target.value })}
        placeholder="Readiness notes, triggers, or recovery intentions..."
        className="w-full text-xs px-3 py-2 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
      />
    </div>
  );
};

// ============================================================================
// 6. SIX THINKING HATS BLOCK
// ============================================================================
export type HatColor = 'White' | 'Red' | 'Black' | 'Yellow' | 'Green' | 'Blue';

export interface SixHatsData {
  topic: string;
  notes: Record<HatColor, string>;
}

const HAT_DEFINITIONS: { color: HatColor; role: string; icon: string }[] = [
  { color: 'White', role: 'Facts & Data', icon: '⚪' },
  { color: 'Red', role: 'Feelings & Intuition', icon: '🔴' },
  { color: 'Black', role: 'Caution & Risk', icon: '⚫' },
  { color: 'Yellow', role: 'Optimism & Benefits', icon: '🟡' },
  { color: 'Green', role: 'Creativity & Alternatives', icon: '🟢' },
  { color: 'Blue', role: 'Control & Next Steps', icon: '🔵' }
];

export function normalizeSixHatsData(data?: any): SixHatsData {
  const sourceNotes = data?.notes || {};
  return {
    topic: typeof data?.topic === 'string' ? data.topic : '',
    notes: {
      White: typeof sourceNotes.White === 'string' ? sourceNotes.White : '',
      Red: typeof sourceNotes.Red === 'string' ? sourceNotes.Red : '',
      Black: typeof sourceNotes.Black === 'string' ? sourceNotes.Black : '',
      Yellow: typeof sourceNotes.Yellow === 'string' ? sourceNotes.Yellow : '',
      Green: typeof sourceNotes.Green === 'string' ? sourceNotes.Green : '',
      Blue: typeof sourceNotes.Blue === 'string' ? sourceNotes.Blue : ''
    }
  };
}

export function updateSixHatsTopic(data: any, topic: string): SixHatsData {
  const normalized = normalizeSixHatsData(data);
  return { ...normalized, topic };
}

export function updateSixHatsNote(data: any, color: HatColor, text: string): SixHatsData {
  const normalized = normalizeSixHatsData(data);
  return {
    ...normalized,
    notes: {
      ...normalized.notes,
      [color]: text
    }
  };
}

export const SixHatsBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeSixHatsData(block.interactiveData);

  const commit = (next: SixHatsData) => {
    onUpdate({ ...block, interactiveData: next });
  };

  return (
    <div className="my-3 p-4 rounded-2xl border border-black/10 dark:border-white/10 bg-slate-50 dark:bg-neutral-900/60 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
          <span>🎩</span>
          <span>Edward de Bono&apos;s Six Thinking Hats</span>
        </h4>
      </div>
      <input
        type="text"
        value={data.topic}
        onChange={(e) => commit(updateSixHatsTopic(data, e.target.value))}
        placeholder="Decision topic or problem statement..."
        className="w-full text-xs px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
        {HAT_DEFINITIONS.map((h) => (
          <div
            key={h.color}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 space-y-1.5"
          >
            <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
              <span>{h.icon}</span>
              <span>{h.color} Hat</span>
            </div>
            <p className="text-[11px] text-slate-400">{h.role}</p>
            <textarea
              rows={2}
              value={data.notes[h.color]}
              onChange={(e) => commit(updateSixHatsNote(data, h.color, e.target.value))}
              placeholder={`${h.color} perspective...`}
              className="w-full resize-none text-xs p-1.5 rounded-lg bg-slate-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
            />
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// 7. KAKEIBO MONEY JOURNAL BLOCK
// ============================================================================
export type KakeiboPillar = 'needs' | 'wants' | 'culture' | 'unexpected';

export interface KakeiboEntry {
  id: string;
  label: string;
  pillar: KakeiboPillar;
  amount: number;
}

export interface KakeiboData {
  month: string;
  income: number;
  savingsGoal: number;
  entries: KakeiboEntry[];
  reflections: {
    available: string;
    saveTarget: string;
    spending: string;
    improve: string;
  };
}

export function normalizeKakeiboData(data?: any): KakeiboData {
  const r = data?.reflections || {};
  return {
    month: typeof data?.month === 'string' ? data.month : new Date().toISOString().slice(0, 7),
    income: typeof data?.income === 'number' && Number.isFinite(data.income) ? Math.max(0, data.income) : 4000,
    savingsGoal:
      typeof data?.savingsGoal === 'number' && Number.isFinite(data.savingsGoal)
        ? Math.max(0, data.savingsGoal)
        : 800,
    entries: Array.isArray(data?.entries)
      ? data.entries.map((entry: any, idx: number) => ({
          id: entry?.id || `kakeibo-${idx}`,
          label: typeof entry?.label === 'string' ? entry.label : '',
          pillar: (['needs', 'wants', 'culture', 'unexpected'].includes(entry?.pillar)
            ? entry.pillar
            : 'needs') as KakeiboPillar,
          amount: Number.isFinite(Number(entry?.amount)) ? Math.max(0, Number(entry.amount)) : 0
        }))
      : [],
    reflections: {
      available: typeof r.available === 'string' ? r.available : '',
      saveTarget: typeof r.saveTarget === 'string' ? r.saveTarget : '',
      spending: typeof r.spending === 'string' ? r.spending : '',
      improve: typeof r.improve === 'string' ? r.improve : ''
    }
  };
}

export function updateKakeiboField(
  data: any,
  patch: Partial<Pick<KakeiboData, 'month' | 'income' | 'savingsGoal'>>
): KakeiboData {
  const normalized = normalizeKakeiboData(data);
  const parsedIncome = Number(patch.income);
  const parsedSavingsGoal = Number(patch.savingsGoal);
  return {
    ...normalized,
    ...(patch.month !== undefined ? { month: patch.month } : {}),
    ...(patch.income !== undefined
      ? {
          income: Number.isFinite(parsedIncome)
            ? Math.max(0, parsedIncome)
            : normalized.income
        }
      : {}),
    ...(patch.savingsGoal !== undefined
      ? {
          savingsGoal: Number.isFinite(parsedSavingsGoal)
            ? Math.max(0, parsedSavingsGoal)
            : normalized.savingsGoal
        }
      : {})
  };
}

export function updateKakeiboReflection(
  data: any,
  key: keyof KakeiboData['reflections'],
  value: string
): KakeiboData {
  const normalized = normalizeKakeiboData(data);
  return {
    ...normalized,
    reflections: { ...normalized.reflections, [key]: value }
  };
}

export function addKakeiboEntry(
  data: any,
  entry: { label: string; pillar: KakeiboPillar; amount: number }
): KakeiboData {
  const normalized = normalizeKakeiboData(data);
  const label = entry.label.trim();
  if (!label) return normalized;
  const validPillars: KakeiboPillar[] = ['needs', 'wants', 'culture', 'unexpected'];
  const pillar: KakeiboPillar = validPillars.includes(entry.pillar) ? entry.pillar : 'needs';
  const parsedAmount = Number(entry.amount);
  return {
    ...normalized,
    entries: [
      ...normalized.entries,
      {
        id: makeId('kak'),
        label,
        pillar,
        amount: Number.isFinite(parsedAmount) ? Math.max(0, parsedAmount) : 0
      }
    ]
  };
}

export function deleteKakeiboEntry(data: any, id: string): KakeiboData {
  const normalized = normalizeKakeiboData(data);
  return {
    ...normalized,
    entries: normalized.entries.filter((e) => e.id !== id)
  };
}

export const KakeiboBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeKakeiboData(block.interactiveData);
  const [label, setLabel] = useState('');
  const [pillar, setPillar] = useState<KakeiboPillar>('needs');
  const [amount, setAmount] = useState('');

  const totals = data.entries.reduce(
    (acc, item) => {
      acc[item.pillar] += item.amount;
      return acc;
    },
    { needs: 0, wants: 0, culture: 0, unexpected: 0 }
  );
  const spent = totals.needs + totals.wants + totals.culture + totals.unexpected;
  const remaining = data.income - data.savingsGoal - spent;

  const commit = (next: KakeiboData) => onUpdate({ ...block, interactiveData: next });

  return (
    <div className="my-3 p-4 rounded-2xl border border-teal-500/20 bg-teal-50/20 dark:bg-teal-950/10 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
          <span>💴</span>
          <span>Kakeibo Mindful Money Journal</span>
        </h4>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="month"
            value={data.month}
            onChange={(e) => commit(updateKakeiboField(data, { month: e.target.value }))}
            className="px-2 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 focus:outline-none"
          />
          <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <span>Income</span>
            <input
              type="number"
              min={0}
              value={data.income}
              onChange={(e) => commit(updateKakeiboField(data, { income: Number(e.target.value) }))}
              className="w-20 px-1.5 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 font-mono text-slate-800 dark:text-slate-100"
            />
          </label>
          <label className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <span>Save Goal</span>
            <input
              type="number"
              min={0}
              value={data.savingsGoal}
              onChange={(e) => commit(updateKakeiboField(data, { savingsGoal: Number(e.target.value) }))}
              className="w-20 px-1.5 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 font-mono text-slate-800 dark:text-slate-100"
            />
          </label>
          <span className={`font-mono font-semibold ${remaining >= 0 ? 'text-teal-600' : 'text-red-500'}`}>
            Remaining: ${remaining}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        {(
          [
            ['needs', 'Needs (Survival)', 'text-emerald-600'],
            ['wants', 'Wants (Optional)', 'text-blue-600'],
            ['culture', 'Culture (Growth)', 'text-purple-600'],
            ['unexpected', 'Unexpected', 'text-amber-600']
          ] as const
        ).map(([key, title, colorClass]) => (
          <div
            key={key}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5"
          >
            <span className="text-[10px] text-slate-400 uppercase block">{title}</span>
            <span className={`text-sm font-bold font-mono ${colorClass}`}>${totals[key]}</span>
          </div>
        ))}
      </div>

      {data.entries.length > 0 && (
        <div className="space-y-1.5">
          {data.entries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 text-xs"
            >
              <span className="truncate text-slate-800 dark:text-slate-100">{entry.label}</span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full text-[10px] uppercase bg-slate-100 dark:bg-neutral-700 text-slate-600 dark:text-slate-300">
                  {entry.pillar}
                </span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  ${entry.amount}
                </span>
                <button
                  type="button"
                  onClick={() => commit(deleteKakeiboEntry(data, entry.id))}
                  className="p-0.5 text-slate-400 hover:text-red-500 transition"
                  title="Delete entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="+ Expense description..."
          className="flex-1 min-w-[140px] text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <select
          value={pillar}
          onChange={(e) => setPillar(e.target.value as KakeiboPillar)}
          className="text-xs px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 focus:outline-none"
        >
          <option value="needs">Needs</option>
          <option value="wants">Wants</option>
          <option value="culture">Culture</option>
          <option value="unexpected">Unexpected</option>
        </select>
        <input
          type="number"
          min={0}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount"
          className="w-24 text-xs font-mono px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            if (!label.trim()) return;
            commit(addKakeiboEntry(data, { label, pillar, amount: Number(amount) || 0 }));
            setLabel('');
            setAmount('');
          }}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-600 text-white hover:bg-teal-700 transition"
        >
          Log
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        {(
          [
            ['available', '1. How much money do you have available?'],
            ['saveTarget', '2. How much would you like to save?'],
            ['spending', '3. How much are you actually spending?'],
            ['improve', '4. How can you improve next month?']
          ] as const
        ).map(([key, promptText]) => (
          <input
            key={key}
            type="text"
            value={data.reflections[key]}
            onChange={(e) => commit(updateKakeiboReflection(data, key, e.target.value))}
            placeholder={promptText}
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
          />
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// 8. WEEKLY REVIEW BLOCK
// ============================================================================
export interface WeeklyReviewTextItem {
  id: string;
  text: string;
}

export interface WeeklyPriorityItem {
  id: string;
  text: string;
  done: boolean;
}

export interface WeeklyReviewData {
  weekLabel: string;
  rating: number;
  wins: WeeklyReviewTextItem[];
  lessons: WeeklyReviewTextItem[];
  priorities: WeeklyPriorityItem[];
}

export function normalizeWeeklyReviewData(data?: any): WeeklyReviewData {
  const rawRating = Number(data?.rating ?? 4);
  return {
    weekLabel: typeof data?.weekLabel === 'string' ? data.weekLabel : 'This Week',
    rating: Number.isFinite(rawRating) ? Math.max(1, Math.min(5, Math.round(rawRating))) : 4,
    wins: Array.isArray(data?.wins)
      ? data.wins.map((w: any, idx: number) => ({
          id: w?.id || `win-${idx}`,
          text: typeof w?.text === 'string' ? w.text : ''
        }))
      : [],
    lessons: Array.isArray(data?.lessons)
      ? data.lessons.map((l: any, idx: number) => ({
          id: l?.id || `lesson-${idx}`,
          text: typeof l?.text === 'string' ? l.text : ''
        }))
      : [],
    priorities: Array.isArray(data?.priorities)
      ? data.priorities.map((p: any, idx: number) => ({
          id: p?.id || `prio-${idx}`,
          text: typeof p?.text === 'string' ? p.text : '',
          done: Boolean(p?.done)
        }))
      : []
  };
}

export function updateWeeklyReviewMeta(
  data: any,
  patch: Partial<Pick<WeeklyReviewData, 'weekLabel' | 'rating'>>
): WeeklyReviewData {
  const normalized = normalizeWeeklyReviewData(data);
  return normalizeWeeklyReviewData({ ...normalized, ...patch });
}

export function addWeeklyReviewItem(
  data: any,
  section: 'wins' | 'lessons' | 'priorities',
  text: string
): WeeklyReviewData {
  const normalized = normalizeWeeklyReviewData(data);
  const trimmed = text.trim();
  if (!trimmed) return normalized;
  if (section === 'priorities') {
    return {
      ...normalized,
      priorities: [...normalized.priorities, { id: makeId('prio'), text: trimmed, done: false }]
    };
  }
  return {
    ...normalized,
    [section]: [...normalized[section], { id: makeId(section), text: trimmed }]
  };
}

export function toggleWeeklyPriority(data: any, id: string): WeeklyReviewData {
  const normalized = normalizeWeeklyReviewData(data);
  return {
    ...normalized,
    priorities: normalized.priorities.map((p) => (p.id === id ? { ...p, done: !p.done } : p))
  };
}

export function deleteWeeklyReviewItem(
  data: any,
  section: 'wins' | 'lessons' | 'priorities',
  id: string
): WeeklyReviewData {
  const normalized = normalizeWeeklyReviewData(data);
  if (section === 'priorities') {
    return {
      ...normalized,
      priorities: normalized.priorities.filter((p) => p.id !== id)
    };
  }
  return {
    ...normalized,
    [section]: normalized[section].filter((item) => item.id !== id)
  };
}

export const WeeklyReviewBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeWeeklyReviewData(block.interactiveData);
  const [winDraft, setWinDraft] = useState('');
  const [lessonDraft, setLessonDraft] = useState('');
  const [prioDraft, setPrioDraft] = useState('');

  const commit = (next: WeeklyReviewData) => onUpdate({ ...block, interactiveData: next });

  return (
    <div className="my-3 p-4 rounded-2xl border border-violet-500/20 bg-violet-50/20 dark:bg-violet-950/10 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-violet-800 dark:text-violet-300 flex items-center gap-1.5">
          <span>🔄</span>
          <span>Weekly Review & Retrospective</span>
        </h4>
        <div className="flex items-center gap-2 text-xs">
          <input
            type="text"
            value={data.weekLabel}
            onChange={(e) => commit(updateWeeklyReviewMeta(data, { weekLabel: e.target.value }))}
            placeholder="Week label..."
            className="w-32 px-2 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
          />
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((r) => (
              <button
                type="button"
                key={r}
                onClick={() => commit(updateWeeklyReviewMeta(data, { rating: r }))}
                className={`w-6 h-6 rounded-md text-[11px] font-bold transition ${
                  data.rating >= r
                    ? 'bg-violet-600 text-white'
                    : 'bg-white dark:bg-neutral-800 text-slate-400 border border-black/10 dark:border-white/10'
                }`}
                title={`Rate week ${r}/5`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        {/* Wins */}
        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 space-y-2">
          <div className="font-semibold text-emerald-700 dark:text-emerald-300">Wins</div>
          <div className="space-y-1">
            {data.wins.map((w) => (
              <div key={w.id} className="flex items-center justify-between gap-1.5">
                <span className="truncate text-slate-700 dark:text-slate-200">{w.text}</span>
                <button
                  type="button"
                  onClick={() => commit(deleteWeeklyReviewItem(data, 'wins', w.id))}
                  className="text-slate-400 hover:text-red-500"
                  title="Delete win"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={winDraft}
              onChange={(e) => setWinDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && winDraft.trim()) {
                  e.preventDefault();
                  commit(addWeeklyReviewItem(data, 'wins', winDraft));
                  setWinDraft('');
                }
              }}
              placeholder="+ Add win..."
              className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 text-slate-700 dark:text-slate-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!winDraft.trim()) return;
                commit(addWeeklyReviewItem(data, 'wins', winDraft));
                setWinDraft('');
              }}
              className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            >
              Add
            </button>
          </div>
        </div>

        {/* Lessons */}
        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 space-y-2">
          <div className="font-semibold text-amber-700 dark:text-amber-300">Lessons Learned</div>
          <div className="space-y-1">
            {data.lessons.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-1.5">
                <span className="truncate text-slate-700 dark:text-slate-200">{l.text}</span>
                <button
                  type="button"
                  onClick={() => commit(deleteWeeklyReviewItem(data, 'lessons', l.id))}
                  className="text-slate-400 hover:text-red-500"
                  title="Delete lesson"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={lessonDraft}
              onChange={(e) => setLessonDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && lessonDraft.trim()) {
                  e.preventDefault();
                  commit(addWeeklyReviewItem(data, 'lessons', lessonDraft));
                  setLessonDraft('');
                }
              }}
              placeholder="+ Add lesson..."
              className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 text-slate-700 dark:text-slate-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!lessonDraft.trim()) return;
                commit(addWeeklyReviewItem(data, 'lessons', lessonDraft));
                setLessonDraft('');
              }}
              className="px-2 py-1 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300"
            >
              Add
            </button>
          </div>
        </div>

        {/* Next Week Priorities */}
        <div className="p-3 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 space-y-2">
          <div className="font-semibold text-violet-700 dark:text-violet-300">Next Week Priorities</div>
          <div className="space-y-1">
            {data.priorities.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-1.5">
                <label className="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={p.done}
                    onChange={() => commit(toggleWeeklyPriority(data, p.id))}
                    className="w-3.5 h-3.5 rounded accent-violet-600"
                  />
                  <span
                    className={`truncate ${
                      p.done ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {p.text}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => commit(deleteWeeklyReviewItem(data, 'priorities', p.id))}
                  className="text-slate-400 hover:text-red-500"
                  title="Delete priority"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={prioDraft}
              onChange={(e) => setPrioDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && prioDraft.trim()) {
                  e.preventDefault();
                  commit(addWeeklyReviewItem(data, 'priorities', prioDraft));
                  setPrioDraft('');
                }
              }}
              placeholder="+ Add priority..."
              className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 text-slate-700 dark:text-slate-200 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!prioDraft.trim()) return;
                commit(addWeeklyReviewItem(data, 'priorities', prioDraft));
                setPrioDraft('');
              }}
              className="px-2 py-1 rounded bg-violet-500/10 text-violet-700 dark:text-violet-300"
            >
              Add
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 9. CAPSULE WARDROBE BLOCK
// ============================================================================
export type WardrobeCategory = 'Tops' | 'Bottoms' | 'Outerwear' | 'Shoes' | 'Accessories';

export interface WardrobeItem {
  id: string;
  name: string;
  category: WardrobeCategory;
  color: string;
  active: boolean;
}

export interface CapsuleWardrobeData {
  season: string;
  items: WardrobeItem[];
}

export function normalizeCapsuleWardrobeData(data?: any): CapsuleWardrobeData {
  return {
    season: typeof data?.season === 'string' ? data.season : 'All-Season Core',
    items: Array.isArray(data?.items)
      ? data.items.map((it: any, idx: number) => ({
          id: it?.id || `wardrobe-${idx}`,
          name: typeof it?.name === 'string' ? it.name : '',
          category: (['Tops', 'Bottoms', 'Outerwear', 'Shoes', 'Accessories'].includes(it?.category)
            ? it.category
            : 'Tops') as WardrobeCategory,
          color: typeof it?.color === 'string' ? it.color : '',
          active: it?.active !== undefined ? Boolean(it.active) : true
        }))
      : []
  };
}

export function updateWardrobeSeason(data: any, season: string): CapsuleWardrobeData {
  const normalized = normalizeCapsuleWardrobeData(data);
  return { ...normalized, season };
}

export function addWardrobeItem(
  data: any,
  item: { name: string; category: WardrobeCategory; color: string }
): CapsuleWardrobeData {
  const normalized = normalizeCapsuleWardrobeData(data);
  const name = item.name.trim();
  if (!name) return normalized;
  return {
    ...normalized,
    items: [
      ...normalized.items,
      {
        id: makeId('garment'),
        name,
        category: item.category,
        color: item.color.trim() || 'Neutral',
        active: true
      }
    ]
  };
}

export function toggleWardrobeItem(data: any, id: string): CapsuleWardrobeData {
  const normalized = normalizeCapsuleWardrobeData(data);
  return {
    ...normalized,
    items: normalized.items.map((it) => (it.id === id ? { ...it, active: !it.active } : it))
  };
}

export function deleteWardrobeItem(data: any, id: string): CapsuleWardrobeData {
  const normalized = normalizeCapsuleWardrobeData(data);
  return {
    ...normalized,
    items: normalized.items.filter((it) => it.id !== id)
  };
}

export const CapsuleWardrobeBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeCapsuleWardrobeData(block.interactiveData);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<WardrobeCategory>('Tops');
  const [color, setColor] = useState('');

  const activeCount = data.items.filter((it) => it.active).length;
  const commit = (next: CapsuleWardrobeData) => onUpdate({ ...block, interactiveData: next });

  return (
    <div className="my-3 p-4 rounded-2xl border border-rose-500/20 bg-rose-50/20 dark:bg-rose-950/10 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
          <span>🧥</span>
          <span>Capsule Wardrobe Planner</span>
        </h4>
        <div className="flex items-center gap-2 text-xs">
          <input
            type="text"
            value={data.season}
            onChange={(e) => commit(updateWardrobeSeason(data, e.target.value))}
            className="w-32 px-2 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
          />
          <span className="px-2 py-0.5 rounded-full text-[11px] bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 font-medium">
            {activeCount}/{data.items.length} Active
          </span>
        </div>
      </div>

      {data.items.length > 0 && (
        <div className="space-y-1.5 text-xs">
          {data.items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5"
            >
              <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.active}
                  onChange={() => commit(toggleWardrobeItem(data, item.id))}
                  className="w-3.5 h-3.5 rounded accent-rose-600"
                />
                <span
                  className={`truncate font-medium ${
                    item.active ? 'text-slate-800 dark:text-slate-100' : 'line-through text-slate-400'
                  }`}
                >
                  {item.name}
                </span>
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 dark:bg-neutral-700 text-slate-600 dark:text-slate-300">
                  {item.category}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{item.color}</span>
                <button
                  type="button"
                  onClick={() => commit(deleteWardrobeItem(data, item.id))}
                  className="p-0.5 text-slate-400 hover:text-red-500"
                  title="Delete garment"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="+ Garment (e.g. Navy Merino Sweater)..."
          className="flex-1 min-w-[150px] text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as WardrobeCategory)}
          className="text-xs px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 focus:outline-none"
        >
          <option value="Tops">Tops</option>
          <option value="Bottoms">Bottoms</option>
          <option value="Outerwear">Outerwear</option>
          <option value="Shoes">Shoes</option>
          <option value="Accessories">Accessories</option>
        </select>
        <input
          type="text"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          placeholder="Color"
          className="w-24 text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            if (!name.trim()) return;
            commit(addWardrobeItem(data, { name, category, color }));
            setName('');
            setColor('');
          }}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition"
        >
          Add
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 10. READING & MEDIA TRACKER BLOCK
// ============================================================================
export type MediaType = 'Book' | 'Podcast' | 'Article' | 'Video' | 'Course';
export type MediaStatus = 'Queued' | 'In Progress' | 'Completed';

export interface MediaItem {
  id: string;
  title: string;
  mediaType: MediaType;
  status: MediaStatus;
  rating: number;
  takeaway: string;
}

export interface MediaTrackerData {
  items: MediaItem[];
}

export function normalizeMediaTrackerData(data?: any): MediaTrackerData {
  return {
    items: Array.isArray(data?.items)
      ? data.items.map((it: any, idx: number) => ({
          id: it?.id || `media-${idx}`,
          title: typeof it?.title === 'string' ? it.title : '',
          mediaType: (['Book', 'Podcast', 'Article', 'Video', 'Course'].includes(it?.mediaType)
            ? it.mediaType
            : 'Book') as MediaType,
          status: (['Queued', 'In Progress', 'Completed'].includes(it?.status)
            ? it.status
            : 'Queued') as MediaStatus,
          rating: Number.isFinite(Number(it?.rating))
            ? Math.max(0, Math.min(5, Math.round(Number(it.rating))))
            : 0,
          takeaway: typeof it?.takeaway === 'string' ? it.takeaway : ''
        }))
      : []
  };
}

export function addMediaItem(
  data: any,
  item: { title: string; mediaType?: MediaType; status?: MediaStatus }
): MediaTrackerData {
  const normalized = normalizeMediaTrackerData(data);
  const title = item.title.trim();
  if (!title) return normalized;
  return {
    items: [
      ...normalized.items,
      {
        id: makeId('media'),
        title,
        mediaType: item.mediaType || 'Book',
        status: item.status || 'Queued',
        rating: 0,
        takeaway: ''
      }
    ]
  };
}

export function updateMediaItem(
  data: any,
  id: string,
  patch: Partial<Omit<MediaItem, 'id'>>
): MediaTrackerData {
  const normalized = normalizeMediaTrackerData(data);
  const validMediaTypes: MediaType[] = ['Book', 'Podcast', 'Article', 'Video', 'Course'];
  const validStatuses: MediaStatus[] = ['Queued', 'In Progress', 'Completed'];
  const parsedRating = Number(patch.rating);
  return {
    items: normalized.items.map((it) =>
      it.id === id
        ? {
            ...it,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.mediaType !== undefined
              ? {
                  mediaType: validMediaTypes.includes(patch.mediaType)
                    ? patch.mediaType
                    : it.mediaType
                }
              : {}),
            ...(patch.status !== undefined
              ? {
                  status: validStatuses.includes(patch.status)
                    ? patch.status
                    : it.status
                }
              : {}),
            ...(patch.takeaway !== undefined ? { takeaway: patch.takeaway } : {}),
            ...(patch.rating !== undefined
              ? {
                  rating: Number.isFinite(parsedRating)
                    ? Math.max(0, Math.min(5, Math.round(parsedRating)))
                    : it.rating
                }
              : {})
          }
        : it
    )
  };
}

export function deleteMediaItem(data: any, id: string): MediaTrackerData {
  const normalized = normalizeMediaTrackerData(data);
  return {
    items: normalized.items.filter((it) => it.id !== id)
  };
}

export const MediaTrackerBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeMediaTrackerData(block.interactiveData);
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('Book');

  const commit = (next: MediaTrackerData) => onUpdate({ ...block, interactiveData: next });

  return (
    <div className="my-3 p-4 rounded-2xl border border-cyan-500/20 bg-cyan-50/20 dark:bg-cyan-950/10 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-cyan-800 dark:text-cyan-300 flex items-center gap-1.5">
          <span>📚</span>
          <span>Reading & Media Tracker</span>
        </h4>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {data.items.filter((i) => i.status === 'Completed').length}/{data.items.length} Completed
        </span>
      </div>

      {data.items.length > 0 && (
        <div className="space-y-2 text-xs">
          {data.items.map((item) => (
            <div
              key={item.id}
              className="p-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 space-y-1.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => commit(updateMediaItem(data, item.id, { title: e.target.value }))}
                  className="flex-1 min-w-[140px] font-semibold bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none"
                />
                <select
                  value={item.mediaType}
                  onChange={(e) =>
                    commit(updateMediaItem(data, item.id, { mediaType: e.target.value as MediaType }))
                  }
                  className="text-[11px] px-1.5 py-1 rounded bg-slate-50 dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200"
                >
                  <option value="Book">Book</option>
                  <option value="Podcast">Podcast</option>
                  <option value="Article">Article</option>
                  <option value="Video">Video</option>
                  <option value="Course">Course</option>
                </select>
                <select
                  value={item.status}
                  onChange={(e) =>
                    commit(updateMediaItem(data, item.id, { status: e.target.value as MediaStatus }))
                  }
                  className="text-[11px] px-1.5 py-1 rounded bg-slate-50 dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200"
                >
                  <option value="Queued">Queued</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      type="button"
                      key={star}
                      onClick={() => commit(updateMediaItem(data, item.id, { rating: star }))}
                      title={`Rate ${star} stars`}
                      className={
                        item.rating >= star
                          ? 'text-amber-500'
                          : 'text-slate-300 dark:text-neutral-600 hover:text-amber-400'
                      }
                    >
                      <Star className="w-3.5 h-3.5 fill-current" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => commit(deleteMediaItem(data, item.id))}
                  className="p-0.5 text-slate-400 hover:text-red-500"
                  title="Delete media item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={item.takeaway}
                onChange={(e) => commit(updateMediaItem(data, item.id, { takeaway: e.target.value }))}
                placeholder="Key takeaway or notes..."
                className="w-full text-[11px] px-2 py-1 rounded-lg bg-slate-50 dark:bg-neutral-900 border border-black/5 dark:border-white/5 text-slate-700 dark:text-slate-200 focus:outline-none"
              />
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && title.trim()) {
              e.preventDefault();
              commit(addMediaItem(data, { title, mediaType }));
              setTitle('');
            }
          }}
          placeholder="+ Book, podcast, or article title..."
          className="flex-1 min-w-[160px] text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <select
          value={mediaType}
          onChange={(e) => setMediaType(e.target.value as MediaType)}
          className="text-xs px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200"
        >
          <option value="Book">Book</option>
          <option value="Podcast">Podcast</option>
          <option value="Article">Article</option>
          <option value="Video">Video</option>
          <option value="Course">Course</option>
        </select>
        <button
          type="button"
          onClick={() => {
            if (!title.trim()) return;
            commit(addMediaItem(data, { title, mediaType }));
            setTitle('');
          }}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 text-white hover:bg-cyan-700 transition"
        >
          Add
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 11. CALENDAR DATE BLOCK (NAMED CalendarDateBlock TO AVOID LUCIDE COLLISION)
// ============================================================================
export interface CalendarSlot {
  id: string;
  time: string;
  title: string;
  done: boolean;
}

export interface CalendarDateData {
  date: string;
  focus: string;
  slots: CalendarSlot[];
}

export function normalizeCalendarData(data?: any): CalendarDateData {
  return {
    date:
      typeof data?.date === 'string' && data.date
        ? data.date
        : new Date().toISOString().split('T')[0],
    focus: typeof data?.focus === 'string' ? data.focus : '',
    slots: Array.isArray(data?.slots)
      ? data.slots.map((s: any, idx: number) => ({
          id: s?.id || `slot-${idx}`,
          time: typeof s?.time === 'string' ? s.time : '09:00',
          title: typeof s?.title === 'string' ? s.title : '',
          done: Boolean(s?.done)
        }))
      : []
  };
}

export function updateCalendarMeta(
  data: any,
  patch: Partial<Pick<CalendarDateData, 'date' | 'focus'>>
): CalendarDateData {
  const normalized = normalizeCalendarData(data);
  return { ...normalized, ...patch };
}

export function addCalendarSlot(
  data: any,
  slot: { time: string; title: string }
): CalendarDateData {
  const normalized = normalizeCalendarData(data);
  const title = slot.title.trim();
  if (!title) return normalized;
  return {
    ...normalized,
    slots: [
      ...normalized.slots,
      {
        id: makeId('slot'),
        time: slot.time || '09:00',
        title,
        done: false
      }
    ]
  };
}

export function toggleCalendarSlot(data: any, id: string): CalendarDateData {
  const normalized = normalizeCalendarData(data);
  return {
    ...normalized,
    slots: normalized.slots.map((s) => (s.id === id ? { ...s, done: !s.done } : s))
  };
}

export function deleteCalendarSlot(data: any, id: string): CalendarDateData {
  const normalized = normalizeCalendarData(data);
  return {
    ...normalized,
    slots: normalized.slots.filter((s) => s.id !== id)
  };
}

export const CalendarDateBlock: React.FC<SlashBlockProps> = ({ block, onUpdate }) => {
  const data = normalizeCalendarData(block.interactiveData);
  const [slotTime, setSlotTime] = useState('09:00');
  const [slotTitle, setSlotTitle] = useState('');

  const commit = (next: CalendarDateData) => onUpdate({ ...block, interactiveData: next });

  return (
    <div className="my-3 p-4 rounded-2xl border border-amber-500/20 bg-amber-50/20 dark:bg-amber-950/10 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
          <CalendarIcon className="w-4 h-4" />
          <span>Calendar Date & Time-Block Schedule</span>
        </h4>
        <input
          type="date"
          value={data.date}
          onChange={(e) => commit(updateCalendarMeta(data, { date: e.target.value }))}
          className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
      </div>

      <input
        type="text"
        value={data.focus}
        onChange={(e) => commit(updateCalendarMeta(data, { focus: e.target.value }))}
        placeholder="Daily focus or highlight for this date..."
        className="w-full text-xs px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
      />

      {data.slots.length > 0 && (
        <div className="space-y-1.5 text-xs">
          {data.slots.map((slot) => (
            <div
              key={slot.id}
              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-neutral-800 border border-black/5 dark:border-white/5"
            >
              <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={slot.done}
                  onChange={() => commit(toggleCalendarSlot(data, slot.id))}
                  className="w-3.5 h-3.5 rounded accent-amber-600"
                />
                <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 shrink-0">
                  {slot.time}
                </span>
                <span
                  className={`truncate ${
                    slot.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {slot.title}
                </span>
              </label>
              <button
                type="button"
                onClick={() => commit(deleteCalendarSlot(data, slot.id))}
                className="p-0.5 text-slate-400 hover:text-red-500"
                title="Delete time slot"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="time"
          value={slotTime}
          onChange={(e) => setSlotTime(e.target.value)}
          className="text-xs px-2 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <input
          type="text"
          value={slotTitle}
          onChange={(e) => setSlotTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && slotTitle.trim()) {
              e.preventDefault();
              commit(addCalendarSlot(data, { time: slotTime, title: slotTitle }));
              setSlotTitle('');
            }
          }}
          placeholder="+ Add time block..."
          className="flex-1 min-w-[140px] text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 border border-black/10 dark:border-white/10 text-slate-800 dark:text-slate-100 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            if (!slotTitle.trim()) return;
            commit(addCalendarSlot(data, { time: slotTime, title: slotTitle }));
            setSlotTitle('');
          }}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition"
        >
          Add Block
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// DEFAULT INTERACTIVE DATA FACTORY FOR SLASH INSERTION
// ============================================================================
export function getDefaultInteractiveData(type: BlockType): any | undefined {
  switch (type) {
    case 'gtd':
      return normalizeGTDData();
    case 'okr':
      return normalizeOKRData();
    case 'budget':
      return normalizeBudgetData();
    case 'mood-tracker':
      return normalizeMoodData();
    case 'six-hats':
      return normalizeSixHatsData();
    case 'kakeibo':
      return normalizeKakeiboData();
    case 'weekly-review':
      return normalizeWeeklyReviewData();
    case 'capsule-wardrobe':
      return normalizeCapsuleWardrobeData();
    case 'media-tracker':
      return normalizeMediaTrackerData();
    case 'calendar':
      return normalizeCalendarData();
    default:
      return undefined;
  }
}
