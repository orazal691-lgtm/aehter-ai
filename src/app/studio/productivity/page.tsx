'use client';

import { useState } from 'react';
import { Zap, Sparkles, Loader2, Copy, Check } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';

const TEMPLATES = [
  { id: 'meeting', label: 'Meeting Notes → Action Items', placeholder: 'Paste raw meeting transcript or notes...' },
  { id: 'email', label: 'Executive Email Reply', placeholder: 'Paste the email you received and desired reply tone...' },
  { id: 'planner', label: '7-Day Execution / Study Plan', placeholder: 'Describe your goal, deadline, and daily hours available...' },
  { id: 'summarize', label: 'Bullet-Point TL;DR', placeholder: 'Paste long text or notes to distill into executive bullets...' },
];

export default function ProductivityStudioPage() {
  const { user, integrations, toast } = useApp();
  const [selected, setSelected] = useState(TEMPLATES[0].id);
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeTemplate = TEMPLATES.find((t) => t.id === selected) || TEMPLATES[0];

  const handleRun = async () => {
    if (!input.trim() || !user) return;
    setLoading(true);
    try {
      const promptMap: Record<string, string> = {
        meeting: `Convert these meeting notes into: Executive Summary, Decisions Made, Action Items table (Owner | Task | Due Date), and Open Questions:\n\n${input}`,
        email: `Draft a crisp, polite, professional email reply to the context below:\n\n${input}`,
        planner: `Create a realistic structured 7-day plan with daily milestones, priorities, and checkpoints for:\n\n${input}`,
        summarize: `Provide a crisp TL;DR summary followed by 5–7 key takeaway bullets:\n\n${input}`,
      };
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          title: activeTemplate.label,
          docType: 'notes',
          prompt: promptMap[selected],
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Workflow failed', 'error');
        return;
      }
      setOutput(d.content || '');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-yellow-400 font-semibold">
              <Zap className="h-4 w-4" /> AI Productivity
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Workflow Accelerators</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Transform raw notes into action plans, polished email replies, structured schedules, and executive summaries.
            </p>
          </div>
          {!integrations?.llm.configured && (
            <IntegrationBanner
              configured={false}
              label="Productivity AI"
              envHint={integrations?.llm.envHint || 'GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY'}
            />
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelected(t.id)}
              className={`rounded-2xl p-3.5 text-left text-xs font-semibold border transition ${
                selected === t.id
                  ? 'bg-gradient-to-br from-purple-600/30 to-cyan-500/20 border-cyan-400/50 text-[var(--text-primary)]'
                  : 'liquid-glass text-[var(--text-secondary)] border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="liquid-glow-border rounded-3xl p-5 space-y-3">
          <textarea
            rows={7}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={activeTemplate.placeholder}
            className="input-eather w-full rounded-2xl p-4 text-sm resize-y"
          />
          <button
            disabled={loading || !input.trim() || !user}
            onClick={handleRun}
            className="btn-eather rounded-xl px-6 py-2.5 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Run Workflow
          </button>
        </div>

        {output && (
          <div className="liquid-glass rounded-3xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider font-semibold text-cyan-400">Result</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(output);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="btn-glass rounded-lg px-2.5 py-1 text-xs inline-flex items-center gap-1"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />} Copy
              </button>
            </div>
            <MarkdownRenderer content={output} />
          </div>
        )}
      </div>
    </AppShell>
  );
}

