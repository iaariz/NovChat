import React, { useEffect, useState } from 'react';
import { Check, Moon, Sun, Trash2, X } from 'lucide-react';
import type { ResponseStyle, ThemeMode, UserSettings } from '../types/chat';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: UserSettings;
  onSaveSettings: (next: UserSettings) => Promise<void>;
  onClearAllConversations: () => Promise<void>;
  conversationCount: number;
}

const RESPONSE_STYLES: Array<{
  id: ResponseStyle;
  title: string;
  description: string;
}> = [
  {
    id: 'concise',
    title: 'Concise',
    description: 'Direct, high-signal answers with minimal filler.',
  },
  {
    id: 'detailed',
    title: 'Detailed',
    description: 'Comprehensive explanations with examples and context.',
  },
  {
    id: 'professional',
    title: 'Professional',
    description: 'Structured, formal tone suited for work deliverables.',
  },
  {
    id: 'casual',
    title: 'Casual',
    description: 'Warm, approachable, and conversational explanations.',
  },
];

export function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  onClearAllConversations,
  conversationCount,
}: SettingsModalProps) {
  const [style, setStyle] = useState<ResponseStyle>(settings.responseStyle);
  const [customInstructions, setCustomInstructions] = useState(settings.customInstructions);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStyle(settings.responseStyle);
      setCustomInstructions(settings.customInstructions);
      setTheme(settings.theme);
      setConfirmClear(false);
    }
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSaveSettings({
        responseStyle: style,
        customInstructions,
        theme,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-[#12161F]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2
              id="settings-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Personalization & Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Customize how NovaChat responds and looks across conversations.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="max-h-[78vh] overflow-y-auto p-6 space-y-6">
          {/* Theme preference */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Appearance
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
                  theme === 'dark'
                    ? 'border-emerald-600/60 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/60 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#171C27] dark:text-slate-300 dark:hover:bg-[#1D2330]'
                }`}
              >
                <Moon className="h-4 w-4" />
                <span>Dark Theme</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
                  theme === 'light'
                    ? 'border-emerald-600/60 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/60 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#171C27] dark:text-slate-300 dark:hover:bg-[#1D2330]'
                }`}
              >
                <Sun className="h-4 w-4" />
                <span>Light Theme</span>
              </button>
            </div>
          </div>

          {/* Response Style */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Response Style
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {RESPONSE_STYLES.map((item) => {
                const active = style === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStyle(item.id)}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-emerald-600/60 bg-emerald-500/10 dark:border-emerald-500/60'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#171C27] dark:hover:bg-[#1D2330]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <span>{item.title}</span>
                      {active && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Instructions */}
          <div>
            <label
              htmlFor="custom-instructions"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Custom Instructions
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Tell NovaChat about your role, preferred tech stack, or formatting preferences.
            </p>
            <textarea
              id="custom-instructions"
              rows={4}
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="e.g., I am a full-stack TypeScript engineer. Prefer practical examples over theory and include edge-case checks."
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500/60 focus:outline-none dark:border-slate-800 dark:bg-[#171C27] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          {/* Data management */}
          <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Chat History ({conversationCount})
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Permanently remove all saved conversations.
              </div>
            </div>

            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAllConversations();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500"
                >
                  Confirm Delete All
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={conversationCount === 0}
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-40 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
