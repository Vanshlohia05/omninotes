import React, { useState, useRef } from 'react';
import { Check, Plus, X, GripVertical } from 'lucide-react';
import { SubModule } from '../../types/preferences';

interface FeaturePickerProps {
  title: string;
  description: string;
  emoji: string;
  modules: SubModule[];
  enabledModules: string[];
  onSave: (enabled: string[]) => void;
  onDismiss: () => void;
}

export const FeaturePicker: React.FC<FeaturePickerProps> = ({
  title,
  description,
  emoji,
  modules,
  enabledModules,
  onSave,
  onDismiss,
}) => {
  const [selected, setSelected] = useState<Set<string>>(new Set(enabledModules));

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#1E1E1E] rounded-2xl shadow-2xl border border-black/10 dark:border-white/10 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-6 pb-4 border-b border-black/5 dark:border-white/5">
          <div className="text-3xl mb-2">{emoji}</div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{description}</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
            Pick the sections you want to keep. Right-click or long-press any section later to add or remove it.
          </p>
        </div>

        {/* Module grid */}
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[55vh] overflow-y-auto">
          {modules.map((mod) => {
            const isOn = selected.has(mod.key);
            return (
              <button
                key={mod.key}
                onClick={() => toggle(mod.key)}
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 text-left transition-all touch-manipulation active:scale-[0.98] ${
                  isOn
                    ? 'border-purple-400 bg-purple-50 dark:bg-purple-950/40'
                    : 'border-black/10 dark:border-white/10 hover:border-purple-200 dark:hover:border-purple-800 bg-slate-50 dark:bg-neutral-800/50'
                }`}
              >
                <span className="text-2xl shrink-0">{mod.emoji}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">{mod.label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{mod.description}</div>
                </div>
                <div
                  className={`shrink-0 mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                    isOn ? 'border-purple-500 bg-purple-500' : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {isOn && <Check className="w-3 h-3 text-white" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-4 pt-3 border-t border-black/5 dark:border-white/5 flex gap-2">
          <button
            onClick={onDismiss}
            className="flex-1 py-2.5 rounded-xl border border-black/10 dark:border-white/10 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/5 transition"
          >
            Skip for now
          </button>
          <button
            onClick={() => onSave(Array.from(selected))}
            disabled={selected.size === 0}
            className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold transition disabled:opacity-50"
          >
            Save ({selected.size} selected)
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Context Menu for right-click / long-press on module chips ─────────────────

interface ModuleContextMenuProps {
  x: number;
  y: number;
  moduleKey: string;
  moduleLabel: string;
  isEnabled: boolean;
  onToggle: (key: string) => void;
  onClose: () => void;
}

export const ModuleContextMenu: React.FC<ModuleContextMenuProps> = ({
  x, y, moduleKey, moduleLabel, isEnabled, onToggle, onClose,
}) => {
  return (
    <>
      <div className="fixed inset-0 z-[200]" onClick={onClose} />
      <div
        className="fixed z-[201] bg-white dark:bg-[#252525] rounded-xl shadow-xl border border-black/10 dark:border-white/10 py-1 min-w-[180px] animate-in fade-in zoom-in-95 duration-100"
        style={{ top: y, left: x }}
      >
        <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wide border-b border-black/5 dark:border-white/5 mb-1">
          {moduleLabel}
        </div>
        <button
          onClick={() => { onToggle(moduleKey); onClose(); }}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
        >
          {isEnabled ? (
            <><X className="w-4 h-4 text-red-500" /><span className="text-red-600 dark:text-red-400">Remove section</span></>
          ) : (
            <><Plus className="w-4 h-4 text-emerald-500" /><span className="text-emerald-600 dark:text-emerald-400">Add section</span></>
          )}
        </button>
      </div>
    </>
  );
};
