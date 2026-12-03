// User preferences — persisted in localStorage + IndexedDB

export type FeatureKey =
  | 'notes'
  | 'notebooks'
  | 'todo'
  | 'journal'
  | 'para'
  | 'crm'
  | 'finance'
  | 'habits';

export interface FeatureDefinition {
  key: FeatureKey;
  label: string;           // Plain-language label
  description: string;     // One-line description
  emoji: string;
  defaultEnabled: boolean;
}

export const ALL_FEATURES: FeatureDefinition[] = [
  {
    key: 'notes',
    label: 'Notes',
    description: 'Write notes, study, capture meeting thoughts',
    emoji: '📝',
    defaultEnabled: true,
  },
  {
    key: 'notebooks',
    label: 'Notebooks',
    description: 'Organise notes into chapters and sections like a real binder',
    emoji: '📓',
    defaultEnabled: true,
  },
  {
    key: 'todo',
    label: 'To-Do & Tasks',
    description: 'Track daily to-dos, priorities and projects',
    emoji: '✅',
    defaultEnabled: true,
  },
  {
    key: 'journal',
    label: 'Journal',
    description: 'Daily diary, reflections and personal entries',
    emoji: '📔',
    defaultEnabled: true,
  },
  {
    key: 'para',
    label: 'Second Brain',
    description: 'Organise everything into Projects, Resources and Archives',
    emoji: '🗂️',
    defaultEnabled: false,
  },
  {
    key: 'crm',
    label: 'People & Relationships',
    description: 'Keep track of contacts, birthdays and conversations',
    emoji: '👥',
    defaultEnabled: false,
  },
  {
    key: 'finance',
    label: 'Finance & Budgets',
    description: 'Track spending, income and financial goals',
    emoji: '💰',
    defaultEnabled: false,
  },
  {
    key: 'habits',
    label: 'Habit Tracker',
    description: 'Build daily habits and track your streaks',
    emoji: '🔥',
    defaultEnabled: false,
  },
];

// Sub-modules within each feature
export interface SubModule {
  key: string;
  label: string;
  description: string;
  emoji: string;
}

export const PARA_SUBMODULES: SubModule[] = [
  { key: 'projects', label: 'Projects', description: 'Active work with a deadline', emoji: '🚀' },
  { key: 'areas', label: 'Areas', description: 'Ongoing responsibilities you manage', emoji: '🌐' },
  { key: 'resources', label: 'Resources', description: 'Reference materials and research', emoji: '📚' },
  { key: 'archive', label: 'Archive', description: 'Completed or paused items', emoji: '📦' },
];

export const CRM_SUBMODULES: SubModule[] = [
  { key: 'contacts', label: 'Contacts', description: 'People you know and meet', emoji: '👤' },
  { key: 'birthdays', label: 'Birthdays', description: 'Never miss an important date', emoji: '🎂' },
  { key: 'relationship-log', label: 'Relationship Log', description: 'Log of conversations and interactions', emoji: '💬' },
  { key: 'goals', label: 'Goals', description: 'Goals you share with people', emoji: '🎯' },
  { key: 'finance', label: 'Finance (CRM)', description: 'Money owed, shared expenses', emoji: '💰' },
];

export const TODO_SUBMODULES: SubModule[] = [
  { key: 'daily', label: 'Daily Tasks', description: 'What to do today', emoji: '📋' },
  { key: 'priority', label: 'Priority Matrix', description: 'Urgent vs important grid', emoji: '⚡' },
  { key: 'projects', label: 'Projects', description: 'Multi-step project planning', emoji: '🗂️' },
  { key: 'recurring', label: 'Recurring', description: 'Tasks that repeat', emoji: '🔁' },
  { key: 'checklist', label: 'Checklists', description: 'Simple tick-off lists', emoji: '✅' },
];

// Cluster / grouping
export interface NoteCluster {
  id: string;
  label: string;
  noteIds: string[];
  isCollapsed: boolean;
  color?: string;
  createdAt: number;
}

// Full preferences object
export interface UserPreferences {
  hasCompletedOnboarding: boolean;
  enabledFeatures: FeatureKey[];
  // Per-feature sub-module visibility
  enabledParaModules: string[];
  enabledCrmModules: string[];
  enabledTodoModules: string[];
  // First-time picker shown
  paraPickerShown: boolean;
  crmPickerShown: boolean;
  todoPickerShown: boolean;
  // Clusters
  clusters: NoteCluster[];
  // Quick dump folder id
  quickDumpFolderId?: string;
  // Recent searches
  recentSearches: string[];
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  hasCompletedOnboarding: false,
  enabledFeatures: ['notes', 'notebooks', 'todo', 'journal', 'habits'],
  enabledParaModules: PARA_SUBMODULES.map((m) => m.key),
  enabledCrmModules: CRM_SUBMODULES.map((m) => m.key),
  enabledTodoModules: TODO_SUBMODULES.map((m) => m.key),
  paraPickerShown: false,
  crmPickerShown: false,
  todoPickerShown: false,
  clusters: [
    {
      id: 'cluster-getting-started',
      label: '📌 Getting Started',
      noteIds: ['note-master-guide', 'note-welcome'],
      isCollapsed: false,
      createdAt: Date.now(),
    },
  ],
  quickDumpFolderId: undefined,
  recentSearches: [],
};

const PREFS_KEY = 'omninotes_user_prefs';

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
    if (!parsed.clusters || parsed.clusters.length === 0) {
      parsed.clusters = DEFAULT_PREFERENCES.clusters;
    }
    return parsed;
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
