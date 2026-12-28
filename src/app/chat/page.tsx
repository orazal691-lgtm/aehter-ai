'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Send,
  Square,
  Paperclip,
  Mic,
  MicOff,
  Globe,
  Telescope,
  EyeOff,
  ChevronDown,
  Lock,
  Sparkles,
  Copy,
  Check,
  RotateCcw,
  Pencil,
  Volume2,
  VolumeX,
  Share2,
  Pin,
  Archive,
  X,
  ExternalLink,
  FileText,
  Loader2,
  Bot,
  AlertTriangle,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { EatherOrb3D } from '@/components/EatherOrb3D';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';
import { formatBytes } from '@/lib/utils';
import {
  GUEST_ACCEPT_ATTR,
  GUEST_FREE_CONVERSATION_LIMIT,
  GUEST_LIMIT_INVITE,
  GUEST_LIMIT_MESSAGE,
  validateGuestFileUpload,
} from '@/lib/guest-file-rules';
import {
  clearAllGuestChats,
  createGuestConversationKey,
  loadGuestChats,
  saveGuestChatThread,
  type StoredGuestChat,
} from '@/lib/guest-chat-storage';

interface ModelInfo {
  id: string;
  name: string;
  tagline: string;
  description: string;
  capabilities: string[];
  speedRating: string;
  features: string[];
  minPlan: string;
  unlocked: boolean;
  connected: boolean;
  provider: string | null;
}

