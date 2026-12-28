'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ImageIcon,
  Sparkles,
  Download,
  Trash2,
  Loader2,
  Wand2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';

interface GenImage {
  id: string;
  prompt: string;
  style: string;
  aspectRatio: string;
  provider: string;
  model: string;
  status: string;
  storagePath: string | null;
  errorMessage: string | null;
  createdAt: string;
}

const STYLES = [
  { id: 'realistic', label: 'Realistic' },
  { id: '3d-render', label: '3D Render' },
  { id: 'anime', label: 'Anime' },
  { id: 'digital-art', label: 'Digital Art' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'logo-concept', label: 'Logo Concept' },
  { id: 'poster-concept', label: 'Poster Concept' },
  { id: 'background', label: 'Background' },
];

const RATIOS = ['1:1', '16:9', '9:16', '4:3'] as const;

export default function ImageStudioPage() {
  const { user, integrations, toast } = useApp();
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('cinematic');
  const [aspectRatio, setAspectRatio] = useState<(typeof RATIOS)[number]>('1:1');
  const [generating, setGenerating] = useState(false);
  const [images, setImages] = useState<GenImage[]>([]);
  const [configured, setConfigured] = useState<boolean>(false);
  const [provider, setProvider] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/images');
    if (res.ok) {
      const d = await res.json();
      setImages(d.images || []);
      setConfigured(Boolean(d.configured));
      setProvider(d.provider || null);
    }
  }, [user]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleGenerate = async (overridePrompt?: string, parentImageId?: string) => {
    const finalPrompt = (overridePrompt ?? prompt).trim();
    if (!finalPrompt) return;
    setGenerating(true);
    try {
      const res = await fetch('/api/images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: finalPrompt, style, aspectRatio, parentImageId }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Image generation failed', 'error');
      } else {
        toast('Image generated successfully!', 'success');
        loadHistory();
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/images/${id}`, { method: 'DELETE' });
    setImages((p) => p.filter((x) => x.id !== id));
    toast('Image deleted', 'info');
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-pink-400 font-semibold">
              <ImageIcon className="h-4 w-4" /> AI Image Studio
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Generate Extraordinary Visuals</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Text-to-image synthesis across photorealism, 3D, anime, cinematic scenes, logos, posters, and backgrounds.
            </p>
          </div>
          <IntegrationBanner
            configured={configured || Boolean(integrations?.image.configured)}
            label="Image Generation"
            provider={provider || integrations?.image.provider}
            envHint={integrations?.image.envHint || 'OPENAI_API_KEY, GEMINI_API_KEY, or REPLICATE_API_TOKEN'}
          />
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Controls */}
          <div className="liquid-glow-border rounded-3xl p-6 space-y-5 h-fit">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Prompt
              </label>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe your scene, lighting, composition, mood, and details..."
                className="input-eather w-full rounded-2xl p-3.5 text-sm mt-2 resize-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Image Style
              </label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStyle(s.id)}
                    className={`rounded-xl py-2 px-3 text-xs font-medium border transition ${
                      style === s.id
                        ? 'bg-gradient-to-r from-purple-600/35 to-cyan-500/25 border-cyan-400/50 text-[var(--text-primary)]'
                        : 'btn-glass text-[var(--text-secondary)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Aspect Ratio
              </label>
              <div className="grid grid-cols-4 gap-2 mt-2">
                {RATIOS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`rounded-xl py-2 text-xs font-mono border transition ${
                      aspectRatio === r
                        ? 'bg-purple-600/35 border-purple-400 text-white'
                        : 'btn-glass text-[var(--text-secondary)]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <button
              disabled={generating || !prompt.trim() || !user}
              onClick={() => handleGenerate()}
              className="btn-eather w-full rounded-2xl py-3 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{generating ? 'Generating...' : 'Generate Image'}</span>
            </button>
          </div>

          {/* Gallery */}
          <div className="lg:col-span-2 space-y-4">
            <h2 className="font-display font-bold text-lg">Generation History ({images.length})</h2>
            {images.length === 0 ? (
              <div className="liquid-glass rounded-3xl p-14 text-center space-y-3">
                <Wand2 className="h-10 w-10 text-purple-400 mx-auto opacity-80" />
                <p className="text-sm text-[var(--text-secondary)]">
                  Your generated artworks will appear here. Requires Plus, Pro, or Business plan and a configured image API key.
                </p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {images.map((img) => (
                  <div key={img.id} className="liquid-glass rounded-2xl overflow-hidden flex flex-col">
                    {img.status === 'COMPLETED' && img.storagePath ? (
                      <div className="aspect-square bg-black/40 overflow-hidden">
                        <img
                          src={`/api/images/${img.id}`}
                          alt={img.prompt}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="aspect-video bg-rose-950/30 p-4 flex items-center justify-center text-xs text-rose-300 text-center">
                        {img.errorMessage || 'Generation failed'}
                      </div>
                    )}
                    <div className="p-3.5 space-y-2">
                      <p className="text-xs line-clamp-2 text-[var(--text-primary)]">{img.prompt}</p>
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span className="capitalize">
                          {img.style} • {img.aspectRatio}
                        </span>
                        <div className="flex items-center gap-1">
                          {img.status === 'COMPLETED' && (
                            <>
                              <button
                                onClick={() => handleGenerate(`${img.prompt} (creative variation)`, img.id)}
                                className="btn-glass px-2 py-1 rounded-lg text-[10px]"
                                title="Create variation"
                              >
                                Variation
                              </button>
                              <a
                                href={`/api/images/${img.id}?download=true`}
                                className="btn-glass p-1.5 rounded-lg"
                                title="Download PNG"
                              >
                                <Download className="h-3.5 w-3.5 text-cyan-400" />
                              </a>
                            </>
                          )}
                          <button
                            onClick={() => handleDelete(img.id)}
                            className="btn-glass p-1.5 rounded-lg text-rose-400"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

