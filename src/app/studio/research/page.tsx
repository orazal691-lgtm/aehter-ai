'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Globe,
  Search,
  ExternalLink,
  Trash2,
  Loader2,
  BookMarked,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';

interface Citation {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

interface NoteItem {
  id: string;
  title: string;
  query: string;
  mode: string;
  summary: string;
  citationsJson: string;
  createdAt: string;
}

export default function ResearchStudioPage() {
  const { user, integrations, toast } = useApp();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'research' | 'compare' | 'report'>('research');
  const [loading, setLoading] = useState(false);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [active, setActive] = useState<NoteItem | null>(null);
  const [searchConfigured, setSearchConfigured] = useState(false);
  const [searchProvider, setSearchProvider] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/research');
    if (res.ok) {
      const d = await res.json();
      setNotes(d.notes || []);
      setSearchConfigured(Boolean(d.searchConfigured));
      setSearchProvider(d.searchProvider || null);
      if (!active && d.notes?.length) setActive(d.notes[0]);
    }
  }, [user, active]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  const handleResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, mode }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Research request failed', 'error');
        return;
      }
      setActive(d.note);
      setNotes((p) => [d.note, ...p]);
      toast('Verified research brief saved!', 'success');
    } finally {
      setLoading(false);
    }
  };

  const activeCitations: Citation[] = (() => {
    if (!active) return [];
    try {
      return JSON.parse(active.citationsJson);
    } catch {
      return [];
    }
  })();

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-indigo-400 font-semibold">
              <Globe className="h-4 w-4" /> AI Research Assistant
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Source-Backed Deep Research</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Retrieve real live web sources, compare topics, save organized research notes, and view clickable citations. Zero fabricated links.
            </p>
          </div>
          <IntegrationBanner
            configured={searchConfigured || Boolean(integrations?.search.configured)}
            label="Web Search"
            provider={searchProvider || integrations?.search.provider}
            envHint={integrations?.search.envHint || 'TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY'}
          />
        </div>

        <form onSubmit={handleResearch} className="liquid-glow-border rounded-3xl p-4 flex flex-col sm:flex-row gap-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter a research topic, comparison (A vs B), or investigative question..."
            className="input-eather flex-1 rounded-xl px-4 py-2.5 text-sm"
          />
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'research' | 'compare' | 'report')}
            className="input-eather rounded-xl px-3 py-2.5 text-xs"
          >
            <option value="research" className="bg-[#0d0e22]">Topic Brief</option>
            <option value="compare" className="bg-[#0d0e22]">Compare Info</option>
            <option value="report" className="bg-[#0d0e22]">Structured Report</option>
          </select>
          <button
            disabled={loading || !query.trim() || !user}
            className="btn-eather rounded-xl px-5 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Research
          </button>
        </form>

        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-3 space-y-2">
            <div className="text-xs uppercase tracking-wider font-semibold text-[var(--text-muted)] px-1 flex items-center gap-1.5">
              <BookMarked className="h-3.5 w-3.5 text-cyan-400" /> Saved Notes ({notes.length})
            </div>
            <div className="space-y-1.5 max-h-[62vh] overflow-y-auto">
              {notes.map((n) => (
                <div
                  key={n.id}
                  onClick={() => setActive(n)}
                  className={`rounded-2xl p-3 cursor-pointer border flex items-center justify-between gap-2 ${
                    active?.id === n.id
                      ? 'bg-indigo-600/25 border-cyan-400/45'
                      : 'liquid-glass border-transparent hover:border-white/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{n.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)] capitalize">{n.mode}</div>
                  </div>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await fetch(`/api/research?id=${n.id}`, { method: 'DELETE' });
                      setNotes((p) => p.filter((x) => x.id !== n.id));
                      if (active?.id === n.id) setActive(null);
                    }}
                    className="p-1 text-rose-400 hover:bg-rose-500/20 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-9 space-y-4">
            {!active ? (
              <div className="liquid-glass rounded-3xl p-14 text-center text-sm text-[var(--text-secondary)]">
                Run a research query to generate a cited brief and save it to your research notebook.
              </div>
            ) : (
              <>
                <div className="liquid-glass rounded-3xl p-6 space-y-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-semibold">
                      {active.mode}
                    </span>
                    <h2 className="font-display text-2xl font-bold mt-2">{active.title}</h2>
                  </div>
                  <MarkdownRenderer content={active.summary} />
                </div>

                {activeCitations.length > 0 && (
                  <div className="liquid-glass rounded-3xl p-5 space-y-3">
                    <h3 className="font-display font-bold text-sm text-cyan-400 uppercase tracking-wider">
                      Verified Citations ({activeCitations.length})
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {activeCitations.map((c, i) => (
                        <a
                          key={`${c.url}-${i}`}
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-2xl p-3 bg-white/5 hover:bg-white/10 border border-[var(--border-glass)] space-y-1 transition"
                        >
                          <div className="flex items-start justify-between gap-2 text-xs font-semibold">
                            <span>
                              <span className="text-cyan-400 font-mono mr-1.5">[{i + 1}]</span>
                              {c.title}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] line-clamp-2">{c.snippet}</p>
                          <div className="text-[10px] text-purple-300">{c.source}</div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

