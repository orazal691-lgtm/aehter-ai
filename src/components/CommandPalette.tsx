'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  X,
  MessageSquare,
  FileText,
  Bot,
  ImageIcon,
  Video,
  Presentation,
  ArrowRight,
} from 'lucide-react';
import { useApp } from './AppProvider';

interface Hit {
  id: string;
  type: string;
  title: string;
  snippet: string;
  href: string;
  createdAt: string;
}

const ICON_MAP: Record<string, React.ReactNode> = {
  conversation: <MessageSquare className="h-4 w-4 text-purple-400" />,
  message: <MessageSquare className="h-4 w-4 text-cyan-400" />,
  document: <FileText className="h-4 w-4 text-blue-400" />,
  assistant: <Bot className="h-4 w-4 text-violet-400" />,
  image: <ImageIcon className="h-4 w-4 text-pink-400" />,
  video: <Video className="h-4 w-4 text-amber-400" />,
  presentation: <Presentation className="h-4 w-4 text-emerald-400" />,
};

export function CommandPalette() {
  const { searchOpen, setSearchOpen, user } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!searchOpen || !user) return;
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`
        );
        if (res.ok) {
          const data = await res.json();
          setHits(data.results || []);
        }
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(handle);
  }, [query, type, searchOpen, user]);

  if (!searchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/65 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="liquid-glass-strong w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl border border-purple-500/30"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--border-glass)]">
          <Search className="h-5 w-5 text-cyan-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations, messages, documents, assistants, media..."
            className="w-full bg-transparent outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <button
            onClick={() => setSearchOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-[var(--border-glass)] overflow-x-auto">
          {['all', 'conversation', 'message', 'document', 'assistant', 'image', 'video', 'presentation'].map(
            (item) => (
              <button
                key={item}
                onClick={() => setType(item)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize transition shrink-0 ${
                  type === item
                    ? 'bg-gradient-to-r from-purple-600 to-cyan-500 text-white'
                    : 'bg-white/5 text-[var(--text-secondary)] hover:bg-white/10'
                }`}
              >
                {item}
              </button>
            )
          )}
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-3 space-y-1">
          {!user ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              Sign in to search your conversations, documents, and creations.
            </div>
          ) : loading ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">Searching...</div>
          ) : hits.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              No matching results found.
            </div>
          ) : (
            hits.map((hit) => (
              <button
                key={`${hit.type}-${hit.id}`}
                onClick={() => {
                  setSearchOpen(false);
                  router.push(hit.href);
                }}
                className="w-full text-left flex items-center gap-3 rounded-2xl px-3.5 py-2.5 hover:bg-white/10 transition group"
              >
                <div className="h-9 w-9 rounded-xl bg-white/5 border border-[var(--border-glass)] flex items-center justify-center shrink-0">
                  {ICON_MAP[hit.type] || <Search className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate text-[var(--text-primary)]">
                    {hit.title}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate">{hit.snippet}</div>
                </div>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/5 text-[var(--text-muted)]">
                  {hit.type}
                </span>
                <ArrowRight className="h-4 w-4 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition" />
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--border-glass)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>Tip: Press Ctrl+K anytime</span>
          <button
            onClick={() => {
              setSearchOpen(false);
              router.push(`/search?q=${encodeURIComponent(query)}`);
            }}
            className="text-cyan-400 hover:underline"
          >
            Open full search page →
          </button>
        </div>
      </div>
    </div>
  );
}

