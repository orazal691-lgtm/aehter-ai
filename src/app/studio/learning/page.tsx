'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  GraduationCap,
  Sparkles,
  Loader2,
  Trash2,
  CheckCircle2,
  RotateCw,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface Flashcard {
  front: string;
  back: string;
  hint?: string;
}

interface LearningRow {
  id: string;
  kind: string;
  subject: string;
  title: string;
  payloadJson: string;
  createdAt: string;
}

const SUBJECTS = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'History', 'Computer Science', 'Languages', 'Economics'];

export default function LearningStudioPage() {
  const { user, integrations, toast } = useApp();
  const [kind, setKind] = useState<'explain' | 'quiz' | 'flashcards' | 'vocab' | 'notes'>('quiz');
  const [subject, setSubject] = useState('Mathematics');
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);

  const [items, setItems] = useState<LearningRow[]>([]);
  const [active, setActive] = useState<LearningRow | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});

  const loadItems = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/learning');
    if (res.ok) {
      const d = await res.json();
      setItems(d.items || []);
      if (!active && d.items?.length) setActive(d.items[0]);
    }
  }, [user, active]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setAnswers({});
    setFlipped({});
    try {
      const res = await fetch('/api/learning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, subject, level, topic, count: 5 }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Could not generate study material', 'error');
        return;
      }
      setActive(d.item);
      setItems((p) => [d.item, ...p]);
      toast('Study material ready!', 'success');
    } finally {
      setLoading(false);
    }
  };

  const payload = (() => {
    if (!active) return null;
    try {
      return JSON.parse(active.payloadJson);
    } catch {
      return null;
    }
  })();

  const quizQuestions: QuizQuestion[] = payload?.questions || [];
  const flashcards: Flashcard[] = payload?.cards || [];
  const quizScore = quizQuestions.reduce(
    (sum, q, i) => sum + (answers[i] === q.correctIndex ? 1 : 0),
    0
  );

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-teal-400 font-semibold">
              <GraduationCap className="h-4 w-4" /> AI Learning Assistant
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Interactive Tutoring, Quizzes &amp; Flashcards</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Homework assistance, step-by-step math &amp; science explanations, vocabulary decks, study notes, quizzes, and flip flashcards.
            </p>
          </div>
          {!integrations?.llm.configured && (
            <IntegrationBanner
              configured={false}
              label="AI Tutor Engine"
              envHint={integrations?.llm.envHint || 'GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY'}
            />
          )}
        </div>

        <form onSubmit={handleGenerate} className="liquid-glow-border rounded-3xl p-4 grid md:grid-cols-12 gap-3 items-center">
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="input-eather md:col-span-2 rounded-xl px-3 py-2.5 text-xs">
            <option value="quiz" className="bg-[#0d0e22]">Interactive Quiz</option>
            <option value="flashcards" className="bg-[#0d0e22]">Flashcards</option>
            <option value="vocab" className="bg-[#0d0e22]">Vocabulary Deck</option>
            <option value="explain" className="bg-[#0d0e22]">Step-by-Step Tutor</option>
            <option value="notes" className="bg-[#0d0e22]">Study Notes</option>
          </select>
          <select value={subject} onChange={(e) => setSubject(e.target.value)} className="input-eather md:col-span-2 rounded-xl px-3 py-2.5 text-xs">
            {SUBJECTS.map((s) => (
              <option key={s} value={s} className="bg-[#0d0e22]">{s}</option>
            ))}
          </select>
          <select value={level} onChange={(e) => setLevel(e.target.value as typeof level)} className="input-eather md:col-span-2 rounded-xl px-3 py-2.5 text-xs">
            <option value="beginner" className="bg-[#0d0e22]">Beginner</option>
            <option value="intermediate" className="bg-[#0d0e22]">Intermediate</option>
            <option value="advanced" className="bg-[#0d0e22]">Advanced</option>
          </select>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic or homework problem..."
            className="input-eather md:col-span-4 rounded-xl px-4 py-2.5 text-sm"
          />
          <button
            disabled={loading || !topic.trim() || !user}
            className="btn-eather md:col-span-2 rounded-xl py-2.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate
          </button>
        </form>

        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-3 space-y-1.5 max-h-[62vh] overflow-y-auto">
            {items.map((it) => (
              <div
                key={it.id}
                onClick={() => {
                  setActive(it);
                  setAnswers({});
                  setFlipped({});
                }}
                className={`rounded-2xl p-3 cursor-pointer border flex items-center justify-between gap-2 ${
                  active?.id === it.id ? 'bg-teal-500/20 border-teal-400/45' : 'liquid-glass border-transparent hover:border-white/20'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{it.title}</div>
                  <div className="text-[10px] text-[var(--text-muted)] capitalize">{it.subject} • {it.kind}</div>
                </div>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    await fetch(`/api/learning?id=${it.id}`, { method: 'DELETE' });
                    setItems((p) => p.filter((x) => x.id !== it.id));
                    if (active?.id === it.id) setActive(null);
                  }}
                  className="p-1 text-rose-400 hover:bg-rose-500/20 rounded"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="lg:col-span-9">
            {!active ? (
              <div className="liquid-glass rounded-3xl p-14 text-center text-sm text-[var(--text-secondary)]">
                Generate a quiz, flashcard deck, vocabulary builder, study notes, or step-by-step explanation to begin learning!
              </div>
            ) : active.kind === 'quiz' && quizQuestions.length > 0 ? (
              <div className="space-y-4">
                <div className="liquid-glass rounded-2xl p-4 flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-bold text-xl">{active.title}</h2>
                    <div className="text-xs text-teal-400">{active.subject} Quiz</div>
                  </div>
                  <div className="text-sm font-bold text-cyan-400 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" /> Score: {quizScore} / {quizQuestions.length}
                  </div>
                </div>
                {quizQuestions.map((q, qi) => {
                  const chosen = answers[qi];
                  return (
                    <div key={qi} className="liquid-glass rounded-2xl p-5 space-y-3">
                      <div className="font-semibold text-sm">{qi + 1}. {q.question}</div>
                      <div className="grid sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oi) => {
                          const isSelected = chosen === oi;
                          const isRight = oi === q.correctIndex;
                          let cls = 'btn-glass';
                          if (chosen !== undefined) {
                            if (isRight) cls = 'bg-emerald-500/25 border border-emerald-400 text-emerald-100';
                            else if (isSelected) cls = 'bg-rose-500/25 border border-rose-400 text-rose-100';
                          }
                          return (
                            <button
                              key={oi}
                              onClick={() => setAnswers((p) => ({ ...p, [qi]: oi }))}
                              className={`${cls} rounded-xl px-3.5 py-2.5 text-left text-xs transition`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {chosen !== undefined && (
                        <p className="text-xs text-cyan-200 bg-cyan-500/10 rounded-xl p-2.5">{q.explanation}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (active.kind === 'flashcards' || active.kind === 'vocab') && flashcards.length > 0 ? (
              <div className="space-y-4">
                <h2 className="font-display font-bold text-xl">{active.title}</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  {flashcards.map((card, i) => {
                    const isFlipped = Boolean(flipped[i]);
                    return (
                      <button
                        key={i}
                        onClick={() => setFlipped((p) => ({ ...p, [i]: !p[i] }))}
                        className={`rounded-3xl p-6 min-h-[160px] text-left flex flex-col justify-between transition border ${
                          isFlipped
                            ? 'bg-gradient-to-br from-teal-600/25 to-cyan-500/20 border-cyan-400/50'
                            : 'liquid-glow-border'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-cyan-400 font-semibold">
                          <span>{isFlipped ? 'Answer' : 'Front'}</span>
                          <RotateCw className="h-3.5 w-3.5" />
                        </div>
                        <div className="text-sm font-medium my-3 leading-relaxed">
                          {isFlipped ? card.back : card.front}
                        </div>
                        {!isFlipped && card.hint && (
                          <div className="text-[11px] text-[var(--text-muted)]">Hint: {card.hint}</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="liquid-glass rounded-3xl p-6 space-y-3">
                <h2 className="font-display font-bold text-2xl">{active.title}</h2>
                <MarkdownRenderer content={payload?.markdown || ''} />
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

