import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  Moon,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type {
  Attachment,
  ChatMessage,
  ChatMode,
  Conversation,
  UserSettings,
  WebSource,
} from './types/chat';
import { Sidebar } from './components/Sidebar';
import { MessageItem } from './components/MessageItem';
import { ChatComposer } from './components/ChatComposer';
import { WelcomeScreen } from './components/WelcomeScreen';
import { SettingsModal } from './components/SettingsModal';

const STORAGE_CONVS_KEY = 'novachat_conversations_v1';
const STORAGE_SETTINGS_KEY = 'novachat_settings_v1';
const STORAGE_THEME_KEY = 'novachat_theme';

const DEFAULT_SETTINGS: UserSettings = {
  responseStyle: 'detailed',
  customInstructions: '',
  theme: 'dark',
};

function applyThemeToDom(theme: 'dark' | 'light'): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  } catch {
    // Ignore storage quota errors
  }
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CONVS_KEY);
      return raw ? (JSON.parse(raw) as Conversation[]) : [];
    } catch {
      return [];
    }
  });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState<UserSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024;
    }
    return true;
  });
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [input, setInput] = useState('');
  const [mode, setMode] = useState<ChatMode>('chat');
  const [webSearch, setWebSearch] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [streamingConvId, setStreamingConvId] = useState<string | null>(null);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dragCounterRef = useRef(0);

  // Sync theme to <html>
  useEffect(() => {
    applyThemeToDom(settings.theme);
  }, [settings.theme]);

  // Mirror conversations & settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONVS_KEY, JSON.stringify(conversations));
    } catch {
      // Ignore storage quota errors
    }
  }, [conversations]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Load persisted data from backend on mount
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const [convRes, setRes] = await Promise.all([
          fetch('/api/conversations'),
          fetch('/api/settings'),
        ]);
        if (convRes.ok && !cancelled) {
          const data = (await convRes.json()) as { conversations?: Conversation[] };
          if (Array.isArray(data.conversations) && data.conversations.length > 0) {
            setConversations(data.conversations);
            setActiveId((prev) => prev ?? data.conversations![0].id);
          }
        }
        if (setRes.ok && !cancelled) {
          const data = (await setRes.json()) as { settings?: UserSettings };
          if (data.settings) {
            setSettings(data.settings);
          }
        }
      } catch {
        // Retain local cache if backend hydration fails briefly
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  // Auto-scroll smoothly when messages grow
  const messageCount = activeConversation?.messages.length ?? 0;
  const lastContentLen =
    activeConversation?.messages[activeConversation.messages.length - 1]?.content.length ?? 0;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeId, messageCount, lastContentLen]);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setStreamingConvId(null);
    setStreamingMsgId(null);
  }, []);

  const handleNewChat = useCallback(() => {
    stopGeneration();
    setActiveId(null);
    setInput('');
    setAttachments([]);
    setUploadError(null);
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }, [stopGeneration]);

  // Keyboard shortcut: Cmd/Ctrl + Shift + O for New Chat
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewChat]);

  const handleUploadFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploadError(null);
    setIsUploading(true);

    try {
      const formData = new FormData();
      for (const file of files.slice(0, 5)) {
        formData.append('files', file);
      }
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { attachments?: Attachment[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to upload file.');
      }
      if (data.attachments) {
        setAttachments((prev) => [...prev, ...data.attachments!]);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setIsUploading(false);
    }
  }, []);

  const streamAssistantReply = useCallback(
    async (
      convId: string,
      historyMessages: ChatMessage[],
      options: {
        mode: ChatMode;
        webSearch: boolean;
        regenerateVariant?: boolean;
      },
    ) => {
      stopGeneration();

      const assistantMsgId = makeId();
      const placeholderMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'model',
        content: '',
        createdAt: Date.now(),
        mode: options.mode,
        webSearchUsed: options.webSearch,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? { ...c, updatedAt: Date.now(), messages: [...historyMessages, placeholderMsg] }
            : c,
        ),
      );

      setStreamingConvId(convId);
      setStreamingMsgId(assistantMsgId);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      let accumulatedText = '';
      let accumulatedSources: WebSource[] = [];

      try {
        const response = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            conversationId: convId,
            messages: historyMessages,
            mode: options.mode,
            webSearch: options.webSearch,
            regenerateVariant: Boolean(options.regenerateVariant),
            assistantMessageId: assistantMsgId,
          }),
        });

        if (!response.ok || !response.body) {
          let errMsg = `Request failed (${response.status})`;
          try {
            const parsed = (await response.json()) as { error?: string };
            if (parsed.error) errMsg = parsed.error;
          } catch {
            // Keep HTTP status error
          }
          throw new Error(errMsg);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const processEventBlock = (block: string) => {
          const lines = block.split('\n');
          let eventType = 'message';
          const dataLines: string[] = [];

          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (dataLines.length === 0) return;
          const payload = JSON.parse(dataLines.join('\n')) as {
            text?: string;
            sources?: WebSource[];
            title?: string;
            message?: string | ChatMessage | null;
          };

          if (eventType === 'delta' && typeof payload.text === 'string') {
            accumulatedText += payload.text;
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== convId) return c;
                return {
                  ...c,
                  updatedAt: Date.now(),
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, content: accumulatedText } : m,
                  ),
                };
              }),
            );
          } else if (eventType === 'sources' && Array.isArray(payload.sources)) {
            accumulatedSources = payload.sources;
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== convId) return c;
                return {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, sources: accumulatedSources } : m,
                  ),
                };
              }),
            );
          } else if (eventType === 'title' && typeof payload.title === 'string') {
            const newTitle = payload.title;
            setConversations((prev) =>
              prev.map((c) => (c.id === convId ? { ...c, title: newTitle } : c)),
            );
          } else if (eventType === 'error') {
            const errText =
              typeof payload.message === 'string'
                ? payload.message
                : 'Gemini failed to respond.';
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== convId) return c;
                return {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, error: errText } : m,
                  ),
                };
              }),
            );
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            if (block.trim()) {
              processEventBlock(block);
            }
          }
        }

        if (buffer.trim()) {
          processEventBlock(buffer);
        }
      } catch (err) {
        if (controller.signal.aborted) {
          // Persist partial response if user stopped mid-stream
          if (accumulatedText.trim()) {
            const partialAssistant: ChatMessage = {
              id: assistantMsgId,
              role: 'model',
              content: accumulatedText,
              createdAt: Date.now(),
              sources: accumulatedSources.length > 0 ? accumulatedSources : undefined,
              mode: options.mode,
              webSearchUsed: options.webSearch,
            };
            fetch(`/api/conversations/${convId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                messages: [...historyMessages, partialAssistant],
              }),
            }).catch(() => {});
          } else {
            // Remove empty typing placeholder if aborted before any token arrived
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId ? { ...c, messages: historyMessages } : c,
              ),
            );
          }
        } else {
          const msg = err instanceof Error ? err.message : 'Unexpected streaming error.';
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== convId) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, error: msg } : m,
                ),
              };
            }),
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setStreamingConvId(null);
        setStreamingMsgId(null);
      }
    },
    [stopGeneration],
  );

  const sendMessage = useCallback(
    async (
      customText?: string,
      overrideMode?: ChatMode,
      overrideWebSearch?: boolean,
    ) => {
      const textToSend = (customText ?? input).trim();
      const filesToSend = customText ? [] : attachments;
      const activeMode = overrideMode ?? mode;
      const activeWebSearch = overrideWebSearch ?? webSearch;

      if (!textToSend && filesToSend.length === 0) return;

      const userMsg: ChatMessage = {
        id: makeId(),
        role: 'user',
        content: textToSend,
        createdAt: Date.now(),
        attachments: filesToSend.length > 0 ? filesToSend : undefined,
      };

      if (!customText) {
        setInput('');
        setAttachments([]);
      }

      let targetConvId = activeId;
      let nextHistory: ChatMessage[] = [];

      if (!targetConvId) {
        const newId = makeId();
        const now = Date.now();
        const provisionalTitle = textToSend
          ? textToSend.slice(0, 48)
          : filesToSend[0]?.name || 'New Chat';
        const newConv: Conversation = {
          id: newId,
          title: 'New Chat',
          createdAt: now,
          updatedAt: now,
          messages: [userMsg],
        };
        if (!provisionalTitle) {
          newConv.title = 'New Chat';
        }
        targetConvId = newId;
        nextHistory = [userMsg];
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(newId);
      } else {
        const existing = conversations.find((c) => c.id === targetConvId);
        nextHistory = [...(existing?.messages ?? []), userMsg];
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? { ...c, updatedAt: Date.now(), messages: nextHistory }
              : c,
          ),
        );
      }

      await streamAssistantReply(targetConvId, nextHistory, {
        mode: activeMode,
        webSearch: activeWebSearch,
      });
    },
    [activeId, attachments, conversations, input, mode, streamAssistantReply, webSearch],
  );

  const handleEditUserMessage = useCallback(
    async (messageId: string, newContent: string) => {
      if (!activeConversation) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const updatedUserMsg: ChatMessage = {
        ...activeConversation.messages[idx],
        content: newContent,
      };
      const truncatedHistory = [
        ...activeConversation.messages.slice(0, idx),
        updatedUserMsg,
      ];

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, updatedAt: Date.now(), messages: truncatedHistory }
            : c,
        ),
      );

      await streamAssistantReply(activeConversation.id, truncatedHistory, {
        mode,
        webSearch,
      });
    },
    [activeConversation, mode, streamAssistantReply, webSearch],
  );

  const handleDeleteMessage = useCallback(
    async (messageId: string) => {
      if (!activeConversation) return;
      const nextMessages = activeConversation.messages.filter((m) => m.id !== messageId);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? { ...c, updatedAt: Date.now(), messages: nextMessages }
            : c,
        ),
      );
      await fetch(`/api/conversations/${activeConversation.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages }),
      }).catch(() => {});
    },
    [activeConversation],
  );

  const handleRegenerate = useCallback(
    async (assistantMessageId: string) => {
      if (!activeConversation) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === assistantMessageId);
      if (idx === -1) return;

      const targetMsg = activeConversation.messages[idx];
      const historyBefore = activeConversation.messages.slice(0, idx);
      if (historyBefore.length === 0) return;

      await streamAssistantReply(activeConversation.id, historyBefore, {
        mode: targetMsg.mode ?? mode,
        webSearch: targetMsg.webSearchUsed ?? webSearch,
        regenerateVariant: true,
      });
    },
    [activeConversation, mode, streamAssistantReply, webSearch],
  );

  const handleRenameConversation = useCallback(async (id: string, title: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title, updatedAt: Date.now() } : c)),
    );
    await fetch(`/api/conversations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    }).catch(() => {});
  }, []);

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      if (streamingConvId === id) {
        stopGeneration();
      }
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (activeId === id) {
          setActiveId(next[0]?.id ?? null);
        }
        return next;
      });
      await fetch(`/api/conversations/${id}`, { method: 'DELETE' }).catch(() => {});
    },
    [activeId, stopGeneration, streamingConvId],
  );

  const handleSaveSettings = useCallback(async (next: UserSettings) => {
    setSettings(next);
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    if (res.ok) {
      const data = (await res.json()) as { settings?: UserSettings };
      if (data.settings) setSettings(data.settings);
    }
  }, []);

  const handleToggleTheme = useCallback(() => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    handleSaveSettings({ ...settings, theme: nextTheme });
  }, [handleSaveSettings, settings]);

  const handleClearAllConversations = useCallback(async () => {
    stopGeneration();
    setConversations([]);
    setActiveId(null);
    await fetch('/api/conversations', { method: 'DELETE' }).catch(() => {});
  }, [stopGeneration]);

  const lastAssistantId = useMemo(() => {
    if (!activeConversation) return null;
    for (let i = activeConversation.messages.length - 1; i >= 0; i -= 1) {
      if (activeConversation.messages[i].role === 'model') {
        return activeConversation.messages[i].id;
      }
    }
    return null;
  }, [activeConversation]);

  return (
    <div
      className="relative flex h-dvh w-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0D11] dark:text-slate-100"
      onDragEnter={(e) => {
        e.preventDefault();
        dragCounterRef.current += 1;
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        dragCounterRef.current -= 1;
        if (dragCounterRef.current <= 0) {
          dragCounterRef.current = 0;
          setIsDragging(false);
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragCounterRef.current = 0;
        setIsDragging(false);
        if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
          handleUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Drag-and-drop overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/50 bg-white px-8 py-6 text-center shadow-xl dark:bg-[#141821]">
            <Upload className="h-8 w-8 text-emerald-500" />
            <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Drop files to attach
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports PDF, DOCX, TXT, code files, and images
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Sidebar */}
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        isOpen={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        onToggleCollapse={() => setSidebarOpen((v) => !v)}
        onSelectConversation={(id) => setActiveId(id)}
        onNewChat={handleNewChat}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        theme={settings.theme}
        onToggleTheme={handleToggleTheme}
        settings={settings}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-slate-50/90 px-3.5 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B0D11]/90 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white shrink-0"
                title="Open sidebar"
                aria-label="Open sidebar"
              >
                <PanelLeftOpen className="hidden h-4 w-4 lg:block" />
                <Menu className="h-4 w-4 lg:hidden" />
              </button>
            )}
            {sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white lg:hidden shrink-0"
                aria-label="Close sidebar"
              >
                <Menu className="h-4 w-4" />
              </button>
            )}

            <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              NovaChat
            </span>
            {activeConversation && (
              <>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  /
                </span>
                <span className="max-w-[200px] truncate text-sm text-slate-500 dark:text-slate-400 sm:max-w-md">
                  {activeConversation.title}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-[#141821] dark:text-slate-200 dark:hover:bg-[#1B202C] whitespace-nowrap lg:hidden"
            >
              <Plus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>New</span>
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white"
              title={settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle theme"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-white"
              title="Personalization & Settings"
              aria-label="Personalization and settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Chat Viewport */}
        <main
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto px-3.5 py-6 sm:px-6"
        >
          {!activeConversation || activeConversation.messages.length === 0 ? (
            <WelcomeScreen
              onSelectStarter={(prompt, starterMode, starterSearch) => {
                setMode(starterMode);
                if (typeof starterSearch === 'boolean') {
                  setWebSearch(starterSearch);
                }
                sendMessage(prompt, starterMode, starterSearch ?? false);
              }}
            />
          ) : (
            <div className="mx-auto max-w-3xl space-y-7 pb-4">
              {activeConversation.messages.map((msg) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  isStreaming={
                    streamingConvId === activeConversation.id && streamingMsgId === msg.id
                  }
                  isLastAssistant={msg.id === lastAssistantId}
                  onCopy={() => {}}
                  onEditUserMessage={handleEditUserMessage}
                  onDeleteMessage={handleDeleteMessage}
                  onRegenerate={handleRegenerate}
                  onPreviewImage={(url, name) => setPreviewImage({ url, name })}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </main>

        {/* Fixed Bottom Composer */}
        <ChatComposer
          input={input}
          onChangeInput={setInput}
          attachments={attachments}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          onUploadFiles={handleUploadFiles}
          isUploading={isUploading}
          isStreaming={streamingConvId !== null}
          mode={mode}
          onChangeMode={setMode}
          webSearch={webSearch}
          onToggleWebSearch={() => setWebSearch((v) => !v)}
          onSend={() => sendMessage()}
          onStop={stopGeneration}
          uploadError={uploadError}
          onClearUploadError={() => setUploadError(null)}
        />
      </div>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        onClearAllConversations={handleClearAllConversations}
        conversationCount={conversations.length}
      />

      {/* Image Lightbox Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setPreviewImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label={previewImage.name}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-slate-700 bg-[#12161F]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs text-slate-200">
              <span className="truncate font-medium">{previewImage.name}</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close image preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewImage.url}
              alt={previewImage.name}
              referrerPolicy="no-referrer"
              className="max-h-[82vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
