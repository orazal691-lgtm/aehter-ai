export interface StoredGuestMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelId?: string | null;
  provider?: string | null;
  attachments?: { id: string; originalName: string; mimeType: string; sizeBytes: number }[];
  createdAt: string;
}

export interface StoredGuestChat {
  key: string;
  batchId: string;
  title: string;
  modelId: string;
  messages: StoredGuestMessage[];
  updatedAt: string;
}

const MULTI_STORAGE_KEY = 'eather-guest-chats-v1';
const LEGACY_STORAGE_KEY = 'eather-guest-chat-v1';
const MAX_SAVED_GUEST_CHATS = 15;
const MAX_MESSAGES_PER_SAVED_CHAT = 80;

export function createGuestConversationKey(): string {
  return `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeThread(raw: unknown): StoredGuestChat | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<StoredGuestChat>;
  if (!Array.isArray(candidate.messages) || candidate.messages.length === 0) return null;
  const cleanMessages = candidate.messages.filter(
    (m): m is StoredGuestMessage =>
      Boolean(m) &&
      (m.role === 'user' || m.role === 'assistant') &&
      typeof m.content === 'string' &&
      m.content.trim().length > 0
  );
  if (cleanMessages.length === 0) return null;
  const key =
    typeof candidate.key === 'string' && candidate.key.trim().length >= 4
      ? candidate.key
      : typeof candidate.batchId === 'string' && candidate.batchId.trim().length >= 4
      ? candidate.batchId
      : createGuestConversationKey();
  const firstUser = cleanMessages.find((m) => m.role === 'user');
  return {
    key,
    batchId: typeof candidate.batchId === 'string' && candidate.batchId.trim() ? candidate.batchId : key,
    title:
      typeof candidate.title === 'string' && candidate.title.trim()
        ? candidate.title.trim().slice(0, 60)
        : (firstUser?.content || 'Guest Chat').replace(/\s+/g, ' ').slice(0, 60),
    modelId: typeof candidate.modelId === 'string' && candidate.modelId ? candidate.modelId : 'eather-smart',
    messages: cleanMessages.slice(-MAX_MESSAGES_PER_SAVED_CHAT),
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

export function loadGuestChats(): StoredGuestChat[] {
  if (typeof window === 'undefined') return [];
  try {
    const rawMulti = window.localStorage.getItem(MULTI_STORAGE_KEY);
    if (rawMulti) {
      const parsed = JSON.parse(rawMulti);
      if (Array.isArray(parsed)) {
        return parsed
          .map(normalizeThread)
          .filter((item): item is StoredGuestChat => Boolean(item))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .slice(0, MAX_SAVED_GUEST_CHATS);
      }
    }

    // Backwards-compatible migration from legacy single-chat storage key
    const rawLegacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawLegacy) {
      const single = normalizeThread(JSON.parse(rawLegacy));
      if (single) {
        window.localStorage.setItem(MULTI_STORAGE_KEY, JSON.stringify([single]));
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        return [single];
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function loadGuestChat(): StoredGuestChat | null {
  return loadGuestChats()[0] || null;
}

export function saveGuestChatThread(
  key: string,
  messages: StoredGuestMessage[],
  modelId: string
): StoredGuestChat | null {
  if (typeof window === 'undefined') return null;
  try {
    const clean = messages.filter((m) => m.content && m.content.trim().length > 0);
    const existing = loadGuestChats();
    if (clean.length === 0) {
      return null;
    }

    const firstUser = clean.find((m) => m.role === 'user');
    const thread: StoredGuestChat = {
      key,
      batchId: key,
      title: (firstUser?.content || 'Guest Chat').replace(/\s+/g, ' ').slice(0, 60),
      modelId,
      messages: clean.slice(-MAX_MESSAGES_PER_SAVED_CHAT),
      updatedAt: new Date().toISOString(),
    };

    const next = [thread, ...existing.filter((item) => item.key !== key)].slice(0, MAX_SAVED_GUEST_CHATS);
    window.localStorage.setItem(MULTI_STORAGE_KEY, JSON.stringify(next));
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    return thread;
  } catch {
    return null;
  }
}

export function deleteGuestChatThread(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const remaining = loadGuestChats().filter((item) => item.key !== key);
    if (remaining.length === 0) {
      window.localStorage.removeItem(MULTI_STORAGE_KEY);
    } else {
      window.localStorage.setItem(MULTI_STORAGE_KEY, JSON.stringify(remaining));
    }
  } catch {
    // ignore
  }
}

export function clearAllGuestChats(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MULTI_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function clearGuestChat(): void {
  clearAllGuestChats();
}
