import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import postcss, { Root, Rule } from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import { vi } from 'vitest';
import {
  BlockItem,
  BlockType,
  Folder,
  NoteItem
} from '../../types/note';
import {
  Notebook,
  NotebookChapter,
  NotebookUnit
} from '../../types/notebook';
import {
  CrmContact,
  HabitItem,
  JournalBook,
  JournalPage,
  ParaItem,
  TaskItem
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
import { dbService } from '../indexedDb';

// ============================================================================
// 1. Safe Deep Clone (structuredClone with JSON fallback)
// ============================================================================
export function cloneValue<T>(value: T): T {
  if (value === undefined || value === null) return value;
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value)) as T;
  }
}

// ============================================================================
// 2. In-Memory Storage Stub (localStorage / sessionStorage)
// ============================================================================
export class InMemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  key(index: number): string | null {
    if (index < 0 || index >= this.map.size) return null;
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(String(key), String(value));
  }
}

// ============================================================================
// 3. Microtask-Driven In-Memory IndexedDB Stub
// ============================================================================
interface MockStoreRecordMap {
  keyPath: string;
  records: Map<string, unknown>;
  indexes: Set<string>;
}

interface MockDatabaseData {
  version: number;
  stores: Map<string, MockStoreRecordMap>;
}

interface MockIDBRequestEvent<T = unknown> {
  target: MockIDBRequest<T>;
  stopPropagation?: () => void;
  preventDefault?: () => void;
}

interface MockIDBRequest<T = unknown> {
  result: T;
  error: Error | null;
  onsuccess: ((ev: MockIDBRequestEvent<T>) => void) | null;
  onerror: ((ev: MockIDBRequestEvent<T>) => void) | null;
  onupgradeneeded?: ((ev: MockIDBRequestEvent<T>) => void) | null;
}

export class InMemoryIDBFactory {
  private dbs = new Map<string, MockDatabaseData>();

  reset(): void {
    this.dbs.clear();
  }

  deleteDatabase(name: string): MockIDBRequest<undefined> {
    const req: MockIDBRequest<undefined> = {
      result: undefined,
      error: null,
      onsuccess: null,
      onerror: null
    };
    this.dbs.delete(name);
    queueMicrotask(() => {
      req.onsuccess?.({ target: req });
    });
    return req;
  }

