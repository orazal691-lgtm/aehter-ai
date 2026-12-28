'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Presentation,
  Sparkles,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Download,
  Save,
  Loader2,
  Upload,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';
import { SLIDE_THEMES, type SlideData } from '@/lib/slide-themes';

interface DeckRow {
  id: string;
  title: string;
  subtitle: string | null;
  theme: string;
  template: string;
  slidesJson: string;
  updatedAt: string;
}

function PresentationsContent() {
  const params = useSearchParams();
  const { user, integrations, toast } = useApp();

  const [decks, setDecks] = useState<DeckRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(params.get('id'));
  const [title, setTitle] = useState('Untitled Presentation');
  const [subtitle, setSubtitle] = useState('');
  const [theme, setTheme] = useState('nebula');
  const [slides, setSlides] = useState<SlideData[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  const [prompt, setPrompt] = useState('');
  const [slideCount, setSlideCount] = useState(6);
  const [sourceFileId, setSourceFileId] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadList = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/presentations');
    if (res.ok) {
      const d = await res.json();
      setDecks(d.presentations || []);
      const wantedId = params.get('id') || selectedId;
      if (wantedId) {
        const found = (d.presentations || []).find((x: DeckRow) => x.id === wantedId);
        if (found) openDeck(found);
      }
    }
  }, [user, params, selectedId]);

  const openDeck = (deck: DeckRow) => {
    setSelectedId(deck.id);
    setTitle(deck.title);
    setSubtitle(deck.subtitle || '');
    setTheme(deck.theme || 'nebula');
    try {
      setSlides(JSON.parse(deck.slidesJson));
    } catch {
      setSlides([]);
    }
    setActiveIdx(0);
  };

  useEffect(() => {
    loadList();
  }, [loadList]);

  const handleUploadSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/files', { method: 'POST', body: fd });
    const d = await res.json();
    if (res.ok) {
      setSourceFileId(d.file.id);
      setSourceName(d.file.originalName);
      toast(`Loaded source document: ${d.file.originalName}`, 'success');
    } else {
      toast(d.error || 'Upload failed', 'error');
    }
  };

  const handleGenerateDeck = async () => {
    if (!prompt.trim() && !sourceFileId) return;
    setGenerating(true);
    try {
      const res = await fetch('/api/presentations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, theme, slideCount, sourceFileId }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Failed to generate deck', 'error');
        return;
      }
      openDeck(d.presentation);
      setDecks((p) => [d.presentation, ...p]);
      toast('Presentation generated!', 'success');
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateBlank = async () => {
    const res = await fetch('/api/presentations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        manual: true,
        title: 'New Presentation',
        subtitle: 'Editable EATHER AI Deck',
        theme,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      openDeck(d.presentation);
      setDecks((p) => [d.presentation, ...p]);
      toast('Created editable deck — export anytime as PPTX or PDF!', 'success');
    }
  };

  const handleSave = async () => {
    if (!selectedId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/presentations/${selectedId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, subtitle, theme, slides }),
      });
      if (res.ok) {
        toast('Presentation saved!', 'success');
        loadList();
      }
    } finally {
      setSaving(false);
    }
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const copy = [...slides];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setSlides(copy);
    setActiveIdx(target);
  };

  const currentSlide = slides[activeIdx];
  const themeStyle = SLIDE_THEMES[theme] || SLIDE_THEMES.nebula;

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-emerald-400 font-semibold">
              <Presentation className="h-4 w-4" /> AI Presentation Maker
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Create &amp; Export Stunning Decks</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Build from prompts or uploaded documents, reorder &amp; edit every slide, and export genuine PPTX or PDF files.
            </p>
          </div>
          {!integrations?.llm.configured && (
            <IntegrationBanner
              configured={false}
              label="AI Slide Generation"
              envHint={integrations?.llm.envHint || 'GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY'}
            />
          )}
        </div>

        {/* AI Generator Bar */}
        <div className="liquid-glow-border rounded-3xl p-5 grid lg:grid-cols-12 gap-3 items-center">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe your presentation topic, audience, and key message..."
            className="input-eather lg:col-span-5 rounded-xl px-4 py-2.5 text-sm"
          />
          <label className="btn-glass lg:col-span-2 rounded-xl px-3 py-2.5 text-xs flex items-center justify-center gap-1.5 cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-cyan-400" />
            <span className="truncate">{sourceName || 'From Document'}</span>
            <input type="file" accept=".pdf,.docx,.txt,.md,.csv,.xlsx" className="hidden" onChange={handleUploadSource} />
          </label>
          <select
            value={slideCount}
            onChange={(e) => setSlideCount(Number(e.target.value))}
            className="input-eather lg:col-span-1 rounded-xl px-2 py-2.5 text-xs"
          >
            {[4, 6, 8, 10, 12].map((n) => (
              <option key={n} value={n} className="bg-[#0d0e22]">{n} slides</option>
            ))}
          </select>
          <button
            onClick={handleGenerateDeck}
            disabled={generating || !user}
            className="btn-eather lg:col-span-2 rounded-xl py-2.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate AI
          </button>
          <button
            onClick={handleCreateBlank}
            disabled={!user}
            className="btn-glass lg:col-span-2 rounded-xl py-2.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus className="h-4 w-4 text-emerald-400" /> Blank Deck
          </button>
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Saved Decks */}
          <div className="lg:col-span-3 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] px-1">
              Your Decks ({decks.length})
            </div>
            <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
              {decks.map((d) => (
                <div
                  key={d.id}
                  onClick={() => openDeck(d)}
                  className={`rounded-2xl p-3 cursor-pointer border transition flex items-center justify-between gap-2 ${
                    selectedId === d.id
                      ? 'bg-purple-600/25 border-cyan-400/45'
                      : 'liquid-glass border-transparent hover:border-white/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{d.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)] capitalize">{d.theme}</div>
                  </div>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await fetch(`/api/presentations/${d.id}`, { method: 'DELETE' });
                      setDecks((p) => p.filter((x) => x.id !== d.id));
                      if (selectedId === d.id) {
                        setSelectedId(null);
                        setSlides([]);
                      }
                    }}
                    className="p-1 text-rose-400 hover:bg-rose-500/20 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Slide Editor & Preview */}
          <div className="lg:col-span-9 space-y-4">
            {!selectedId ? (
              <div className="liquid-glass rounded-3xl p-14 text-center space-y-3">
                <Presentation className="h-10 w-10 text-emerald-400 mx-auto" />
                <p className="text-sm text-[var(--text-secondary)]">
                  Select a deck, generate one with AI, or click <strong>Blank Deck</strong> to edit slides and export PPTX/PDF.
                </p>
              </div>
            ) : (
              <>
                {/* Toolbar */}
                <div className="liquid-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="input-eather rounded-xl px-3 py-1.5 text-sm font-semibold flex-1 min-w-[160px]"
                    />
                    <select
                      value={theme}
                      onChange={(e) => setTheme(e.target.value)}
                      className="input-eather rounded-xl px-2.5 py-1.5 text-xs"
                    >
                      {Object.entries(SLIDE_THEMES).map(([k, v]) => (
                        <option key={k} value={k} className="bg-[#0d0e22]">
                          Theme: {v.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={handleSave} disabled={saving} className="btn-glass rounded-xl px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5">
                      <Save className="h-3.5 w-3.5 text-cyan-400" /> {saving ? 'Saving...' : 'Save'}
                    </button>
                    <a
                      href={`/api/presentations/${selectedId}/export?format=pptx`}
                      className="btn-eather rounded-xl px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" /> PPTX
                    </a>
                    <a
                      href={`/api/presentations/${selectedId}/export?format=pdf`}
                      className="btn-glass rounded-xl px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5 text-purple-400" /> PDF
                    </a>
                  </div>
                </div>

                {/* Live 16:9 Slide Preview */}
                {currentSlide && (
                  <div
                    className="aspect-video w-full rounded-3xl p-8 sm:p-12 shadow-2xl border border-white/15 flex flex-col justify-between transition-colors"
                    style={{ backgroundColor: `#${themeStyle.bg}`, color: `#${themeStyle.text}` }}
                  >
                    <div className="space-y-3">
                      <div className="h-1.5 w-20 rounded-full" style={{ backgroundColor: `#${themeStyle.accent}` }} />
                      {currentSlide.subtitle && (
                        <div className="text-xs sm:text-sm font-semibold uppercase tracking-widest" style={{ color: `#${themeStyle.accent}` }}>
                          {currentSlide.subtitle}
                        </div>
                      )}
                      <h2 className="font-display text-2xl sm:text-4xl font-bold leading-tight">
                        {currentSlide.title}
                      </h2>
                      <ul className="space-y-2 pt-3 text-sm sm:text-lg" style={{ color: `#${themeStyle.muted}` }}>
                        {currentSlide.bullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span style={{ color: `#${themeStyle.accent}` }}>●</span>
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="text-[10px] opacity-60 flex justify-between">
                      <span>EATHER AI Presentation</span>
                      <span>Slide {activeIdx + 1} / {slides.length}</span>
                    </div>
                  </div>
                )}

                {/* Slide Strips & Editor */}
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="liquid-glass rounded-2xl p-3 space-y-2 max-h-80 overflow-y-auto">
                    <button
                      onClick={() => {
                        const next: SlideData = {
                          id: `${Date.now()}`,
                          title: 'New Slide',
                          subtitle: 'Subtitle',
                          bullets: ['Key point one', 'Key point two'],
                          notes: '',
                        };
                        setSlides((p) => [...p, next]);
                        setActiveIdx(slides.length);
                      }}
                      className="btn-glass w-full rounded-xl py-1.5 text-xs font-medium inline-flex items-center justify-center gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Slide
                    </button>
                    {slides.map((s, i) => (
                      <div
                        key={s.id}
                        onClick={() => setActiveIdx(i)}
                        className={`rounded-xl p-2 text-xs flex items-center justify-between gap-1 cursor-pointer border ${
                          i === activeIdx ? 'border-cyan-400 bg-cyan-500/15' : 'border-transparent hover:bg-white/5'
                        }`}
                      >
                        <span className="truncate">{i + 1}. {s.title}</span>
                        <div className="flex shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button onClick={() => moveSlide(i, -1)} className="p-0.5 hover:bg-white/10 rounded"><ArrowUp className="h-3 w-3" /></button>
                          <button onClick={() => moveSlide(i, 1)} className="p-0.5 hover:bg-white/10 rounded"><ArrowDown className="h-3 w-3" /></button>
                          <button
                            onClick={() => {
                              if (slides.length <= 1) return;
                              setSlides((p) => p.filter((_, x) => x !== i));
                              setActiveIdx(Math.max(0, i - 1));
                            }}
                            className="p-0.5 hover:bg-rose-500/20 text-rose-400 rounded"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {currentSlide && (
                    <div className="md:col-span-2 liquid-glass rounded-2xl p-4 space-y-3">
                      <input
                        value={currentSlide.title}
                        onChange={(e) =>
                          setSlides((p) => p.map((s, i) => (i === activeIdx ? { ...s, title: e.target.value } : s)))
                        }
                        placeholder="Slide Title"
                        className="input-eather w-full rounded-xl px-3 py-2 text-sm font-semibold"
                      />
                      <input
                        value={currentSlide.subtitle || ''}
                        onChange={(e) =>
                          setSlides((p) => p.map((s, i) => (i === activeIdx ? { ...s, subtitle: e.target.value } : s)))
                        }
                        placeholder="Slide Subtitle / Eyebrow"
                        className="input-eather w-full rounded-xl px-3 py-1.5 text-xs"
                      />
                      <textarea
                        rows={4}
                        value={currentSlide.bullets.join('\n')}
                        onChange={(e) =>
                          setSlides((p) =>
                            p.map((s, i) =>
                              i === activeIdx ? { ...s, bullets: e.target.value.split('\n') } : s
                            )
                          )
                        }
                        placeholder="One bullet point per line"
                        className="input-eather w-full rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function PresentationsPage() {
  return (
    <Suspense fallback={<div className="p-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-cyan-400" /></div>}>
      <PresentationsContent />
    </Suspense>
  );
}
