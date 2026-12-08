import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  MessageSquare,
  Moon,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation, ThemeMode, UserSettings } from '../types/chat';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  isOpen: boolean;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  settings: UserSettings;
  onOpenSettings: () => void;
}

function groupConversationsByDate(list: Conversation[]): Array<{
  label: string;
  items: Conversation[];
}> {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 24 * 60 * 60 * 1000;
  const startOfYesterday = startOfToday - oneDay;
  const startOfSevenDays = startOfToday - 7 * oneDay;

  const groups: Record<string, Conversation[]> = {
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    Older: [],
  };

  for (const conv of list) {
    if (conv.updatedAt >= startOfToday) {
      groups.Today.push(conv);
    } else if (conv.updatedAt >= startOfYesterday) {
      groups.Yesterday.push(conv);
    } else if (conv.updatedAt >= startOfSevenDays) {
      groups['Previous 7 Days'].push(conv);
    } else {
      groups.Older.push(conv);
    }
  }

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
}

export function Sidebar({
  conversations,
  activeId,
  isOpen,
  onCloseMobile,
  onToggleCollapse,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  theme,
  onToggleTheme,
  settings,
  onOpenSettings,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const editInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      if (conv.title.toLowerCase().includes(q)) return true;
      return conv.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [conversations, searchQuery]);

  const grouped = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations],
  );

  const commitRename = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const styleLabels: Record<UserSettings['responseStyle'], string> = {
    concise: 'Concise',
    detailed: 'Detailed',
    professional: 'Professional',
    casual: 'Casual',
  };

  return (
    <>
      {/* Mobile / Tablet backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-full w-[276px] flex-col border-r border-slate-200 bg-slate-100/95 transition-transform duration-200 ease-out dark:border-slate-800/90 dark:bg-[#101319] lg:static lg:z-auto ${
          isOpen
            ? 'translate-x-0'
            : '-translate-x-full lg:hidden'
        }`}
        aria-label="Conversation history"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
          <button
            type="button"
            onClick={onNewChat}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-[#171B24] dark:text-slate-100 dark:hover:bg-[#1E2330] whitespace-nowrap"
          >
            <Plus className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleCollapse();
              onCloseMobile();
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-transparent text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100 shrink-0"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>

        {/* Search input */}
        <div className="px-3.5 pb-3">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search conversations"
              className="w-full rounded-lg border border-slate-200 bg-white/80 py-2 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500/60 focus:outline-none dark:border-slate-800 dark:bg-[#151922] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Conversations list */}
        <div className="flex-1 overflow-y-auto px-2.5 pb-3">
          {grouped.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {searchQuery ? 'No matching conversations found.' : 'No saved chats yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {grouped.map((group) => (
                <div key={group.label}>
                  <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-500">
                    {group.label}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((conv) => {
                      const isActive = conv.id === activeId;
                      const isEditing = editingId === conv.id;

                      return (
                        <div
                          key={conv.id}
                          className={`group relative flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                            isActive
                              ? 'bg-slate-200/80 text-slate-950 dark:bg-[#1C212C] dark:text-white'
                              : 'text-slate-700 hover:bg-slate-200/50 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#171B24] dark:hover:text-white'
                          }`}
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />

                          {isEditing ? (
                            <div className="flex flex-1 items-center gap-1">
                              <input
                                ref={editInputRef}
                                type="text"
                                value={editingTitle}
                                onChange={(e) => setEditingTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    commitRename(conv.id);
                                  } else if (e.key === 'Escape') {
                                    setEditingId(null);
                                  }
                                }}
                                onBlur={() => commitRename(conv.id)}
                                className="w-full rounded border border-emerald-500/60 bg-white px-1.5 py-0.5 text-xs text-slate-900 focus:outline-none dark:bg-[#0B0D11] dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => commitRename(conv.id)}
                                className="rounded p-1 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                                aria-label="Confirm rename"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectConversation(conv.id);
                                  onCloseMobile();
                                }}
                                className="flex-1 truncate text-left text-[13px] font-medium leading-snug"
                                title={conv.title}
                              >
                                {conv.title}
                              </button>

                              <div
                                className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                                  isActive
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingId(conv.id);
                                    setEditingTitle(conv.title);
                                  }}
                                  className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-300/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700/60 dark:hover:text-white"
                                  title="Rename conversation"
                                  aria-label="Rename conversation"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteConversation(conv.id);
                                  }}
                                  className="rounded p-1 text-slate-500 transition-colors hover:bg-red-500/15 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                                  title="Delete conversation"
                                  aria-label="Delete conversation"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="border-t border-slate-200 p-3 dark:border-slate-800/90 space-y-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/70 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#171B24] dark:hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
              <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/70 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#171B24] dark:hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <Settings className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>Settings</span>
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {styleLabels[settings.responseStyle]}
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}