  open(name: string, version = 1): MockIDBRequest<unknown> {
    let dbData = this.dbs.get(name);
    const isNew = !dbData;
    const prevVersion = dbData?.version ?? 0;
    if (!dbData) {
      dbData = { version, stores: new Map() };
      this.dbs.set(name, dbData);
    }
    const needsUpgrade = isNew || version > prevVersion;
    if (needsUpgrade) {
      dbData.version = version;
    }

    const dbFacade = {
      name,
      version: dbData.version,
      objectStoreNames: {
        contains: (storeName: string) => dbData!.stores.has(storeName)
      },
      createObjectStore: (storeName: string, options?: { keyPath?: string }) => {
        const keyPath = options?.keyPath || 'id';
        if (!dbData!.stores.has(storeName)) {
          dbData!.stores.set(storeName, {
            keyPath,
            records: new Map(),
            indexes: new Set()
          });
        }
        const storeMeta = dbData!.stores.get(storeName)!;
        return {
          createIndex: (indexName: string) => {
            storeMeta.indexes.add(indexName);
            return {};
          }
        };
      },
      transaction: (storeNames: string | string[], _mode = 'readonly') => {
        const tx: {
          oncomplete: ((ev: unknown) => void) | null;
          onerror: ((ev: unknown) => void) | null;
          error: Error | null;
          objectStore: (storeName: string) => unknown;
        } = {
          oncomplete: null,
          onerror: null,
          error: null,
          objectStore: (_storeName: string) => {
            throw new Error('Transaction not initialized');
          }
        };

        let pendingOps = 0;
        let completeScheduled = false;
        let txAborted = false;

        const maybeScheduleComplete = () => {
          if (pendingOps === 0 && !completeScheduled && !txAborted) {
            completeScheduled = true;
            queueMicrotask(() => {
              if (!txAborted) {
                tx.oncomplete?.({ target: tx });
              }
            });
          }
        };

        // Real IndexedDB auto-commits empty transactions (e.g. saveNotes([]))
        queueMicrotask(() => {
          maybeScheduleComplete();
        });

        const scheduleOp = (fn: () => void) => {
          pendingOps++;
          queueMicrotask(() => {
            try {
              fn();
            } catch (err) {
              tx.error = err instanceof Error ? err : new Error(String(err));
              txAborted = true;
              tx.onerror?.({ target: tx });
            } finally {
              pendingOps--;
              maybeScheduleComplete();
            }
          });
        };

        tx.objectStore = (storeName: string) => {
          const allowed = Array.isArray(storeNames) ? storeNames : [storeNames];
          if (!allowed.includes(storeName) || !dbData!.stores.has(storeName)) {
            throw new Error(`Object store "${storeName}" not found in transaction`);
          }
          const storeMeta = dbData!.stores.get(storeName)!;

          return {
            getAll: () => {
              const req: MockIDBRequest<unknown[]> = {
                result: [],
                error: null,
                onsuccess: null,
                onerror: null
              };
              scheduleOp(() => {
                req.result = Array.from(storeMeta.records.values()).map((r) => cloneValue(r));
                req.onsuccess?.({ target: req });
              });
              return req;
            },
            get: (key: string) => {
              const req: MockIDBRequest<unknown> = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null
              };
              scheduleOp(() => {
                const raw = storeMeta.records.get(String(key));
                req.result = raw === undefined ? undefined : cloneValue(raw);
                req.onsuccess?.({ target: req });
              });
              return req;
            },
            put: (value: Record<string, unknown>) => {
              const req: MockIDBRequest<unknown> = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null
              };
              scheduleOp(() => {
                const keyVal = value?.[storeMeta.keyPath];
                if (keyVal === undefined || keyVal === null) {
                  const err = new Error(`Missing keyPath "${storeMeta.keyPath}" on put`);
                  req.error = err;
                  let propagationStopped = false;
                  let defaultPrevented = false;
                  req.onerror?.({
                    target: req,
                    stopPropagation: () => {
                      propagationStopped = true;
                    },
                    preventDefault: () => {
                      defaultPrevented = true;
                    }
                  });
                  if (!defaultPrevented) {
                    txAborted = true;
                  }
                  if (!propagationStopped) {
                    tx.error = err;
                    tx.onerror?.({ target: tx });
                  }
                  return;
                }
                storeMeta.records.set(String(keyVal), cloneValue(value));
                req.result = keyVal;
                req.onsuccess?.({ target: req });
              });
              return req;
            },
            delete: (key: string) => {
              const req: MockIDBRequest<undefined> = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null
              };
              scheduleOp(() => {
                storeMeta.records.delete(String(key));
                req.onsuccess?.({ target: req });
              });
              return req;
            },
            clear: () => {
              const req: MockIDBRequest<undefined> = {
                result: undefined,
                error: null,
                onsuccess: null,
                onerror: null
              };
              scheduleOp(() => {
                storeMeta.records.clear();
                req.onsuccess?.({ target: req });
              });
              return req;
            }
          };
        };

        return tx;
      }
    };

    const openReq: MockIDBRequest<unknown> = {
      result: dbFacade,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null
    };

    queueMicrotask(() => {
      try {
        if (needsUpgrade) {
          openReq.onupgradeneeded?.({ target: openReq });
        }
        openReq.onsuccess?.({ target: openReq });
      } catch (err) {
        openReq.error = err instanceof Error ? err : new Error(String(err));
        openReq.onerror?.({ target: openReq });
      }
    });

    return openReq;
  }
}

