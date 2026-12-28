'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Search,
  MessageSquare,
  FileText,
  Bot,
  ImageIcon,
  Video,
  Presentation,
  Loader2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useApp } from '@/components/AppProvider';
import { formatRelativeTime } from '@/lib/utils';

interface Hit {
  id: string;
  type: string;
  title: string;
  snippet: string;
  href: string;
  createdAt: string;
}

const ICONS: Record<string, React.ReactNode> = {
  conversation: <MessageSquare className="h-4 w-4 text-purple-400" />,
  message: <MessageSquare className="h-4 w-4 text-cyan-400" />,
  document: <FileText className="h-4 w-4 text-blue-400" />,
  assistant: <Bot className="h-4 w-4 text-violet-400" />,
  image: <ImageIcon className="h-4 w-4 text-pink-400" />,
  video: <Video className="h-4 w-4 text-amber-400" />,
  presentation: <Presentation className="h-4 w-4 text-emerald-400" />,
};

function SearchContent() {
  const params = useSearchParams();
  const { user } = useApp();
  const [query, setQuery] = useState(params.get('q') || '');
  const [type, setType] = useState('all');
  const [sort, setSort] = useState('newest');
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}&sort=${encodeURIComponent(sort)}`
        );
        if (res.ok) {
          const d = await res.json();
          setHits(d.results || []);
        }
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [query, type, sort, user]);

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-cyan-400 font-semibold">Global Search</div>
          <h1 className="font-display text-3xl font-bold mt-1">Search Across EATHER AI</h1>
        </div>

        <div className="liquid-glow-border rounded-3xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3.5 top-3 text-cyan-400" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search conversations, messages, documents, assistants, images, videos, presentations..."
                className="input-eather w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
              />
            </div>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="input-eather rounded-xl px-3 py-2.5 text-xs">
              <option value="newest" className="bg-[#0d0e22]">Newest first</option>
              <option value="oldest" className="bg-[#0d0e22]">Oldest first</option>
              <option value="title" className="bg-[#0d0e22]">Title A–Z</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'conversation', 'message', 'document', 'assistant', 'image', 'video', 'presentation'].map((item) => (
              <button
                key={item}
                onClick={() => setType(item)}
                className={`px-3 py-1 rounded-full text-xs capitalize transition ${
                  type === item
                    ? 'bg-gradient-to-r from-purple-600 to-cyan-500 text-white'
                    : 'btn-glass text-[var(--text-secondary)]'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-cyan-400" /></div>
        ) : hits.length === 0 ? (
          <div className="liquid-glass rounded-3xl p-12 text-center text-sm text-[var(--text-muted)]">
            No items match your search.
          </div>
        ) : (
          <div className="space-y-2.5">
            {hits.map((h) => (
              <Link key={`${h.type}-${h.id}`} href={h.href} className="liquid-glass rounded-2xl p-4 flex items-start gap-3 hover:border-cyan-400/45 transition">
                <div className="h-10 w-10 rounded-xl bg-white/5 border border-[var(--border-glass)] flex items-center justify-center shrink-0">
                  {ICONS[h.type]}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">{h.title}</span>
                    <span className="text-[10px] text-[var(--text-muted)] shrink-0">{formatRelativeTime(h.createdAt)}</span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{h.snippet}</p>
                </div>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/8 text-cyan-300 shrink-0">
                  {h.type}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-cyan-400" /></div>}>
      <SearchContent />
    </Suspense>
  );
}

