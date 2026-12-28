'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  FileSearch,
  Upload,
  Sparkles,
  Download,
  Trash2,
  Loader2,
  Languages,
  Send,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';
import { formatBytes } from '@/lib/utils';

interface FileRow {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  hasExtractedText: boolean;
  createdAt: string;
}

export default function PdfStudioPage() {
  const { user, integrations, toast } = useApp();
  const [files, setFiles] = useState<FileRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Spanish');
  const [result, setResult] = useState('');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  const loadFiles = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/files');
    if (res.ok) {
      const d = await res.json();
      const docFiles = (d.files || []).filter(
        (f: FileRow) => !f.mimeType.startsWith('image/')
      );
      setFiles(docFiles);
      if (!selectedId && docFiles.length) setSelectedId(docFiles[0].id);
    }
  }, [user, selectedId]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/files', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Upload failed', 'error');
        return;
      }
      setFiles((p) => [d.file, ...p]);
      setSelectedId(d.file.id);
      toast(`Extracted ${d.file.originalName}`, 'success');
    } finally {
      setUploading(false);
    }
  };

  const runAction = async (
    action: 'summarize' | 'extract' | 'explain' | 'notes' | 'translate' | 'ask'
  ) => {
    if (!selectedId) return;
    setAnalyzing(true);
    try {
      const res = await fetch('/api/pdf/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId: selectedId, action, question, targetLanguage }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Analysis failed', 'error');
        return;
      }
      setResult(d.result || '');
    } finally {
      setAnalyzing(false);
    }
  };

  const exportSummary = () => {
    const blob = new Blob([result], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eather-pdf-summary.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedFile = files.find((f) => f.id === selectedId);

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-rose-400 font-semibold">
              <FileSearch className="h-4 w-4" /> AI PDF Analyzer
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Read, Query &amp; Distill Documents</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Upload real PDF, DOCX, Excel, CSV, or text files to summarize, extract insights, translate, and ask grounded questions.
            </p>
          </div>
          {!integrations?.llm.configured && (
            <IntegrationBanner
              configured={false}
              label="PDF AI Analysis"
              envHint={integrations?.llm.envHint || 'GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY'}
            />
          )}
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-3">
            <label className="btn-eather w-full rounded-2xl py-3 px-4 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span>{uploading ? 'Extracting text...' : 'Upload PDF / Document'}</span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md"
                className="hidden"
                onChange={handleUpload}
              />
            </label>

            <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
              {files.length === 0 ? (
                <div className="liquid-glass rounded-2xl p-6 text-center text-xs text-[var(--text-muted)]">
                  No documents uploaded yet.
                </div>
              ) : (
                files.map((f) => (
                  <div
                    key={f.id}
                    onClick={() => setSelectedId(f.id)}
                    className={`rounded-2xl p-3 cursor-pointer border flex items-center justify-between gap-2 ${
                      selectedId === f.id
                        ? 'bg-rose-600/20 border-rose-400/45'
                        : 'liquid-glass border-transparent hover:border-white/20'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{f.originalName}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {formatBytes(f.sizeBytes)}
                        {f.pageCount ? ` • ${f.pageCount} pages` : ''}
                        {!f.hasExtractedText ? ' • No selectable text' : ''}
                      </div>
                    </div>
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        await fetch(`/api/files/${f.id}`, { method: 'DELETE' });
                        setFiles((p) => p.filter((x) => x.id !== f.id));
                        if (selectedId === f.id) setSelectedId(null);
                      }}
                      className="p-1 text-rose-400 hover:bg-rose-500/20 rounded"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="liquid-glow-border rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                {(['summarize', 'extract', 'explain', 'notes'] as const).map((act) => (
                  <button
                    key={act}
                    disabled={analyzing || !selectedId}
                    onClick={() => runAction(act)}
                    className="btn-glass rounded-xl px-3.5 py-2 text-xs font-semibold capitalize inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                    {act === 'extract'
                      ? 'Extract Key Info'
                      : act === 'explain'
                      ? 'Explain Difficult Parts'
                      : act === 'notes'
                      ? 'Create Notes'
                      : 'Summarize PDF'}
                  </button>
                ))}
                <div className="flex items-center gap-1.5 ml-auto">
                  <Languages className="h-4 w-4 text-purple-400" />
                  <select
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                    className="input-eather rounded-lg px-2 py-1.5 text-xs"
                  >
                    {['Spanish', 'French', 'German', 'Hindi', 'Japanese', 'Chinese', 'Arabic'].map((l) => (
                      <option key={l} value={l} className="bg-[#0d0e22]">{l}</option>
                    ))}
                  </select>
                  <button
                    disabled={analyzing || !selectedId}
                    onClick={() => runAction('translate')}
                    className="btn-glass rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    Translate
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && runAction('ask')}
                  placeholder={`Ask anything about ${selectedFile?.originalName || 'your uploaded PDF'}...`}
                  className="input-eather flex-1 rounded-xl px-4 py-2.5 text-sm"
                />
                <button
                  disabled={analyzing || !selectedId || !question.trim()}
                  onClick={() => runAction('ask')}
                  className="btn-eather rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Ask
                </button>
              </div>
            </div>

            <div className="liquid-glass rounded-3xl p-6 min-h-[300px] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider font-semibold text-rose-400">
                  Analysis Output
                </span>
                {result && (
                  <button onClick={exportSummary} className="btn-glass rounded-xl px-3 py-1 text-xs inline-flex items-center gap-1.5">
                    <Download className="h-3.5 w-3.5 text-cyan-400" /> Export Summary
                  </button>
                )}
              </div>
              {analyzing ? (
                <div className="py-14 flex items-center justify-center gap-2 text-sm text-cyan-400">
                  <Loader2 className="h-5 w-5 animate-spin" /> Analyzing document...
                </div>
              ) : result ? (
                <MarkdownRenderer content={result} />
              ) : (
                <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                  Select a document and pick an action or ask a question.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