// ============================================================================
// 4. Browser Stub Lifecycle (Node 22 + Vitest 5.0.4 Safe)
// ============================================================================
const idbFactory = new InMemoryIDBFactory();
const localStorageStub = new InMemoryStorage();
const sessionStorageStub = new InMemoryStorage();
const documentClassList = new Set<string>();
const viewportState = { innerWidth: 1280, innerHeight: 800 };

const notificationStub = {
  permission: 'default' as NotificationPermission,
  requestPermission: async (): Promise<NotificationPermission> => 'default'
};

const documentStub = {
  documentElement: {
    classList: {
      add: (...tokens: string[]) => {
        tokens.forEach((t) => documentClassList.add(t));
      },
      remove: (...tokens: string[]) => {
        tokens.forEach((t) => documentClassList.delete(t));
      },
      toggle: (token: string, force?: boolean) => {
        if (force === true) {
          documentClassList.add(token);
          return true;
        }
        if (force === false) {
          documentClassList.delete(token);
          return false;
        }
        if (documentClassList.has(token)) {
          documentClassList.delete(token);
          return false;
        }
        documentClassList.add(token);
        return true;
      },
      contains: (token: string) => documentClassList.has(token)
    }
  },
  getElementById: (_id: string) => null,
  createElement: (_tag: string) => ({
    style: {} as Record<string, string>,
    setAttribute: () => {},
    click: () => {}
  }),
  body: {
    appendChild: () => {},
    removeChild: () => {}
  }
};

const windowStub = {
  get innerWidth() {
    return viewportState.innerWidth;
  },
  set innerWidth(val: number) {
    viewportState.innerWidth = val;
  },
  get innerHeight() {
    return viewportState.innerHeight;
  },
  set innerHeight(val: number) {
    viewportState.innerHeight = val;
  },
  localStorage: localStorageStub,
  sessionStorage: sessionStorageStub,
  Notification: notificationStub,
  addEventListener: () => {},
  removeEventListener: () => {},
  open: () => null,
  location: {
    href: 'http://localhost:5173/',
    pathname: '/',
    search: '',
    hash: ''
  },
  matchMedia: (query: string) => ({
    matches: query.includes('max-width') ? viewportState.innerWidth <= 768 : false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  })
};

let stubsInstalled = false;

export function installBrowserStubs(): void {
  // Never assign globalThis.navigator directly (read-only getter in Node 22)
  vi.stubGlobal('indexedDB', idbFactory);
  vi.stubGlobal('localStorage', localStorageStub);
  vi.stubGlobal('sessionStorage', sessionStorageStub);
  vi.stubGlobal('Notification', notificationStub);
  vi.stubGlobal('document', documentStub);
  vi.stubGlobal('window', windowStub);
  stubsInstalled = true;
}

export function resetBrowserStubs(): void {
  idbFactory.reset();
  localStorageStub.clear();
  sessionStorageStub.clear();
  documentClassList.clear();
  viewportState.innerWidth = 1280;
  viewportState.innerHeight = 800;
  notificationStub.permission = 'default';
}

export function uninstallBrowserStubs(): void {
  resetBrowserStubs();
  vi.unstubAllGlobals();
  stubsInstalled = false;
}

export function setViewportSize(width: number, height: number): void {
  viewportState.innerWidth = width;
  viewportState.innerHeight = height;
}

export function getStubLocalStorage(): Storage {
  return localStorageStub;
}

export function getDocumentClassList(): Set<string> {
  return documentClassList;
}

// ============================================================================
// 5. SSR Helper
// ============================================================================
export function renderHtml(element: React.ReactElement): string {
  if (!stubsInstalled || typeof window === 'undefined') {
    installBrowserStubs();
  }
  return renderToStaticMarkup(element);
}

export function decodeHtmlEntities(html: string): string {
  return html
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");
}

