'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Video,
  Film,
  Upload,
  Loader2,
  Download,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';

interface GenVideo {
  id: string;
  prompt: string;
  style: string;
  durationSec: number;
  aspectRatio: string;
  provider: string;
  status: string;
  progress: number;
  remoteUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
}

const VIDEO_STYLES = ['cinematic', '3d-animation', 'anime', 'documentary', 'sci-fi', 'minimalist'];

export default function VideoStudioPage() {
  const { user, integrations, toast } = useApp();
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('cinematic');
  const [durationSec, setDurationSec] = useState(5);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [sourceFileId, setSourceFileId] = useState<string | null>(null);
  const [sourceFileName, setSourceFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [videos, setVideos] = useState<GenVideo[]>([]);
  const [configured, setConfigured] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);

  const loadVideos = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/videos');
    if (res.ok) {
      const d = await res.json();
      setVideos(d.videos || []);
      setConfigured(Boolean(d.configured));
      setProvider(d.provider || null);
    }
  }, [user]);

  useEffect(() => {
    loadVideos();
  }, [loadVideos]);

  const pollVideo = async (id: string) => {
    const res = await fetch(`/api/videos/${id}`);
    if (res.ok) {
      const d = await res.json();
      setVideos((prev) => prev.map((v) => (v.id === id ? d.video : v)));
    }
  };

  // Auto-poll active jobs
  useEffect(() => {
    const active = videos.filter((v) => v.status === 'PROCESSING' || v.status === 'QUEUED');
    if (active.length === 0) return;
    const timer = setInterval(() => {
      active.forEach((v) => pollVideo(v.id));
    }, 6000);
    return () => clearInterval(timer);
  }, [videos]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/files', { method: 'POST', body: fd });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Image upload failed', 'error');
      return;
    }
    setSourceFileId(d.file.id);
    setSourceFileName(d.file.originalName);
    toast('Reference frame attached for Image-to-Video', 'success');
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, style, durationSec, aspectRatio, sourceFileId }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Video generation failed', 'error');
      } else {
        toast('Video generation job started!', 'success');
        setVideos((p) => [d.video, ...p]);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-amber-400 font-semibold">
              <Video className="h-4 w-4" /> AI Video Studio
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Text-to-Video &amp; Image-to-Video</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Animate scenes with camera direction, style presets, duration, aspect ratio, and real job progress.
            </p>
          </div>
          <IntegrationBanner
            configured={configured || Boolean(integrations?.video.configured)}
            label="Video Generation"
            provider={provider || integrations?.video.provider}
            envHint={integrations?.video.envHint || 'RUNWAY_API_KEY, LUMA_API_KEY, or REPLICATE_API_TOKEN'}
          />
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="liquid-glow-border rounded-3xl p-6 space-y-4 h-fit">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Video Prompt
              </label>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Slow drone shot gliding over a futuristic bioluminescent city at dusk..."
                className="input-eather w-full rounded-2xl p-3.5 text-sm mt-2 resize-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Optional Source Image (Image-to-Video)
              </label>
              <label className="mt-2 btn-glass rounded-xl p-3 flex items-center justify-center gap-2 text-xs cursor-pointer">
                <Upload className="h-4 w-4 text-cyan-400" />
                <span className="truncate">{sourceFileName || 'Upload reference image'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleUploadImage} />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Style
                </label>
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="input-eather w-full rounded-xl px-3 py-2 text-xs mt-1.5"
                >
                  {VIDEO_STYLES.map((s) => (
                    <option key={s} value={s} className="bg-[#0d0e22]">
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Duration
                </label>
                <select
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="input-eather w-full rounded-xl px-3 py-2 text-xs mt-1.5"
                >
                  <option value={5} className="bg-[#0d0e22]">5 seconds</option>
                  <option value={10} className="bg-[#0d0e22]">10 seconds</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Aspect Ratio
              </label>
              <div className="grid grid-cols-3 gap-2 mt-1.5">
                {(['16:9', '9:16', '1:1'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`rounded-xl py-2 text-xs font-mono border ${
                      aspectRatio === r ? 'bg-purple-600/35 border-purple-400 text-white' : 'btn-glass'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <button
              disabled={submitting || !prompt.trim() || !user}
              onClick={handleGenerate}
              className="btn-eather w-full rounded-2xl py-3 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
              <span>{submitting ? 'Submitting Job...' : 'Generate Video'}</span>
            </button>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <h2 className="font-display font-bold text-lg">Video History ({videos.length})</h2>
            {videos.length === 0 ? (
              <div className="liquid-glass rounded-3xl p-14 text-center space-y-3">
                <Film className="h-10 w-10 text-amber-400 mx-auto opacity-80" />
                <p className="text-sm text-[var(--text-secondary)]">
                  No video renders yet. Video generation requires a Pro or Business plan and a configured video provider key.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {videos.map((v) => (
                  <div key={v.id} className="liquid-glass rounded-2xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">{v.prompt}</div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5 capitalize">
                          {v.style} • {v.durationSec}s • {v.aspectRatio} • {v.provider}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full ${
                          v.status === 'COMPLETED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : v.status === 'FAILED'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-cyan-500/20 text-cyan-300'
                        }`}
                      >
                        {v.status}
                      </span>
                    </div>

                    {v.status === 'PROCESSING' && (
                      <div className="space-y-1">
                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-purple-500 to-cyan-400 transition-all"
                            style={{ width: `${Math.max(10, v.progress)}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] flex justify-between">
                          <span>Rendering...</span>
                          <button onClick={() => pollVideo(v.id)} className="text-cyan-400 inline-flex items-center gap-1">
                            <RefreshCw className="h-3 w-3" /> Refresh
                          </button>
                        </div>
                      </div>
                    )}

                    {v.status === 'COMPLETED' && v.remoteUrl && (
                      <video
                        controls
                        src={v.remoteUrl}
                        className="w-full rounded-xl bg-black max-h-80"
                      />
                    )}

                    {v.errorMessage && (
                      <p className="text-xs text-rose-300 bg-rose-500/10 rounded-xl p-2.5">{v.errorMessage}</p>
                    )}

                    <div className="flex justify-end gap-2">
                      {v.remoteUrl && (
                        <a
                          href={v.remoteUrl}
                          download
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-glass rounded-lg px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                        >
                          <Download className="h-3.5 w-3.5 text-cyan-400" /> Download
                        </a>
                      )}
                      <button
                        onClick={async () => {
                          await fetch(`/api/videos/${v.id}`, { method: 'DELETE' });
                          setVideos((p) => p.filter((x) => x.id !== v.id));
                        }}
                        className="btn-glass rounded-lg px-3 py-1.5 text-xs text-rose-400 inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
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

