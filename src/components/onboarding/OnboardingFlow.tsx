import React, { useState } from 'react';
import { Check, ArrowRight, Sparkles } from 'lucide-react';
import {
  ALL_FEATURES,
  FeatureKey,
  UserPreferences,
  DEFAULT_PREFERENCES,
} from '../../types/preferences';

interface OnboardingFlowProps {
  onComplete: (prefs: UserPreferences) => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ onComplete }) => {
  const [step, setStep] = useState<'welcome' | 'features' | 'done'>('welcome');
  const [selected, setSelected] = useState<Set<FeatureKey>>(
    new Set(DEFAULT_PREFERENCES.enabledFeatures)
  );
  const [name, setName] = useState('');

  const toggle = (key: FeatureKey) => {
    // 'notes' is always required
    if (key === 'notes') return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleFinish = () => {
    const enabledFeatures = Array.from(selected);
    const prefs: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      hasCompletedOnboarding: true,
      enabledFeatures,
      // gate finance-related CRM submodule
      enabledCrmModules: enabledFeatures.includes('finance')
        ? DEFAULT_PREFERENCES.enabledCrmModules
        : DEFAULT_PREFERENCES.enabledCrmModules.filter((m) => m !== 'finance'),
    };
    onComplete(prefs);
  };

  /* ── WELCOME STEP ── */
  if (step === 'welcome') {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-gradient-to-br from-amber-50 via-white to-purple-50 dark:from-neutral-950 dark:via-neutral-900 dark:to-purple-950 p-4">
        <div className="max-w-md w-full text-center space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-400 to-purple-500 shadow-2xl text-4xl">
            ✨
          </div>
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Welcome to OmniNotes
            </h1>
            <p className="mt-2 text-slate-500 dark:text-slate-400 text-base leading-relaxed">
              Your all-in-one workspace. Let's personalise it for you.
            </p>
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide text-left">
              What's your name? (optional)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              className="w-full px-4 py-3 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-neutral-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm"
            />
          </div>
          <button
            onClick={() => setStep('features')}
            className="w-full flex items-center justify-center gap-2 py-3 px-6 bg-gradient-to-r from-amber-500 to-purple-600 hover:from-amber-600 hover:to-purple-700 text-white font-bold rounded-xl text-sm shadow-lg transition active:scale-[0.98] touch-manipulation"
          >
            <span>Let's get started</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  /* ── FEATURES STEP ── */
  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-gradient-to-br from-amber-50 via-white to-purple-50 dark:from-neutral-950 dark:via-neutral-900 dark:to-purple-950 p-4 overflow-y-auto">
      <div className="max-w-2xl w-full mx-auto py-8 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-400">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center gap-2 text-purple-600 dark:text-purple-400 text-xs font-semibold uppercase tracking-widest">
            <Sparkles className="w-3.5 h-3.5" />
            Step 2 of 2
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            {name ? `Hey ${name}! ` : ''}What do you need?
          </h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm mx-auto">
            Pick the tools you want to use. You can always add more later in Settings.
          </p>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ALL_FEATURES.map((feature) => {
            const isOn = selected.has(feature.key);
            const isLocked = feature.key === 'notes'; // Notes always on
            return (
              <button
                key={feature.key}
                onClick={() => toggle(feature.key)}
                disabled={isLocked}
                className={`relative flex items-start gap-4 p-4 rounded-2xl border-2 text-left transition-all duration-200 touch-manipulation active:scale-[0.98] ${
                  isOn
                    ? 'border-purple-400 bg-purple-50 dark:bg-purple-950/40 shadow-sm'
                    : 'border-black/10 dark:border-white/10 bg-white dark:bg-neutral-800/60 hover:border-purple-200 dark:hover:border-purple-800'
                } ${isLocked ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
              >
                {/* Emoji */}
                <span className="text-3xl shrink-0 leading-none mt-0.5">{feature.emoji}</span>

                {/* Text */}
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                    {feature.label}
                    {isLocked && (
                      <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded-full font-medium">
                        Always on
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {feature.description}
                  </p>
                </div>

                {/* Check mark */}
                <div
                  className={`shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                    isOn
                      ? 'border-purple-500 bg-purple-500'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {isOn && <Check className="w-3 h-3 text-white" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Note about finance */}
        {!selected.has('finance') && (
          <p className="text-xs text-slate-400 dark:text-slate-500 text-center">
            💡 Finance & budget tools are off. You can enable them later in{' '}
            <strong>Settings → Manage Features</strong>.
          </p>
        )}

        {/* CTA */}
        <button
          onClick={handleFinish}
          className="w-full flex items-center justify-center gap-2 py-3.5 px-6 bg-gradient-to-r from-amber-500 to-purple-600 hover:from-amber-600 hover:to-purple-700 text-white font-bold rounded-xl text-sm shadow-lg transition active:scale-[0.98] touch-manipulation"
        >
          <span>Open OmniNotes</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <p className="text-center text-xs text-slate-400">
          Selected {selected.size} of {ALL_FEATURES.length} features
        </p>
      </div>
    </div>
  );
};