export function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================================
// 6. Cached PostCSS + Tailwind Compilation & AST Helpers (F1)
// ============================================================================
export interface CompiledCssBundle {
  css: string;
  root: Root;
}

let cachedCssPromise: Promise<CompiledCssBundle> | null = null;

export function compileIndexCss(): Promise<CompiledCssBundle> {
  if (!cachedCssPromise) {
    cachedCssPromise = (async () => {
      const indexCssPath = path.resolve('src/index.css');
      const tailwindConfigPath = path.resolve('tailwind.config.js');
      const rawCss = fs.readFileSync(indexCssPath, 'utf8');
      const result = await postcss([
        tailwindcss(tailwindConfigPath),
        autoprefixer()
      ]).process(rawCss, { from: indexCssPath });
      const root = postcss.parse(result.css);
      return { css: result.css, root };
    })();
  }
  return cachedCssPromise;
}

export interface ExtractedClassStyles {
  lightRules: Rule[];
  darkRules: Rule[];
  lightDecls: Record<string, string>;
  darkDecls: Record<string, string>;
}

function collectDecls(rules: Rule[]): Record<string, string> {
  const decls: Record<string, string> = {};
  for (const rule of rules) {
    rule.walkDecls((decl) => {
      decls[decl.prop.toLowerCase()] = decl.value;
    });
  }
  return decls;
}

function collectCssVars(root: Root): { lightVars: Record<string, string>; darkVars: Record<string, string> } {
  const lightVars: Record<string, string> = {};
  const darkVars: Record<string, string> = {};
  root.walkRules((rule) => {
    const sel = rule.selector.trim();
    const isDark = sel === '.dark' || sel.startsWith('.dark ') || sel.includes(':is(.dark');
    const isRoot = sel === ':root' || sel === 'html' || sel === 'body';
    if (!isRoot && !isDark) return;
    rule.walkDecls((decl) => {
      if (decl.prop.startsWith('--')) {
        if (isDark) darkVars[decl.prop] = decl.value;
        else lightVars[decl.prop] = decl.value;
      }
    });
  });
  return { lightVars, darkVars };
}

function resolveCssVars(value: string, vars: Record<string, string>): string {
  return value.replace(/var\((--[^,)]+)(?:,\s*([^)]+))?\)/g, (_m, varName: string, fallback?: string) => {
    return vars[varName] ?? fallback ?? _m;
  });
}

export function extractClassStyles(root: Root, className: string): ExtractedClassStyles {
  const lightRules: Rule[] = [];
  const darkRules: Rule[] = [];
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const classRegex = new RegExp(`\\.${escaped}(?![\\w-])`);

  root.walkRules((rule) => {
    const selectors = rule.selectors || [rule.selector];
    for (const sel of selectors) {
      if (!classRegex.test(sel)) continue;
      if (sel.includes('.dark')) {
        darkRules.push(rule);
      } else {
        lightRules.push(rule);
      }
      break;
    }
  });

  const { lightVars, darkVars } = collectCssVars(root);
  const rawLightDecls = collectDecls(lightRules);
  const rawDarkDecls = collectDecls(darkRules);

  const lightDecls: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawLightDecls)) {
    lightDecls[k] = resolveCssVars(v, lightVars);
  }

  // Dark effective declarations merge light rules resolved with dark vars + explicit dark rules
  const darkDecls: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawLightDecls)) {
    darkDecls[k] = resolveCssVars(v, { ...lightVars, ...darkVars });
  }
  for (const [k, v] of Object.entries(rawDarkDecls)) {
    darkDecls[k] = resolveCssVars(v, { ...lightVars, ...darkVars });
  }

  return { lightRules, darkRules, lightDecls, darkDecls };
}

