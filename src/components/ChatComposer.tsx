import React, { useEffect, useRef } from 'react';
import {
  ArrowUp,
  BookOpen,
  Code2,
  FileText,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { Attachment, ChatMode } from '../types/chat';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';

interface ChatComposerProps {
  input: string;
  onChangeInput: (value: string) => void;
  attachments: Attachment[];
  onRemoveAttachment: (id: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  isUploading: boolean;
  isStreaming: boolean;
  mode: ChatMode;
  onChangeMode: (mode: ChatMode) => void;
  webSearch: boolean;
  onToggleWebSearch: () => void;
  onSend: () => void;
  onStop: () => void;
  uploadError: string | null;
  onClearUploadError: () => void;
}

const MODE_OPTIONS: Array<{
  id: ChatMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
}> = [
  {
    id: 'chat',
    label: 'General',
    icon: MessageSquare,
    placeholder: 'Message NovaChat...',
  },
  {
    id: 'code',
    label: 'Code',
    icon: Code2,
    placeholder: 'Paste code, describe a bug, or ask for an implementation...',
  },
  {
    id: 'study',
    label: 'Study',
    icon: BookOpen,
    placeholder: 'Ask a topic to learn step by step...',
  },
  {
    id: 'summarize',
    label: 'Summarize',
    icon: Sparkles,
    placeholder: 'Paste long text or attach a PDF/DOCX to summarize...',
  },
];

export function ChatComposer({
  input,
  onChangeInput,
  attachments,
  onRemoveAttachment,
  onUploadFiles,
  isUploading,
  isStreaming,
  mode,
  onChangeMode,
  webSearch,
  onToggleWebSearch,
  onSend,
  onStop,
  uploadError,
  onClearUploadError,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    isSupported: voiceSupported,
    isListening,
    interimText,
    error: voiceError,
    clearError: clearVoiceError,
    startListening,
    stopListening,
  } = useSpeechRecognition((finalTranscript) => {
    const prefix = input && !input.endsWith(' ') && !input.endsWith('\n') ? ' ' : '';
    onChangeInput(`${input}${prefix}${finalTranscript}`);
  });

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input, interimText]);

  const activeMode = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];
  const canSend =
    !isStreaming && !isUploading && (Boolean(input.trim()) || attachments.length > 0);

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.files;
    if (items && items.length > 0) {
      e.preventDefault();
      onUploadFiles(items);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStreaming) {
      onStop();
      return;
    }
    if (canSend) {
      if (isListening) stopListening();
      onSend();
    }
  };

  return (
    <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/95 px-3 pt-2.5 pb-3.5 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B0D11]/95 sm:px-6 sm:pb-5">
      <div className="mx-auto max-w-3xl">
        {(uploadError || voiceError) && (
          <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            <span>{uploadError || voiceError}</span>
            <button
              type="button"
              onClick={() => {
                onClearUploadError();
                clearVoiceError();
              }}
              className="rounded p-0.5 hover:bg-red-500/10"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Mode selector + Web Search toggle */}
        <div className="mb-2 flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
          <div
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#131720]"
            role="tablist"
            aria-label="Assistant mode"
          >
            {MODE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const active = mode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeMode(option.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleWebSearch}
            aria-pressed={webSearch}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              webSearch
                ? 'border-emerald-600/40 bg-emerald-500/15 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-[#131720] dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Web Search</span>
          </button>
        </div>

        {/* Main composer surface */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-300/90 bg-white shadow-sm transition-colors focus-within:border-emerald-600/60 dark:border-slate-800 dark:bg-[#141821] dark:focus-within:border-emerald-500/50"
        >
          {/* Attachment preview strip */}
          {(attachments.length > 0 || isUploading) && (
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 px-3.5 py-2.5 dark:border-slate-800/80">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="group relative flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 pr-2 text-xs text-slate-700 dark:border-slate-700/80 dark:bg-[#1B202C] dark:text-slate-200"
                >
                  {att.kind === 'image' && att.url ? (
                    <img
                      src={att.url}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-l-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-9 items-center justify-center rounded-l-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <FileText className="h-4 w-4" />
                    </div>
                  )}
                  <span className="max-w-[140px] truncate font-medium">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-white"
                    aria-label={`Remove ${att.name}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              {isUploading && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#1B202C] dark:text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                  <span>Processing file...</span>
                </div>
              )}
            </div>
          )}

          {/* Textarea */}
          <div className="px-3.5 pt-3 pb-1">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => onChangeInput(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (canSend) {
                    if (isListening) stopListening();
                    onSend();
                  }
                }
              }}
              rows={1}
              placeholder={
                isListening
                  ? interimText || 'Listening... speak your prompt'
                  : activeMode.placeholder
              }
              aria-label="Message input"
              className="max-h-[200px] min-h-[28px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {isListening && interimText && (
              <p className="mt-1 text-xs italic text-emerald-600 dark:text-emerald-400">
                Hearing: {interimText}
              </p>
            )}
          </div>

          {/* Action toolbar */}
          <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
            <div className="flex items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.txt,.md,.csv,.json,.docx,.ts,.tsx,.js,.jsx,.py,.html,.css,.yml,.yaml,.xml,.log,image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onUploadFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100 whitespace-nowrap"
                title="Attach PDF, DOCX, TXT, code, or image files"
              >
                <Paperclip className="h-4 w-4" />
                <span className="hidden sm:inline">Attach</span>
              </button>

              <button
                type="button"
                onClick={() => (isListening ? stopListening() : startListening())}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isListening
                    ? 'bg-red-500/15 text-red-600 hover:bg-red-500/20 dark:text-red-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100'
                }`}
                title={
                  voiceSupported
                    ? isListening
                      ? 'Stop voice input'
                      : 'Voice input'
                    : 'Voice input requires a supported browser'
                }
              >
                {isListening ? (
                  <>
                    <MicOff className="h-4 w-4" />
                    <span>Listening</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    <span className="hidden sm:inline">Voice</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden text-[11px] text-slate-400 dark:text-slate-500 sm:inline">
                Enter to send · Shift+Enter for new line
              </span>

              {isStreaming ? (
                <button
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
                  aria-label="Send message"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
