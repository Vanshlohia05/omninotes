import React, { useEffect, useState, useRef } from 'react';
import {
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  ListTree,
  CheckSquare,
  ChevronRight,
  Quote,
  MessageSquare,
  Table as TableIcon,
  Minus,
  FileText,
  Bookmark,
  Video,
  Sigma,
  Code,
  Calendar,
  Link as LinkIcon,
  Globe,
  Image as ImageIcon
} from 'lucide-react';
import { BlockType } from '../../types/note';

export interface SlashMenuItem {
  type: BlockType;
  title: string;
  description: string;
  icon: React.ReactNode;
}

export const SLASH_COMMANDS: SlashMenuItem[] = [
  { type: 'h1', title: 'Heading 1', description: 'Big section heading', icon: <Heading1 className="w-4 h-4 text-amber-600" /> },
  { type: 'h2', title: 'Heading 2', description: 'Medium section heading', icon: <Heading2 className="w-4 h-4 text-amber-600" /> },
  { type: 'h3', title: 'Heading 3', description: 'Small section heading', icon: <Heading3 className="w-4 h-4 text-amber-600" /> },
  { type: 'h4', title: 'Heading 4', description: 'Sub-heading', icon: <Heading4 className="w-4 h-4 text-amber-600" /> },
  { type: 'bullet', title: 'Bulleted List', description: 'Create a simple bulleted list', icon: <List className="w-4 h-4 text-blue-500" /> },
  { type: 'number', title: 'Numbered List', description: 'Create a numbered ordered list', icon: <ListOrdered className="w-4 h-4 text-blue-500" /> },
  { type: 'task', title: 'To-do List', description: 'Track tasks with checkboxes & confetti', icon: <CheckSquare className="w-4 h-4 text-emerald-500" /> },
  { type: 'toggle', title: 'Toggle List', description: 'Collapsible toggle list', icon: <ChevronRight className="w-4 h-4 text-slate-500" /> },
  { type: 'callout', title: 'Callout', description: 'Highlight important info in a box', icon: <MessageSquare className="w-4 h-4 text-yellow-500" /> },
  { type: 'quote', title: 'Quote', description: 'Capture a quote or reference', icon: <Quote className="w-4 h-4 text-slate-500" /> },
  { type: 'table', title: 'Table', description: 'Interactive Notion-style table', icon: <TableIcon className="w-4 h-4 text-purple-500" /> },
  { type: 'timeline', title: 'Timeline View', description: 'Interactive chronological events & milestones', icon: <Calendar className="w-4 h-4 text-emerald-600" /> },
  { type: 'link-to-page', title: 'Link to Page', description: 'Link directly to an existing note in vault', icon: <LinkIcon className="w-4 h-4 text-blue-600" /> },
  { type: 'image', title: 'Image', description: 'Upload or paste image URL', icon: <ImageIcon className="w-4 h-4 text-pink-500" /> },
  { type: 'webview', title: 'Web View', description: 'Embed interactive live web preview iframe', icon: <Globe className="w-4 h-4 text-cyan-500" /> },
  { type: 'bookmark', title: 'Web Bookmark', description: 'Visual link card preview', icon: <Bookmark className="w-4 h-4 text-sky-500" /> },
  { type: 'youtube', title: 'YouTube Embed', description: 'Embed a video from YouTube', icon: <Video className="w-4 h-4 text-red-600" /> },
  { type: 'equation', title: 'Math Equation', description: 'KaTeX LaTeX mathematical formula', icon: <Sigma className="w-4 h-4 text-red-500" /> },
  { type: 'code', title: 'Code Block', description: 'Syntax-highlighted code snippet', icon: <Code className="w-4 h-4 text-emerald-600" /> },
  { type: 'divider', title: 'Divider', description: 'Visually divide sections', icon: <Minus className="w-4 h-4 text-slate-400" /> },
  { type: 'subpage', title: 'Sub-page', description: 'Embed a child page inside this page', icon: <FileText className="w-4 h-4 text-indigo-500" /> },
  { type: 'toc', title: 'Table of Contents', description: 'Auto-generated outline of page headings (H1-H4)', icon: <ListTree className="w-4 h-4 text-amber-600" /> },
  { type: 'habit', title: 'Habit Tracker', description: 'Daily habit goal with streak & 7-day completion dots', icon: <span className="text-sm">🧘</span> },
  { type: 'kanban', title: 'Kanban Board', description: 'Interactive visual workflow columns (To Do, Doing, Done)', icon: <span className="text-sm">📋</span> },
  { type: 'gtd', title: 'GTD Framework', description: 'Getting Things Done 5-step workflow container', icon: <span className="text-sm">⚡</span> },
  { type: 'okr', title: 'OKR Goal Tracker', description: 'Objective with trackable Key Results progress bars', icon: <span className="text-sm">🎯</span> },
  { type: 'budget', title: 'Zero-Based Budget', description: 'Mindful 50/30/20 budgeting ledger (Needs, Wants, Savings)', icon: <span className="text-sm">💰</span> },
  { type: 'kakeibo', title: 'Kakeibo Money Journal', description: 'Japanese mindful spending, savings goal & reflection ledger', icon: <span className="text-sm">💴</span> },
  { type: 'mood-tracker', title: 'Mood & Readiness Log', description: 'Track daily energy, mood, sleep and focus state', icon: <span className="text-sm">🌱</span> },
  { type: 'six-hats', title: 'Six Thinking Hats', description: "Edward de Bono's parallel decision perspective model", icon: <span className="text-sm">🎩</span> },
  { type: 'weekly-review', title: 'Weekly Review', description: 'End-of-week retrospective, wins and upcoming priorities', icon: <span className="text-sm">🔄</span> },
  { type: 'capsule-wardrobe', title: 'Capsule Wardrobe', description: 'Curated seasonal wardrobe inventory & outfit planner', icon: <span className="text-sm">🧥</span> },
  { type: 'media-tracker', title: 'Reading & Media Tracker', description: 'Books read, podcasts, ratings and key takeaways', icon: <span className="text-sm">📚</span> },
  { type: 'calendar', title: 'Calendar Date Block', description: 'Date-stamped time-blocked note section', icon: <Calendar className="w-4 h-4 text-amber-600" /> },
  { type: 'note-graph', title: 'Note Graph (Connect Notes)', description: 'Connect notes & headings in a scrollable graph box', icon: <span className="text-sm">🔗</span> }
];

