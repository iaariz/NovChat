import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatMode } from '../types/chat';
import { MarkdownRenderer } from './MarkdownRenderer';

interface MessageItemProps {
  message: ChatMessage;
  isStreaming: boolean;
  isLastAssistant: boolean;
  onCopy: (content: string) => void;
  onEditUserMessage: (id: string, newContent: string) => void;
  onDeleteMessage: (id: string) => void;
  onRegenerate: (assistantMessageId: string) => void;
  onPreviewImage: (url: string, name: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const MODE_LABELS: Record<ChatMode, string> = {
  chat: 'Assistant',
  code: 'Code Assistant',
  study: 'Study Mode',
  summarize: 'Summary',
};

export function MessageItem({
  message,
  isStreaming,
  isLastAssistant,
  onCopy,
  onEditUserMessage,
  onDeleteMessage,
  onRegenerate,
  onPreviewImage,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const editRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (isEditing && editRef.current) {
      editRef.current.focus();
      editRef.current.style.height = 'auto';
      editRef.current.style.height = `${editRef.current.scrollHeight}px`;
    }
  }, [isEditing]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      onCopy(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSaveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed && (!message.attachments || message.attachments.length === 0)) {
      return;
    }
    setIsEditing(false);
    onEditUserMessage(message.id, trimmed);
  };

  if (message.role === 'user') {
    return (
      <div className="group flex flex-col items-end gap-1.5">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-2 sm:max-w-[75%]">
            {message.attachments.map((att) =>
              att.kind === 'image' && att.url ? (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onPreviewImage(att.url!, att.name)}
                  className="group/img relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-[#171B24]"
                >
                  <img
                    src={att.url}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="h-32 w-40 object-cover transition-transform duration-200 group-hover/img:scale-[1.03]"
                  />
                </button>
              ) : (
                <div
                  key={att.id}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-[#161A23] dark:text-slate-200"
                >
                  <FileText className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="min-w-0">
                    <div className="max-w-[180px] truncate font-medium">{att.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {att.kind.toUpperCase()} · {formatFileSize(att.size)}
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
        )}

        {isEditing ? (
          <div className="w-full max-w-[88%] rounded-2xl border border-slate-300 bg-white p-3 dark:border-slate-700 dark:bg-[#171C26] sm:max-w-[76%]">
            <textarea
              ref={editRef}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${e.target.scrollHeight}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSaveEdit();
                } else if (e.key === 'Escape') {
                  setIsEditing(false);
                  setDraft(message.content);
                }
              }}
              rows={2}
              className="w-full resize-none bg-transparent text-sm leading-relaxed text-slate-900 focus:outline-none dark:text-slate-100"
            />
            <div className="mt-2.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setDraft(message.content);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save & Send</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {message.content.trim() && (
              <div className="max-w-[85%] rounded-2xl border border-slate-200 bg-slate-200/75 px-4 py-2.5 text-[15px] leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-[#1B202B] dark:text-slate-100 sm:max-w-[75%]">
                <p className="whitespace-pre-wrap break-words">{message.content}</p>
              </div>
            )}

            <div className="flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                onClick={() => {
                  setDraft(message.content);
                  setIsEditing(true);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                title="Edit message"
              >
                <Pencil className="h-3 w-3" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                title="Copy message"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onDeleteMessage(message.id)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-red-500/10 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                title="Delete message"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete</span>
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // Assistant (model) message
  const modeLabel = message.mode && message.mode !== 'chat' ? MODE_LABELS[message.mode] : null;
  const showTypingIndicator = isStreaming && !message.content.trim() && !message.error;

  return (
    <div className="group flex items-start gap-3.5 sm:gap-4">
      <div
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white font-display text-xs font-bold text-emerald-600 dark:border-slate-800 dark:bg-[#151A24] dark:text-emerald-400"
        aria-hidden="true"
      >
        N
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {/* Unboxed metadata header */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-200">NovaChat</span>
          {modeLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{modeLabel}</span>
            </>
          )}
          {message.webSearchUsed && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Globe className="h-3 w-3" />
                <span>Web Search</span>
              </span>
            </>
          )}
        </div>

        {showTypingIndicator ? (
          <div className="flex items-center gap-2.5 py-2 text-sm text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-1" aria-label="Generating response">
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span className="typing-dot h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </div>
            <span className="text-xs">
              {message.webSearchUsed ? 'Searching the web & composing...' : 'Thinking...'}
            </span>
          </div>
        ) : (
          <>
            {message.content.trim() && <MarkdownRenderer content={message.content} />}

            {message.error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50/90 px-3.5 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-1">
                  <p className="font-medium">Unable to complete response</p>
                  <p className="text-xs opacity-90">{message.error}</p>
                </div>
              </div>
            )}

            {/* Web search sources */}
            {message.sources && message.sources.length > 0 && (
              <div className="pt-2">
                <div className="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Sources
                </div>
                <div className="flex flex-wrap gap-2">
                  {message.sources.map((src) => {
                    let host = '';
                    try {
                      host = new URL(src.uri).hostname.replace(/^www\./, '');
                    } catch {
                      host = src.uri;
                    }
                    return (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-[260px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 transition-colors hover:border-emerald-500/50 hover:text-emerald-700 dark:border-slate-800 dark:bg-[#141821] dark:text-slate-300 dark:hover:border-emerald-500/40 dark:hover:text-emerald-300"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                        <span className="truncate font-medium">{src.title}</span>
                        <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
                          {host}
                        </span>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Response actions */}
            {!isStreaming && (
              <div className="flex flex-wrap items-center gap-1 pt-1">
                {message.content.trim() && (
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                )}

                {isLastAssistant && (
                  <button
                    type="button"
                    onClick={() => onRegenerate(message.id)}
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Regenerate</span>
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
