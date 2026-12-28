'use client';

import { useState } from 'react';
import {
  Code2,
  Sparkles,
  Bug,
  Wrench,
  BookOpen,
  AlignLeft,
  Download,
  Copy,
  Check,
  Play,
  Loader2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';

const LANGUAGES = ['typescript', 'javascript', 'html', 'css', 'python', 'react', 'nextjs', 'sql'];
const EXT_MAP: Record<string, string> = {
  typescript: 'ts',
  javascript: 'js',
  html: 'html',
  css: 'css',
  python: 'py',
  react: 'tsx',
  nextjs: 'tsx',
  sql: 'sql',
};

export default function CodeStudioPage() {
  const { user, integrations, toast } = useApp();
  const [language, setLanguage] = useState('html');
  const [prompt, setPrompt] = useState('');
  const [code, setCode] = useState(
    '<!DOCTYPE html>\n<html>\n<head>\n<style>\n  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#07071a; color:white; font-family:system-ui; }\n  .card { padding:2rem 3rem; border-radius:20px; background:rgba(139,92,246,0.18); border:1px solid rgba(34,211,238,0.45); text-align:center; }\n</style>\n</head>\n<body>\n  <div class="card"><h1>EATHER AI</h1><p>Live sandbox preview ready.</p></div>\n</body>\n</html>'
  );
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

  const runAction = async (action: 'generate' | 'explain' | 'debug' | 'fix' | 'format') => {
    setLoading(true);
    try {
      const res = await fetch('/api/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, language, prompt, code }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Coding assistant error', 'error');
        return;
      }
      setOutput(d.output || '');
      // Extract first code fence into editor if generating/fixing
      const match = (d.output || '').match(/```[\w-]*\n([\s\S]*?)```/);
      if (match?.[1] && (action === 'generate' || action === 'fix' || action === 'format')) {
        setCode(match[1].trim());
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eather-snippet.${EXT_MAP[language] || 'txt'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-cyan-400 font-semibold">
              <Code2 className="h-4 w-4" /> AI Coding Assistant
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Generate, Debug &amp; Ship Code Faster</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              HTML, CSS, JavaScript, TypeScript, Python, React, Next.js &amp; SQL with live sandbox preview and instant file download.
            </p>
          </div>
          {!integrations?.llm.configured && (
            <IntegrationBanner
              configured={false}
              label="AI Coding Engine"
              envHint={integrations?.llm.envHint || 'GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY'}
            />
          )}
        </div>

        <div className="liquid-glow-border rounded-3xl p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="input-eather rounded-xl px-3 py-2 text-xs font-mono uppercase"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l} className="bg-[#0d0e22]">{l}</option>
              ))}
            </select>
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe what to build, or paste an error message to fix..."
              className="input-eather flex-1 min-w-[220px] rounded-xl px-3.5 py-2 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button disabled={loading || !user} onClick={() => runAction('generate')} className="btn-eather rounded-xl px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Generate
            </button>
            <button disabled={loading || !user} onClick={() => runAction('explain')} className="btn-glass rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-blue-400" /> Explain
            </button>
            <button disabled={loading || !user} onClick={() => runAction('debug')} className="btn-glass rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5">
              <Bug className="h-3.5 w-3.5 text-rose-400" /> Debug
            </button>
            <button disabled={loading || !user} onClick={() => runAction('fix')} className="btn-glass rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 text-amber-400" /> Fix Errors
            </button>
            <button disabled={loading || !user} onClick={() => runAction('format')} className="btn-glass rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5">
              <AlignLeft className="h-3.5 w-3.5 text-emerald-400" /> Format
            </button>
            <div className="ml-auto flex gap-2">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(code);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="btn-glass rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </button>
              <button onClick={handleDownload} className="btn-glass rounded-xl px-3 py-2 text-xs inline-flex items-center gap-1.5">
                <Download className="h-3.5 w-3.5 text-cyan-400" /> Download
              </button>
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-5">
          <div className="liquid-glass rounded-3xl overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 border-b border-[var(--border-glass)] flex items-center justify-between text-xs">
              <span className="font-mono text-cyan-400 uppercase">{language} Editor</span>
              {language === 'html' && (
                <button
                  onClick={() => setShowPreview((v) => !v)}
                  className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                >
                  <Play className="h-3 w-3" /> {showPreview ? 'Hide Preview' : 'Live Preview'}
                </button>
              )}
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              rows={18}
              className="w-full flex-1 bg-[#08091a] text-slate-100 p-4 font-mono text-[13px] outline-none resize-none leading-relaxed"
            />
          </div>

          <div className="space-y-4">
            {language === 'html' && showPreview && (
              <div className="liquid-glass rounded-3xl overflow-hidden">
                <div className="px-4 py-2 border-b border-[var(--border-glass)] text-xs text-emerald-400 font-semibold">
                  Sandboxed Live HTML Preview
                </div>
                <iframe
                  sandbox="allow-scripts"
                  title="Code preview"
                  srcDoc={code}
                  className="w-full h-64 bg-white"
                />
              </div>
            )}

            <div className="liquid-glass rounded-3xl p-5 min-h-[260px]">
              <div className="text-xs uppercase tracking-wider text-purple-400 font-semibold mb-3">
                Assistant Output
              </div>
              {output ? (
                <MarkdownRenderer content={output} />
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Run Generate, Explain, Debug, Fix Errors, or Format to inspect EATHER AI&apos;s engineering analysis here.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