export function filterSlashCommands(query: string): SlashMenuItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter((cmd) =>
    cmd.title.toLowerCase().includes(normalizedQuery) ||
    cmd.description.toLowerCase().includes(normalizedQuery) ||
    cmd.type.toLowerCase().includes(normalizedQuery)
  );
}

interface SlashMenuProps {
  query: string;
  onSelect: (type: BlockType) => void;
  onClose: () => void;
  position: { top: number; left: number };
}

export const SlashMenu: React.FC<SlashMenuProps> = ({ query, onSelect, onClose, position }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const filtered = filterSlashCommands(query);
  const safeIndex = selectedIndex < filtered.length ? selectedIndex : 0;

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (filtered.length === 0) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (prev + 1) % filtered.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const chosen = filtered[safeIndex] || filtered[0];
        if (chosen) {
          onSelect(chosen.type);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    const handleMouseDownOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('mousedown', handleMouseDownOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('mousedown', handleMouseDownOutside);
    };
  }, [filtered, safeIndex, onSelect, onClose]);

  useEffect(() => {
    if (!menuRef.current || filtered.length === 0) return;
    const buttons = menuRef.current.querySelectorAll('button');
    const activeButton = buttons[safeIndex];
    activeButton?.scrollIntoView?.({ block: 'nearest' });
  }, [safeIndex, filtered.length]);

  if (filtered.length === 0) return null;

  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;

  return (
    <div
      ref={menuRef}
      style={{
        top: `${Math.max(16, Math.min(position.top, viewportHeight - 340))}px`,
        left: `${Math.max(12, Math.min(position.left, viewportWidth - 300))}px`
      }}
      className="fixed z-50 w-72 max-h-80 overflow-y-auto bg-white/95 dark:bg-[#252525]/95 backdrop-blur-md rounded-xl shadow-apple-floating border border-black/10 dark:border-white/10 p-1.5 scrollbar-thin animate-in fade-in zoom-in-95 duration-100"
    >
      <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
        Basic Blocks
      </div>
      {filtered.map((item, index) => {
        const isSelected = index === safeIndex;
        return (
          <button
            key={item.type}
            onClick={() => onSelect(item.type)}
            onMouseEnter={() => setSelectedIndex(index)}
            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${
              isSelected
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <div className="flex items-center justify-center w-8 h-8 rounded-md bg-slate-100 dark:bg-neutral-800 shrink-0">
              {item.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{item.title}</div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{item.description}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