interface Citation {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

interface AttachmentMeta {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelId?: string | null;
  provider?: string | null;
  fallbackUsed?: boolean;
  isError?: boolean;
  retryPrompt?: string;
  retryFileIds?: string[];
  errorAttempts?: Array<{ provider: string; model: string; status: number | null; reason: string; detail: string }>;
  citations?: Citation[];
  attachments?: AttachmentMeta[];
  createdAt: string;
}

interface AssistantSummary {
  id: string;
  name: string;
  description: string;
  modelId: string;
  starterPrompts: string;
}

const QUICK_STARTERS = [
  { title: 'Explain quantum computing', prompt: 'Explain quantum computing intuitively, then show a qubit state mathematically with LaTeX.' },
  { title: 'Build a React glass card', prompt: 'Write a sleek responsive React + Tailwind liquid glass pricing card component.' },
  { title: 'Analyze a business plan', prompt: 'Create a comparison table evaluating SaaS growth strategies across acquisition channels.' },
  { title: 'Study quiz generator', prompt: 'Teach me Newton’s laws step-by-step and finish with 3 quick practice questions.' },
];

function ChatContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authLoading, integrations, toast } = useApp();

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = useState('eather-smart');
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  const [conversationId, setConversationId] = useState<string | null>(searchParams.get('c'));
  const [conversationTitle, setConversationTitle] = useState('New Chat');
  const [pinned, setPinned] = useState(false);
  const [archived, setArchived] = useState(false);
  const [sharePermission, setSharePermission] = useState<'NONE' | 'VIEW' | 'CONTINUE'>('NONE');
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [temporary, setTemporary] = useState(false);
  const [webSearch, setWebSearch] = useState(false);
  const [deepResearch, setDeepResearch] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);
  const [uploading, setUploading] = useState(false);

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [assistantId, setAssistantId] = useState<string | null>(searchParams.get('assistantId'));
  const [assistantInfo, setAssistantInfo] = useState<AssistantSummary | null>(null);

  const [guestConversationsUsed, setGuestConversationsUsed] = useState(0);
  const [guestLimitReached, setGuestLimitReached] = useState(false);
  const [guestThreads, setGuestThreads] = useState<StoredGuestChat[]>([]);
  const [activeGuestKey, setActiveGuestKey] = useState<string>(() => createGuestConversationKey());

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const migratingRef = useRef(false);
  const guestHydratedRef = useRef(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const loadGuestStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/guest/status', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        const used = typeof d.conversationsUsed === 'number' ? d.conversationsUsed : d.used || 0;
        setGuestConversationsUsed(used);
        setGuestLimitReached(Boolean(d.limitReached));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      loadGuestStatus();
      if (!guestHydratedRef.current) {
        guestHydratedRef.current = true;
        const savedThreads = loadGuestChats();
        setGuestThreads(savedThreads);
        if (savedThreads.length > 0) {
          const latest = savedThreads[0];
          setActiveGuestKey(latest.key);
          setMessages(
            latest.messages.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              modelId: m.modelId,
              provider: m.provider,
              attachments: m.attachments,
              createdAt: m.createdAt,
            }))
          );
          if (latest.modelId) setSelectedModel(latest.modelId);
        }
      }
      return;
    }

    setGuestLimitReached(false);

    // Automatically migrate ALL saved guest conversations into the newly signed-in account (idempotent)
    if (!migratingRef.current) {
      const savedThreads = loadGuestChats();
      if (savedThreads.length > 0) {
        migratingRef.current = true;
        fetch('/api/guest/migrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            conversations: savedThreads.map((saved) => ({
              key: saved.key,
              batchId: saved.batchId,
              title: saved.title,
              modelId: saved.modelId,
              messages: saved.messages.map((m) => ({
                role: m.role,
                content: m.content,
                modelId: m.modelId || null,
                createdAt: m.createdAt,
                attachments: m.attachments,
              })),
            })),
          }),
        })
          .then(async (res) => {
            if (!res.ok) return;
            const d = await res.json();
            clearAllGuestChats();
            setGuestThreads([]);
            if (!d.alreadyMigrated && d.migratedCount > 0) {
              const count = d.conversationsMigrated || 1;
              toast(
                `Transferred ${count} guest conversation${count === 1 ? '' : 's'} (${d.migratedCount} messages) to your account!`,
                'success'
              );
            }
            if (d.conversationId && !conversationId) {
              setConversationId(d.conversationId);
              router.replace(`/chat?c=${d.conversationId}`, { scroll: false });
            }
            setRefreshKey((k) => k + 1);
          })
          .finally(() => {
            migratingRef.current = false;
          });
      }
    }
  }, [authLoading, user, loadGuestStatus, conversationId, router, toast]);

  // Persist active guest conversation thread so multiple chats survive refreshes & /auth OAuth redirects
  useEffect(() => {
    if (authLoading || user || streaming || !guestHydratedRef.current) return;
    const valid = messages.filter((m) => !m.isError && m.content.trim().length > 0);
    if (valid.length === 0) return;
    const saved = saveGuestChatThread(
      activeGuestKey,
      valid.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        modelId: m.modelId,
        provider: m.provider,
        attachments: m.attachments,
        createdAt: m.createdAt,
      })),
      selectedModel
    );
    if (saved) {
      setGuestThreads(loadGuestChats());
    }
  }, [authLoading, user, streaming, messages, selectedModel, activeGuestKey]);

  useEffect(() => {
    fetch('/api/models', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setModels(d.models || []);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    const cid = searchParams.get('c');
    const aid = searchParams.get('assistantId');
    if (cid !== conversationId && cid) setConversationId(cid);
    if (aid) {
      setAssistantId(aid);
      fetch(`/api/assistants/${aid}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.assistant) {
            setAssistantInfo(d.assistant);
            if (d.assistant.modelId) setSelectedModel(d.assistant.modelId);
          }
        })
        .catch(() => {});
    }
  }, [searchParams]);

  const loadConversation = useCallback(async (id: string | null) => {
    if (!id) {
      setMessages([]);
      setConversationTitle('New Chat');
      setPinned(false);
      setArchived(false);
      setSharePermission('NONE');
      setShareToken(null);
      return;
    }
    try {
      const res = await fetch(`/api/conversations/${id}`);
      if (!res.ok) return;
      const data = await res.json();
      const c = data.conversation;
      setConversationTitle(c.title);
      setTitleDraft(c.title);
      setSelectedModel(c.modelId || 'eather-smart');
      setPinned(Boolean(c.pinned));
      setArchived(Boolean(c.archived));
      setSharePermission(c.sharePermission || 'NONE');
      setShareToken(c.shareToken || null);
      setMessages(
        (c.messages || []).map(
          (m: {
            id: string;
            role: 'user' | 'assistant';
            content: string;
            modelId?: string;
            citationsJson?: string | null;
            attachmentsJson?: string | null;
            createdAt: string;
          }) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            modelId: m.modelId,
            citations: m.citationsJson ? JSON.parse(m.citationsJson) : [],
            attachments: m.attachmentsJson ? JSON.parse(m.attachmentsJson) : [],
            createdAt: m.createdAt,
          })
        )
      );
    } catch {
      toast('Could not load conversation', 'error');
    }
  }, [toast]);

  useEffect(() => {
    if (authLoading) return;
    if (user && conversationId) {
      loadConversation(conversationId);
    } else if (user && !conversationId) {
      loadConversation(null);
    }
  }, [authLoading, user, conversationId, loadConversation]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const activeModel = models.find((m) => m.id === selectedModel);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (!user) {
          const check = validateGuestFileUpload(file.name, file.type);
          if (!check.allowed) {
            toast(check.reason || 'Only document files are allowed without logging in.', 'error');
            continue;
          }
        }
        const fd = new FormData();
        fd.append('file', file);
        if (user && conversationId) fd.append('conversationId', conversationId);
        const res = await fetch('/api/files', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) {
          toast(data.error || 'File upload failed', 'error');
        } else {
          setAttachments((prev) => [...prev, data.file]);
          toast(`Attached ${data.file.originalName}`, 'success');
        }
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const isExistingGuestThread = guestThreads.some((t) => t.key === activeGuestKey);
  const guestBlockedForComposer = !user && guestLimitReached && !isExistingGuestThread;

  const startNewGuestConversation = useCallback(() => {
    if (guestLimitReached) {
      toast(`${GUEST_LIMIT_MESSAGE}. Sign in to start more conversations.`, 'info');
      return;
    }
    setActiveGuestKey(createGuestConversationKey());
    setMessages([]);
    setAttachments([]);
    setInput('');
  }, [guestLimitReached, toast]);

  const selectGuestThread = useCallback((thread: StoredGuestChat) => {
    setActiveGuestKey(thread.key);
    setSelectedModel(thread.modelId || 'eather-smart');
    setMessages(
      thread.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        modelId: m.modelId,
        provider: m.provider,
        attachments: m.attachments,
        createdAt: m.createdAt,
      }))
    );
    setAttachments([]);
  }, []);

  const sendMessage = async (opts?: {
    overrideText?: string;
    regenerate?: boolean;
    editMessageId?: string;
    retryMessageId?: string;
    retryFileIds?: string[];
  }) => {
    if (guestBlockedForComposer) {
      toast(GUEST_LIMIT_MESSAGE, 'error');
      return;
    }
    const promptText = (opts?.overrideText ?? input).trim();
    if (!promptText || streaming || inFlightRef.current) return;

    inFlightRef.current = true;
    const currentAttachments = [...attachments];
    const effectiveFileIds =
      opts?.retryFileIds ?? currentAttachments.map((a) => a.id);

    if (!opts?.overrideText) setInput('');
    if (!opts?.retryFileIds) setAttachments([]);
    setEditingMessageId(null);

    const priorGuestHistory = !user
      ? messages
          .filter((m) => m.content && !m.isError)
          .slice(-30)
          .map((m) => ({ role: m.role, content: m.content }))
      : undefined;

    const isRetry = Boolean(opts?.retryMessageId);
    const tempAssistantId = isRetry ? opts!.retryMessageId! : `temp-a-${Date.now()}`;
    const tempUserId = `temp-u-${Date.now()}`;

    if (isRetry) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempAssistantId
            ? { ...m, content: '', isError: false, errorAttempts: undefined, fallbackUsed: false, provider: null }
            : m
        )
      );
    } else if (opts?.regenerate) {
      setMessages((prev) => {
        const copy = [...prev];
        if (copy.length && copy[copy.length - 1].role === 'assistant') copy.pop();
        return [
          ...copy,
          { id: tempAssistantId, role: 'assistant', content: '', modelId: selectedModel, createdAt: new Date().toISOString() },
        ];
      });
    } else if (opts?.editMessageId) {
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === opts.editMessageId);
        const base = idx >= 0 ? prev.slice(0, idx) : prev;
        return [
          ...base,
          { id: tempUserId, role: 'user', content: promptText, createdAt: new Date().toISOString() },
          { id: tempAssistantId, role: 'assistant', content: '', modelId: selectedModel, createdAt: new Date().toISOString() },
        ];
      });
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: tempUserId,
          role: 'user',
          content: promptText,
          attachments: currentAttachments,
          createdAt: new Date().toISOString(),
        },
        {
          id: tempAssistantId,
          role: 'assistant',
          content: '',
          modelId: selectedModel,
          createdAt: new Date().toISOString(),
        },
      ]);
    }

    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: user ? conversationId : null,
          message: promptText,
          modelId: selectedModel,
          assistantId: user ? assistantId : null,
          temporary: user ? temporary : true,
          webSearch: user ? webSearch : false,
          deepResearch: user ? deepResearch : false,
          fileIds: effectiveFileIds,
          regenerate: user ? Boolean(opts?.regenerate || isRetry) : false,
          editMessageId: user ? opts?.editMessageId : null,
          guestConversationKey: !user ? activeGuestKey : null,
          guestHistory:
            !user && isRetry && priorGuestHistory?.length
              ? priorGuestHistory.slice(0, -1)
              : priorGuestHistory,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({ error: 'Request failed. Please try again.' }));
        if (errData.code === 'DUPLICATE_REQUEST') {
          if (!isRetry) {
            setMessages((prev) =>
              prev.filter((m) => m.id !== tempAssistantId && m.id !== tempUserId)
            );
          }
          toast('Your message is already being processed.', 'info');
          return;
        }
        if (errData.code === 'GUEST_LIMIT_REACHED') {
          setGuestConversationsUsed(GUEST_FREE_CONVERSATION_LIMIT);
          setGuestLimitReached(true);
          setMessages((prev) =>
            prev.filter((m) => m.id !== tempAssistantId && m.id !== tempUserId)
          );
          toast(GUEST_LIMIT_MESSAGE, 'error');
          return;
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId
              ? {
                  ...m,
                  isError: true,
                  content: errData.error || 'We could not generate a response right now. Please try again.',
                  retryPrompt: promptText,
                  retryFileIds: effectiveFileIds,
                }
              : m
          )
        );
        if (!user) loadGuestStatus();
        toast(errData.error || 'Chat request failed', 'error');
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const ev of events) {
          const line = ev.trim();
          if (!line.startsWith('data:')) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim());
            if (payload.type === 'meta') {
              if (user && !temporary && payload.conversationId && !conversationId) {
                setConversationId(payload.conversationId);
                setConversationTitle(promptText.slice(0, 60));
                router.replace(`/chat?c=${payload.conversationId}`, { scroll: false });
              }
              if (typeof payload.guestConversationsUsed === 'number') {
                setGuestConversationsUsed(payload.guestConversationsUsed);
              } else if (typeof payload.guestUsed === 'number') {
                setGuestConversationsUsed(payload.guestUsed);
              }
              if (payload.searchWarning) {
                toast(payload.searchWarning, 'info');
              }
              if (payload.citations?.length) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempAssistantId ? { ...m, citations: payload.citations } : m
                  )
                );
              }
              if (payload.userMessageId) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempUserId ? { ...m, id: payload.userMessageId } : m
                  )
                );
              }
            } else if (payload.type === 'provider') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? {
                        ...m,
                        provider: payload.provider,
                        fallbackUsed: Boolean(payload.fallbackUsed),
                      }
                    : m
                )
              );
            } else if (payload.type === 'delta' && payload.text) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId ? { ...m, content: m.content + payload.text } : m
                )
              );
            } else if (payload.type === 'done') {
              if (payload.assistantMessageId) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === tempAssistantId
                      ? { ...m, id: payload.assistantMessageId, provider: payload.provider || m.provider }
                      : m
                  )
                );
              }
              if (payload.guest) {
                if (typeof payload.guestConversationsUsed === 'number') {
                  setGuestConversationsUsed(payload.guestConversationsUsed);
                } else if (typeof payload.guestUsed === 'number') {
                  setGuestConversationsUsed(payload.guestUsed);
                }
                if (payload.limitReached) setGuestLimitReached(true);
              } else {
                setRefreshKey((k) => k + 1);
              }
            } else if (payload.type === 'error') {
              if (payload.code === 'GUEST_LIMIT_REACHED') {
                setGuestConversationsUsed(GUEST_FREE_CONVERSATION_LIMIT);
                setGuestLimitReached(true);
                toast(GUEST_LIMIT_MESSAGE, 'error');
              }
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? {
                        ...m,
                        isError: !m.content,
                        content: m.content
                          ? `${m.content}\n\n> **Notice:** ${payload.error}`
                          : payload.error || 'We could not generate a response right now.',
                        retryPrompt: promptText,
                        retryFileIds: effectiveFileIds,
                        errorAttempts: Array.isArray(payload.attempts) ? payload.attempts : undefined,
                      }
                    : m
                )
              );
              if (!user) loadGuestStatus();
            }
          } catch {
            // ignore partial SSE chunk
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId && !m.content
              ? {
                  ...m,
                  isError: true,
                  content: 'Connection was interrupted. Your message is saved — click Retry to send it again.',
                  retryPrompt: promptText,
                  retryFileIds: effectiveFileIds,
                }
              : m
          )
        );
        toast('Connection interrupted', 'error');
      }
    } finally {
      inFlightRef.current = false;
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const stopGenerating = () => {
    abortRef.current?.abort();
    inFlightRef.current = false;
    setStreaming(false);
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      toast('Speech recognition is not supported in this browser. Try Chrome or Edge.', 'error');
      return;
    }
    const recognition = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      onerror: () => void;
      start: () => void;
      stop: () => void;
    };
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript || '';
      if (text) setInput((prev) => (prev ? `${prev} ${text}` : text));
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      toast('Microphone permission denied or unavailable.', 'error');
    };
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const toggleSpeak = (msgId: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[#*`]/g, '').slice(0, 4000));
    utter.onend = () => setSpeakingId(null);
    setSpeakingId(msgId);
    window.speechSynthesis.speak(utter);
  };

  const handleRenameSave = async () => {
    if (!conversationId || !titleDraft.trim()) {
      setEditingTitle(false);
      return;
    }
    await fetch(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: titleDraft.trim() }),
    });
    setConversationTitle(titleDraft.trim());
    setEditingTitle(false);
    setRefreshKey((k) => k + 1);
  };

  const updateShare = async (perm: 'NONE' | 'VIEW' | 'CONTINUE') => {
    if (!conversationId) return;
    const res = await fetch(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sharePermission: perm }),
    });
    if (res.ok) {
      const d = await res.json();
      setSharePermission(d.conversation.sharePermission);
      setShareToken(d.conversation.shareToken);
      toast(perm === 'NONE' ? 'Share link revoked' : 'Share link updated', 'success');
    }
  };

  return (
    <AppShell
      activeConversationId={conversationId}
      onSelectConversation={(id) => {
        setConversationId(id);
        setAssistantId(null);
        setAssistantInfo(null);
        if (!id && !user) {
          startNewGuestConversation();
        }
        if (id) router.replace(`/chat?c=${id}`);
      }}
      conversationsRefreshKey={refreshKey}
    >
      <div className="h-full flex flex-col max-w-5xl mx-auto w-full">
        {/* Top Chat Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-glass)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {/* Model Selector */}
            <div className="relative">
              <button
                onClick={() => setModelMenuOpen((v) => !v)}
                className="btn-glass rounded-xl px-3 py-1.5 text-xs sm:text-sm font-semibold flex items-center gap-2"
              >
                <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                <span>{activeModel?.name || 'Eather Smart'}</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </button>

              {modelMenuOpen && (
                <div className="absolute left-0 top-11 z-40 w-[330px] sm:w-[390px] liquid-glass-strong rounded-2xl border border-purple-500/30 p-2 shadow-2xl space-y-1 max-h-[70vh] overflow-y-auto">
                  <div className="px-3 py-1.5 text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold">
                    Select EATHER AI Model
                  </div>
                  {models.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        if (!m.unlocked) {
                          toast(`${m.name} requires the ${m.minPlan} plan.`, 'info');
                          return;
                        }
                        setSelectedModel(m.id);
                        setModelMenuOpen(false);
                      }}
                      className={`w-full text-left rounded-xl p-3 transition border ${
                        selectedModel === m.id
                          ? 'bg-gradient-to-r from-purple-600/22 to-cyan-500/18 border-cyan-400/40'
                          : 'border-transparent hover:bg-white/8'
                      } ${!m.unlocked ? 'opacity-65' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-semibold text-sm flex items-center gap-1.5">
                          {m.name}
                          {!m.unlocked && <Lock className="h-3 w-3 text-amber-400" />}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-cyan-300">
                            {m.speedRating}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                              m.minPlan === 'FREE'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-purple-500/20 text-purple-300'
                            }`}
                          >
                            {m.minPlan}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                        {m.description}
                      </p>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {m.capabilities.slice(0, 3).map((cap) => (
                          <span
                            key={cap}
                            className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/5 border border-[var(--border-glass)] text-[var(--text-muted)]"
                          >
                            {cap}
                          </span>
                        ))}
                        <span
                          className={`text-[10px] ml-auto ${
                            m.connected ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {m.connected ? `Live (${m.provider})` : 'API setup needed'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {conversationId && !temporary && (
              editingTitle ? (
                <input
                  autoFocus
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={handleRenameSave}
                  onKeyDown={(e) => e.key === 'Enter' && handleRenameSave()}
                  className="input-eather rounded-lg px-2 py-1 text-xs max-w-[180px]"
                />
              ) : (
                <button
                  onClick={() => {
                    setTitleDraft(conversationTitle);
                    setEditingTitle(true);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate max-w-[200px]"
                  title="Click to rename conversation"
                >
                  <span className="truncate">{conversationTitle}</span>
                  <Pencil className="h-3 w-3 opacity-60 shrink-0" />
                </button>
              )
            )}

            {assistantInfo && (
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] bg-purple-500/18 border border-purple-400/30 text-purple-200">
                <Bot className="h-3 w-3" /> {assistantInfo.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setTemporary((v) => !v);
                if (!temporary) {
                  setConversationId(null);
                  setMessages([]);
                }
              }}
              className={`rounded-xl px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 border transition ${
                temporary
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                  : 'btn-glass text-[var(--text-secondary)]'
              }`}
              title="Temporary Chat (not saved to database)"
            >
              <EyeOff className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Temp</span>
            </button>

            {conversationId && !temporary && (
              <>
                <button
                  onClick={async () => {
                    await fetch(`/api/conversations/${conversationId}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ pinned: !pinned }),
                    });
                    setPinned((v) => !v);
                    setRefreshKey((k) => k + 1);
                  }}
                  className={`btn-glass p-2 rounded-xl ${pinned ? 'text-cyan-400' : ''}`}
                  title={pinned ? 'Unpin conversation' : 'Pin conversation'}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={async () => {
                    await fetch(`/api/conversations/${conversationId}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ archived: !archived }),
                    });
                    setArchived((v) => !v);
                    setRefreshKey((k) => k + 1);
                    toast(archived ? 'Restored from archive' : 'Conversation archived', 'info');
                  }}
                  className="btn-glass p-2 rounded-xl"
                  title="Archive"
                >
                  <Archive className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setShareModalOpen(true)}
                  className="btn-glass p-2 rounded-xl"
                  title="Share conversation"
                >
                  <Share2 className="h-3.5 w-3.5 text-purple-400" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Guest Free Quota / Limit Reached Banner */}
        {!authLoading && !user && (
          <div className="mx-4 mt-3 space-y-2">
            {guestLimitReached ? (
              <div className="rounded-2xl p-4 bg-rose-500/12 border border-rose-400/45 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 max-w-2xl">
                  <div className="text-sm font-bold text-rose-200">{GUEST_LIMIT_MESSAGE}</div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {GUEST_LIMIT_INVITE}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link href="/auth?mode=register" className="btn-eather rounded-xl px-4 py-2 text-xs font-semibold">
                    Create Free Account
                  </Link>
                  <Link href="/auth" className="btn-glass rounded-xl px-3.5 py-2 text-xs font-semibold">
                    Sign In
                  </Link>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl px-4 py-2.5 liquid-glass border border-cyan-400/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">
                  Guest Mode ·{' '}
                  <strong className="text-cyan-300">
                    {Math.max(0, GUEST_FREE_CONVERSATION_LIMIT - guestConversationsUsed)} / {GUEST_FREE_CONVERSATION_LIMIT}
                  </strong>{' '}
                  free conversations left · Multiple messages per chat · Document files only
                </span>
                <div className="flex items-center gap-3">
                  {messages.length > 0 && (
                    <button
                      onClick={startNewGuestConversation}
                      className="text-purple-300 font-semibold hover:underline"
                    >
                      + New Chat
                    </button>
                  )}
                  <Link href="/auth" className="text-cyan-400 font-semibold hover:underline">
                    Sign In →
                  </Link>
                </div>
              </div>
            )}

            {guestThreads.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] shrink-0 mr-1">
                  Your Chats ({guestThreads.length}):
                </span>
                {guestThreads.map((thread) => (
                  <button
                    key={thread.key}
                    onClick={() => selectGuestThread(thread)}
                    className={`shrink-0 max-w-[180px] truncate rounded-full px-3 py-1 text-[11px] border transition ${
                      activeGuestKey === thread.key
                        ? 'bg-gradient-to-r from-purple-600/30 to-cyan-500/25 border-cyan-400/50 text-white font-medium'
                        : 'liquid-glass border-[var(--border-glass)] text-[var(--text-secondary)] hover:border-cyan-400/35'
                    }`}
                    title={thread.title}
                  >
                    {thread.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {integrations && !integrations.llm.configured && (
          <div className="mx-4 mt-3">
            <IntegrationBanner
              configured={false}
              label="AI Language Model"
              envHint={integrations.llm.envHint}
            />
          </div>
        )}

        {/* Messages Stream Area */}
        <div className="flex-1 overflow-y-auto px-4 py-6 space-y-5">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-6">
              <div className="relative">
                <EatherOrb3D size={190} />
              </div>
              <div className="space-y-2 max-w-lg">
                <h1 className="font-display text-2xl sm:text-3xl font-bold">
                  {temporary
                    ? 'Temporary Chat Mode'
                    : assistantInfo
                    ? assistantInfo.name
                    : 'How can EATHER AI help you?'}
                </h1>
                <p className="text-sm text-[var(--text-secondary)]">
                  {temporary
                    ? 'Messages in this mode are not stored in your conversation history.'
                    : assistantInfo
                    ? assistantInfo.description
                    : !user
                    ? `Start up to ${GUEST_FREE_CONVERSATION_LIMIT} separate free conversations without signing in, with multiple messages in each chat. Sign in later to keep them all and unlock images or PPT files.`
                    : 'Ask anything, upload PDFs/DOCX/Excel/images, search the live web, or switch to a specialized Eather model.'}
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
                {QUICK_STARTERS.map((s) => (
                  <button
                    key={s.title}
                    onClick={() => sendMessage({ overrideText: s.prompt })}
                    className="liquid-glass rounded-2xl p-3.5 text-left hover:border-cyan-400/45 transition group"
                  >
                    <div className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-cyan-400 transition">
                      {s.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-1 line-clamp-2">
                      {s.prompt}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLast = idx === messages.length - 1;
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-3xl px-4 sm:px-5 py-3.5 ${
                      isUser
                        ? 'bg-gradient-to-br from-purple-600/35 via-blue-600/28 to-cyan-500/25 border border-purple-400/35 text-[var(--text-primary)]'
                        : 'liquid-glass border border-[var(--border-glass)] text-[var(--text-primary)]'
                    }`}
                  >
                    {/* Attachments */}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {msg.attachments.map((att) => (
                          <span
                            key={att.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] bg-black/25 border border-white/15"
                          >
                            <FileText className="h-3 w-3 text-cyan-400" />
                            <span>{att.originalName}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Edit mode */}
                    {editingMessageId === msg.id ? (
                      <div className="space-y-2 min-w-[260px]">
                        <textarea
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          rows={3}
                          className="input-eather w-full rounded-xl p-2.5 text-sm"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => setEditingMessageId(null)}
                            className="btn-glass rounded-lg px-3 py-1 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => sendMessage({ overrideText: editDraft, editMessageId: msg.id })}
                            className="btn-eather rounded-lg px-3 py-1 text-xs font-semibold"
                          >
                            Save &amp; Resend
                          </button>
                        </div>
                      </div>
                    ) : isUser ? (
                      <p className="text-[14.5px] whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : msg.isError ? (
                      <div className="space-y-3">
                        <div className="flex items-start gap-2.5 text-sm text-amber-200">
                          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                          <p className="leading-relaxed">{msg.content}</p>
                        </div>
                        {msg.errorAttempts && msg.errorAttempts.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {Array.from(new Set(msg.errorAttempts.map((a) => `${a.provider}${a.status ? ` ${a.status}` : ''}: ${a.detail}`))).map((label) => (
                              <span
                                key={label}
                                className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[var(--text-muted)]"
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                        )}
                        {msg.retryPrompt && !streaming && (
                          <button
                            onClick={() =>
                              sendMessage({
                                overrideText: msg.retryPrompt,
                                retryMessageId: msg.id,
                                retryFileIds: msg.retryFileIds,
                              })
                            }
                            className="btn-glass rounded-xl px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 text-cyan-300"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Retry Message
                          </button>
                        )}
                      </div>
                    ) : msg.content ? (
                      <MarkdownRenderer content={msg.content} />
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-cyan-400 py-1">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Thinking with {activeModel?.name || 'Eather Smart'}...</span>
                      </div>
                    )}

                    {/* Verified Web Citations */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-[var(--border-glass)] space-y-1.5">
                        <div className="text-[10px] uppercase tracking-widest text-cyan-400 font-semibold">
                          Verified Sources
                        </div>
                        <div className="grid sm:grid-cols-2 gap-1.5">
                          {msg.citations.map((c, i) => (
                            <a
                              key={c.url}
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-xl p-2 bg-white/5 hover:bg-white/10 border border-[var(--border-glass)] text-[11px] flex items-start gap-2 transition"
                            >
                              <span className="font-mono text-cyan-400 font-bold shrink-0">[{i + 1}]</span>
                              <div className="min-w-0 flex-1">
                                <div className="font-medium truncate">{c.title}</div>
                                <div className="text-[10px] text-[var(--text-muted)] truncate">{c.source}</div>
                              </div>
                              <ExternalLink className="h-3 w-3 shrink-0 opacity-60 mt-0.5" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Message footer actions & timestamp */}
                    <div className="mt-2 pt-1.5 flex items-center justify-between gap-3 text-[10px] text-[var(--text-muted)]">
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {msg.modelId ? ` • ${msg.modelId}` : ''}
                        {msg.provider ? ` • ${msg.provider}` : ''}
                        {msg.fallbackUsed ? ' (fallback)' : ''}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(msg.content).catch(() => {});
                            setCopiedId(msg.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="p-1 rounded hover:bg-white/10"
                          title="Copy"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {isUser && !streaming && !temporary && (
                          <button
                            onClick={() => {
                              setEditingMessageId(msg.id);
                              setEditDraft(msg.content);
                            }}
                            className="p-1 rounded hover:bg-white/10"
                            title="Edit & resend"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {!isUser && msg.content && (
                          <button
                            onClick={() => toggleSpeak(msg.id, msg.content)}
                            className="p-1 rounded hover:bg-white/10"
                            title={speakingId === msg.id ? 'Stop speaking' : 'Read aloud'}
                          >
                            {speakingId === msg.id ? (
                              <VolumeX className="h-3.5 w-3.5 text-cyan-400" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        {!isUser && isLast && !streaming && (
                          <button
                            onClick={() => {
                              const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                              if (lastUser) sendMessage({ overrideText: lastUser.content, regenerate: true });
                            }}
                            className="p-1 rounded hover:bg-white/10"
                            title="Regenerate response"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="px-4 pb-4 pt-2 shrink-0">
          {guestBlockedForComposer && (
            <div className="mb-2.5 text-center text-sm font-semibold text-rose-300">
              {GUEST_LIMIT_MESSAGE}
            </div>
          )}
          <div className={`liquid-glow-border rounded-3xl p-3 space-y-2.5 ${guestBlockedForComposer ? 'opacity-70' : ''}`}>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 px-1">
                {attachments.map((f) => (
                  <div
                    key={f.id}
                    className="inline-flex items-center gap-2 rounded-xl px-2.5 py-1 text-xs bg-purple-500/15 border border-purple-400/30"
                  >
                    <FileText className="h-3.5 w-3.5 text-cyan-400" />
                    <span className="max-w-[160px] truncate">{f.originalName}</span>
                    <span className="text-[10px] text-[var(--text-muted)]">{formatBytes(f.sizeBytes)}</span>
                    <button
                      onClick={() => setAttachments((p) => p.filter((a) => a.id !== f.id))}
                      className="hover:text-rose-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              value={input}
              disabled={guestBlockedForComposer}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              rows={2}
              placeholder={
                guestBlockedForComposer
                  ? `${GUEST_LIMIT_MESSAGE} — sign in to start a new chat`
                  : temporary
                  ? 'Message EATHER AI (not saved to history)...'
                  : 'Message EATHER AI... (Shift+Enter for new line)'
              }
              className="w-full resize-none bg-transparent outline-none text-sm px-2 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] max-h-44 disabled:cursor-not-allowed"
            />

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  accept={
                    user
                      ? '.pdf,.docx,.xlsx,.xls,.csv,.txt,.md,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.sql,.png,.jpg,.jpeg,.webp,.gif'
                      : GUEST_ACCEPT_ATTR
                  }
                  onChange={handleUploadFile}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading || guestBlockedForComposer}
                  className="btn-glass rounded-xl px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 disabled:opacity-45"
                  title={
                    user
                      ? 'Attach PDF, DOCX, Excel, CSV, code, or image'
                      : 'Upload document files only (PDF, DOCX, XLSX, CSV, TXT, code). Sign in for images or PPT files.'
                  }
                >
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Paperclip className="h-3.5 w-3.5 text-purple-400" />}
                  <span className="hidden sm:inline">{user ? 'Upload' : 'Upload File'}</span>
                </button>

                <button
                  onClick={() => {
                    if (!user) {
                      toast('Sign in to use live Web Search.', 'info');
                      return;
                    }
                    setWebSearch((v) => !v);
                  }}
                  className={`rounded-xl px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 border transition ${
                    webSearch && user
                      ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-300'
                      : 'btn-glass text-[var(--text-secondary)]'
                  } ${!user ? 'opacity-55' : ''}`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Web Search</span>
                </button>

                <button
                  onClick={() => {
                    if (!user) {
                      toast('Sign in to use Deep Research.', 'info');
                      return;
                    }
                    setDeepResearch((v) => !v);
                  }}
                  className={`rounded-xl px-2.5 py-1.5 text-xs inline-flex items-center gap-1.5 border transition ${
                    deepResearch && user
                      ? 'bg-purple-500/25 border-purple-400/45 text-purple-200'
                      : 'btn-glass text-[var(--text-secondary)]'
                  } ${!user ? 'opacity-55' : ''}`}
                >
                  <Telescope className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Deep Research</span>
                </button>

                <button
                  onClick={toggleVoiceInput}
                  disabled={guestBlockedForComposer}
                  className={`rounded-xl p-1.5 border transition disabled:opacity-45 ${
                    listening
                      ? 'bg-rose-500/25 border-rose-400 text-rose-300 animate-pulse'
                      : 'btn-glass text-[var(--text-secondary)]'
                  }`}
                  title={listening ? 'Stop listening' : 'Voice input (microphone)'}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              </div>

              {streaming ? (
                <button
                  onClick={stopGenerating}
                  className="rounded-xl px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center gap-1.5 transition"
                >
                  <Square className="h-3.5 w-3.5 fill-current" /> Stop
                </button>
              ) : (
                <button
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || guestBlockedForComposer}
                  className="btn-eather rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                >
                  <span>Send</span>
                  <Send className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {(webSearch || deepResearch) && integrations && !integrations.search.configured && (
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-300 justify-center">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Set TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY for live web citations.</span>
            </div>
          )}
        </div>
      </div>

      {/* Share Modal */}
      {shareModalOpen && conversationId && (
        <div
          className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div
            className="liquid-glass-strong max-w-md w-full rounded-3xl p-6 space-y-4 border border-purple-500/30"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Share Conversation</h3>
              <button onClick={() => setShareModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Control link access permissions for this conversation. You can revoke the link anytime.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['NONE', 'VIEW', 'CONTINUE'] as const).map((perm) => (
                <button
                  key={perm}
                  onClick={() => updateShare(perm)}
                  className={`rounded-xl py-2 text-xs font-semibold border transition ${
                    sharePermission === perm
                      ? 'bg-gradient-to-r from-purple-600 to-cyan-500 text-white border-transparent'
                      : 'btn-glass'
                  }`}
                >
                  {perm === 'NONE' ? 'Private' : perm === 'VIEW' ? 'View Only' : 'Allow Fork'}
                </button>
              ))}
            </div>
            {sharePermission !== 'NONE' && shareToken && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 rounded-xl bg-black/25 border border-[var(--border-glass)] px-3 py-2 text-xs">
                  <span className="truncate flex-1 font-mono">
                    {typeof window !== 'undefined' ? `${window.location.origin}/share/${shareToken}` : `/share/${shareToken}`}
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/share/${shareToken}`);
                      toast('Share link copied!', 'success');
                    }}
                    className="text-cyan-400 font-semibold shrink-0"
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-cyan-400" /></div>}>
      <ChatContent />
    </Suspense>
  );
}