// ============================================================================
// 7. Seed Snapshot & Typed Fixture Builders
// ============================================================================
export interface SeedSnapshot {
  notes: NoteItem[];
  folders: Folder[];
  notebooks: Notebook[];
  habits: HabitItem[];
  tasks: TaskItem[];
  journals: JournalBook[];
  paraItems: ParaItem[];
  crmContacts: CrmContact[];
}

export function createSeedSnapshot(): SeedSnapshot {
  return {
    notes: cloneValue(INITIAL_NOTES),
    folders: cloneValue(INITIAL_FOLDERS),
    notebooks: cloneValue(INITIAL_NOTEBOOKS as Notebook[]),
    habits: cloneValue(INITIAL_HABITS),
    tasks: cloneValue(INITIAL_TASKS),
    journals: cloneValue(INITIAL_JOURNALS),
    paraItems: cloneValue(INITIAL_PARA_ITEMS),
    crmContacts: cloneValue(INITIAL_CRM_CONTACTS)
  };
}

export async function seedDatabaseWithSnapshot(snapshot: SeedSnapshot): Promise<void> {
  await dbService.saveNotes(snapshot.notes);
  await dbService.saveFolders(snapshot.folders);
  await dbService.saveSetting('notebooks', snapshot.notebooks);
  await dbService.saveHabits(snapshot.habits);
  await dbService.saveTasks(snapshot.tasks);
  await dbService.saveJournals(snapshot.journals);
  await dbService.saveParaItems(snapshot.paraItems);
  await dbService.saveCrmContacts(snapshot.crmContacts);
}

let seqCounter = 1;
function nextSeqId(prefix: string): string {
  return `${prefix}-e2e-${seqCounter++}`;
}

export function buildBlock(type: BlockType, overrides: Partial<BlockItem> = {}): BlockItem {
  return {
    id: overrides.id ?? nextSeqId('blk'),
    type,
    content: overrides.content ?? '',
    ...overrides
  };
}

export function buildNote(overrides: Partial<NoteItem> = {}): NoteItem {
  const now = 1700000000000 + seqCounter;
  return {
    id: overrides.id ?? nextSeqId('note'),
    title: overrides.title ?? 'Test Note',
    folderId: overrides.folderId ?? 'folder-personal',
    isPinned: overrides.isPinned ?? false,
    isArchived: overrides.isArchived ?? false,
    isDeleted: overrides.isDeleted ?? false,
    tags: overrides.tags ?? [],
    fontFamily: overrides.fontFamily ?? 'sans',
    fontSize: overrides.fontSize ?? 15,
    viewMode: overrides.viewMode ?? 'document',
    blocks: overrides.blocks ?? [buildBlock('paragraph', { content: 'Sample body' })],
    canvasElements: overrides.canvasElements ?? [],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides
  };
}

export function buildFolder(overrides: Partial<Folder> = {}): Folder {
  return {
    id: overrides.id ?? nextSeqId('folder'),
    name: overrides.name ?? 'Test Folder',
    color: overrides.color ?? '#3B82F6',
    createdAt: overrides.createdAt ?? 1700000000000,
    ...overrides
  };
}

export function buildNotebook(overrides: Partial<Notebook> = {}): Notebook {
  const nbId = overrides.id ?? nextSeqId('nb');
  const unitId = nextSeqId('unit');
  const chapId = nextSeqId('chap');
  const now = 1700000000000;

  const defaultChapter: NotebookChapter = {
    id: chapId,
    notebookId: nbId,
    unitId,
    name: 'Section 1',
    color: '#873999',
    pageIds: [],
    createdAt: now,
    updatedAt: now
  };

  const defaultUnit: NotebookUnit = {
    id: unitId,
    notebookId: nbId,
    name: 'Unit 1',
    chapters: [defaultChapter],
    createdAt: now,
    updatedAt: now
  };

  return {
    id: nbId,
    name: overrides.name ?? 'Test Notebook',
    color: overrides.color ?? '#873999',
    icon: overrides.icon ?? '📓',
    units: overrides.units ?? [defaultUnit],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now
  };
}

