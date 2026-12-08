import fs from 'node:fs/promises';
import path from 'node:path';
import type { Conversation, UserSettings } from '../src/types/chat.ts';

interface StoreData {
  conversations: Conversation[];
  settings: UserSettings;
}

const DEFAULT_SETTINGS: UserSettings = {
  responseStyle: 'detailed',
  customInstructions: '',
  theme: 'dark',
};

const DATA_DIR = path.resolve(process.cwd(), '.data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

let writeQueue: Promise<void> = Promise.resolve();
let memoryCache: StoreData | null = null;

async function ensureDirs(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

export function getUploadsDir(): string {
  return UPLOADS_DIR;
}

export function resolveSafeUploadPath(storageKey: string): string | null {
  if (!/^[a-zA-Z0-9._-]+$/.test(storageKey)) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, storageKey);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

async function readStoreFromDisk(): Promise<StoreData> {
  await ensureDirs();
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
    };
  } catch {
    return {
      conversations: [],
      settings: { ...DEFAULT_SETTINGS },
    };
  }
}

async function getStore(): Promise<StoreData> {
  if (!memoryCache) {
    memoryCache = await readStoreFromDisk();
  }
  return memoryCache;
}

async function persistStore(data: StoreData): Promise<void> {
  memoryCache = data;
  writeQueue = writeQueue.then(async () => {
    await ensureDirs();
    const tmpFile = path.resolve(DATA_DIR, `store.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`);
    await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmpFile, STORE_FILE);
  });
  await writeQueue;
}

export async function listConversations(): Promise<Conversation[]> {
  const store = await getStore();
  return [...store.conversations].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getConversation(id: string): Promise<Conversation | undefined> {
  const store = await getStore();
  return store.conversations.find((c) => c.id === id);
}

export async function upsertConversation(conversation: Conversation): Promise<Conversation> {
  const store = await getStore();
  const idx = store.conversations.findIndex((c) => c.id === conversation.id);
  const nextConversations = [...store.conversations];
  if (idx >= 0) {
    nextConversations[idx] = conversation;
  } else {
    nextConversations.unshift(conversation);
  }
  await persistStore({
    ...store,
    conversations: nextConversations,
  });
  return conversation;
}

export async function deleteConversation(id: string): Promise<boolean> {
  const store = await getStore();
  const target = store.conversations.find((c) => c.id === id);
  if (!target) {
    return false;
  }
  const nextConversations = store.conversations.filter((c) => c.id !== id);
  await persistStore({
    ...store,
    conversations: nextConversations,
  });

  // Clean up unreferenced upload files
  const stillReferenced = new Set<string>();
  for (const conv of nextConversations) {
    for (const msg of conv.messages) {
      for (const att of msg.attachments ?? []) {
        if (att.storageKey) {
          stillReferenced.add(att.storageKey);
        }
      }
    }
  }
  for (const msg of target.messages) {
    for (const att of msg.attachments ?? []) {
      if (att.storageKey && !stillReferenced.has(att.storageKey)) {
        const safePath = resolveSafeUploadPath(att.storageKey);
        if (safePath) {
          await fs.unlink(safePath).catch(() => {});
        }
      }
    }
  }
  return true;
}

export async function clearAllConversations(): Promise<void> {
  const store = await getStore();
  await persistStore({
    ...store,
    conversations: [],
  });
  try {
    const entries = await fs.readdir(UPLOADS_DIR);
    await Promise.all(
      entries.map((entry) => {
        const safePath = resolveSafeUploadPath(entry);
        return safePath ? fs.unlink(safePath).catch(() => {}) : Promise.resolve();
      }),
    );
  } catch {
    // Ignore directory read errors
  }
}

export async function getSettings(): Promise<UserSettings> {
  const store = await getStore();
  return store.settings;
}

export async function updateSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
  const store = await getStore();
  const nextSettings: UserSettings = {
    responseStyle:
      partial.responseStyle && ['concise', 'detailed', 'professional', 'casual'].includes(partial.responseStyle)
        ? partial.responseStyle
        : store.settings.responseStyle,
    customInstructions:
      typeof partial.customInstructions === 'string'
        ? partial.customInstructions.slice(0, 4000)
        : store.settings.customInstructions,
    theme:
      partial.theme && ['dark', 'light'].includes(partial.theme)
        ? partial.theme
        : store.settings.theme,
  };
  await persistStore({
    ...store,
    settings: nextSettings,
  });
  return nextSettings;
}
