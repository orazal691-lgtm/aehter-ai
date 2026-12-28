'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  FileText,
  Sparkles,
  Save,
  Download,
  Trash2,
  Languages,
  Wand2,
  CheckCheck,
  Loader2,
  Plus,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';

interface DocItem {
  id: string;
  title: string;
  docType: string;
  content: string;
  language: string;
  updatedAt: string;
}

const DOC_TYPES = ['essay', 'article', 'report', 'letter', 'email', 'blog', 'summary', 'notes', 'research'];

function DocumentsContent() {
  const params = useSearchParams();
  const { user, integrations, toast } = useApp();

  const [docs, setDocs] = useState<DocItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(params.get('id'));
  const [title, setTitle] = useState('Untitled Document');
  const [docType, setDocType] = useState('essay');
  const [content, setContent] = useState('');
  const [prompt, setPrompt] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Spanish');
  const [busy, setBusy] = useState(false);

  const loadDocs = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/documents');
    if (res.ok) {
      const d = await res.json();
      setDocs(d.documents || []);
      const wanted = params.get('id') || selectedId;
      if (wanted) {
        const hit = (d.documents || []).find((x: DocItem) => x.id === wanted);
        if (hit) {
          setSelectedId(hit.id);
          setTitle(hit.title);
          setDocType(hit.docType);
          setContent(hit.content);
        }
      }
    }
  }, [user, params, selectedId]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const runAiAction = async (action: 'generate' | 'grammar' | 'rewrite' | 'translate') => {
    setBusy(true);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, docType, content, prompt, action, targetLanguage }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'AI action failed', 'error');
        return;
      }
      setContent(d.content || '');
      toast('Document updated by EATHER AI!', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;
    setBusy(true);
    try {
      if (selectedId) {
        const res = await fetch(`/api/documents/${selectedId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, docType, content }),
        });
        if (res.ok) {
          toast('Document saved!', 'success');
          loadDocs();
        }
      } else {
        const res = await fetch('/api/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save', title, docType, content }),
        });
        const d = await res.json();
        if (res.ok) {
          setSelectedId(d.document.id);
          toast('Document created & saved!', 'success');
          loadDocs();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-blue-400 font-semibold">
              <FileText className="h-4 w-4" /> AI Document Studio
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Write, Refine &amp; Export Documents</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Essays, reports, letters, emails, blogs, research drafts, grammar correction, rewriting, translation &amp; real PDF/DOCX export.
            </p>
          </div>
          {!integrations?.llm.configured && (
            <IntegrationBanner
              configured={false}
              label="AI Writing Engine"
              envHint={integrations?.llm.envHint || 'GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY'}
            />
          )}
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Document List */}
          <div className="lg:col-span-3 space-y-2">
            <button
              onClick={() => {
                setSelectedId(null);
                setTitle('New Document');
                setContent('');
              }}
              className="btn-eather w-full rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="h-4 w-4" /> New Document
            </button>
            <div className="space-y-1.5 max-h-[65vh] overflow-y-auto pt-1">
              {docs.map((d) => (
                <div
                  key={d.id}
                  onClick={() => {
                    setSelectedId(d.id);
                    setTitle(d.title);
                    setDocType(d.docType);
                    setContent(d.content);
                  }}
                  className={`rounded-2xl p-3 cursor-pointer border flex items-center justify-between gap-2 ${
                    selectedId === d.id
                      ? 'bg-blue-600/25 border-cyan-400/45'
                      : 'liquid-glass border-transparent hover:border-white/20'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{d.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)] capitalize">{d.docType}</div>
                  </div>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await fetch(`/api/documents/${d.id}`, { method: 'DELETE' });
                      setDocs((p) => p.filter((x) => x.id !== d.id));
                      if (selectedId === d.id) {
                        setSelectedId(null);
                        setContent('');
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

          {/* Editor */}
          <div className="lg:col-span-9 space-y-4">
            <div className="liquid-glow-border rounded-3xl p-4 space-y-3">
              <div className="grid sm:grid-cols-3 gap-2.5">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Document Title"
                  className="input-eather sm:col-span-2 rounded-xl px-3.5 py-2 text-sm font-semibold"
                />
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="input-eather rounded-xl px-3 py-2 text-xs capitalize"
                >
                  {DOC_TYPES.map((t) => (
                    <option key={t} value={t} className="bg-[#0d0e22] capitalize">{t}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="AI writing prompt or rewrite instructions..."
                  className="input-eather flex-1 min-w-[200px] rounded-xl px-3.5 py-2 text-xs"
                />
                <button disabled={busy || !user} onClick={() => runAiAction('generate')} className="btn-eather rounded-xl px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Generate
                </button>
                <button disabled={busy || !content} onClick={() => runAiAction('grammar')} className="btn-glass rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5">
                  <CheckCheck className="h-3.5 w-3.5 text-emerald-400" /> Fix Grammar
                </button>
                <button disabled={busy || !content} onClick={() => runAiAction('rewrite')} className="btn-glass rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5">
                  <Wand2 className="h-3.5 w-3.5 text-purple-400" /> Rewrite
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-glass)]">
                <div className="flex items-center gap-2">
                  <Languages className="h-4 w-4 text-cyan-400" />
                  <select
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                    className="input-eather rounded-lg px-2 py-1 text-xs"
                  >
                    {['Spanish', 'French', 'German', 'Hindi', 'Japanese', 'Chinese', 'Arabic', 'Portuguese'].map((l) => (
                      <option key={l} value={l} className="bg-[#0d0e22]">{l}</option>
                    ))}
                  </select>
                  <button disabled={busy || !content} onClick={() => runAiAction('translate')} className="btn-glass rounded-lg px-2.5 py-1 text-xs">
                    Translate
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button onClick={handleSave} disabled={busy || !user} className="btn-glass rounded-xl px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5">
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5 text-cyan-400" />}
                    Save
                  </button>
                  {selectedId && (
                    <>
                      <a href={`/api/documents/${selectedId}/export?format=pdf`} className="btn-glass rounded-xl px-3 py-1.5 text-xs inline-flex items-center gap-1">
                        <Download className="h-3.5 w-3.5 text-rose-400" /> PDF
                      </a>
                      <a href={`/api/documents/${selectedId}/export?format=docx`} className="btn-glass rounded-xl px-3 py-1.5 text-xs inline-flex items-center gap-1">
                        <Download className="h-3.5 w-3.5 text-blue-400" /> DOCX
                      </a>
                    </>
                  )}
                </div>
              </div>
            </div>

            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={18}
              placeholder="Write your essay, article, report, email, or notes here — or use Generate above. Save to unlock instant PDF & DOCX export."
              className="liquid-glass w-full rounded-3xl p-6 text-sm leading-relaxed outline-none focus:border-cyan-400/50 resize-y font-sans"
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function DocumentsStudioPage() {
  return (
    <Suspense fallback={<div className="p-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-cyan-400" /></div>}>
      <DocumentsContent />
    </Suspense>
  );
}