export function buildJournalPage(journalId: string, overrides: Partial<JournalPage> = {}): JournalPage {
  const now = 1700000000000;
  return {
    id: overrides.id ?? nextSeqId('jpage'),
    journalId,
    pageNumber: overrides.pageNumber ?? 1,
    title: overrides.title ?? 'Journal Entry',
    date: overrides.date ?? '2026-10-24',
    paperRuling: overrides.paperRuling ?? 'ruled',
    blocks: overrides.blocks ?? [buildBlock('paragraph', { content: 'Reflection line' })],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now
  };
}

export function buildJournalBook(overrides: Partial<JournalBook> = {}): JournalBook {
  const id = overrides.id ?? nextSeqId('journal');
  const now = 1700000000000;
  return {
    id,
    title: overrides.title ?? 'Test Journal',
    coverColor: overrides.coverColor ?? '#D97706',
    defaultRuling: overrides.defaultRuling ?? 'ruled',
    category: overrides.category ?? 'Personal',
    activePageNumber: overrides.activePageNumber ?? 1,
    viewMode: overrides.viewMode ?? 'book',
    pages: overrides.pages ?? [buildJournalPage(id, { pageNumber: 1, title: 'Table of Contents' })],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides
  };
}

export function buildHabit(overrides: Partial<HabitItem> = {}): HabitItem {
  const now = 1700000000000;
  return {
    id: overrides.id ?? nextSeqId('habit'),
    name: overrides.name ?? 'Daily Meditation',
    category: overrides.category ?? 'Mindfulness',
    color: overrides.color ?? '#10B981',
    icon: overrides.icon ?? '🧘',
    frequency: overrides.frequency ?? 'daily',
    targetDaysPerWeek: overrides.targetDaysPerWeek ?? 7,
    completions: overrides.completions ?? {},
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides
  };
}

export function buildTask(overrides: Partial<TaskItem> = {}): TaskItem {
  const now = 1700000000000;
  return {
    id: overrides.id ?? nextSeqId('task'),
    title: overrides.title ?? 'Test Task',
    completed: overrides.completed ?? false,
    priority: overrides.priority ?? 'medium',
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides
  };
}

export function buildParaItem(overrides: Partial<ParaItem> = {}): ParaItem {
  const now = 1700000000000;
  return {
    id: overrides.id ?? nextSeqId('para'),
    type: overrides.type ?? 'project',
    title: overrides.title ?? 'Test PARA Item',
    tags: overrides.tags ?? [],
    noteIds: overrides.noteIds ?? [],
    color: overrides.color ?? '#3B82F6',
    icon: overrides.icon ?? '🎯',
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides
  };
}

export function buildCrmContact(overrides: Partial<CrmContact> = {}): CrmContact {
  const now = 1700000000000;
  return {
    id: overrides.id ?? nextSeqId('crm'),
    name: overrides.name ?? 'Alex Rivera',
    tier: overrides.tier ?? 'friend',
    cadence: overrides.cadence ?? 'monthly',
    cadenceDays: overrides.cadenceDays ?? 30,
    giftIdeas: overrides.giftIdeas ?? [],
    topicsToDiscuss: overrides.topicsToDiscuss ?? [],
    interactions: overrides.interactions ?? [],
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides
  };
}

// ============================================================================
// 8. Offline Git CLI Helper (F17)
// ============================================================================
export function runGit(args: string[]): { status: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync('git', args, {
      cwd: process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return { status: 0, stdout: stdout.trim(), stderr: '' };
  } catch (err: unknown) {
    const execErr = err as { status?: number; stdout?: string; stderr?: string };
    return {
      status: typeof execErr.status === 'number' ? execErr.status : 1,
      stdout: String(execErr.stdout ?? '').trim(),
      stderr: String(execErr.stderr ?? '').trim()
    };
  }
}
