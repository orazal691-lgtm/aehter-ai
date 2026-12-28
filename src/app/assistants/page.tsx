'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bot,
  Plus,
  Trash2,
  Pencil,
  MessageSquare,
  Share2,
  X,
  Loader2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useApp } from '@/components/AppProvider';

interface Assistant {
  id: string;
  name: string;
  description: string;
  instructions: string;
  icon: string;
  accentColor: string;
  modelId: string;
  temperature: number;
  shareEnabled: boolean;
  shareToken: string | null;
}

const ACCENTS: Record<string, string> = {
  purple: 'from-purple-600/35 to-violet-500/20 border-purple-400/35',
  blue: 'from-blue-600/35 to-indigo-500/20 border-blue-400/35',
  cyan: 'from-cyan-500/35 to-teal-500/20 border-cyan-400/35',
  emerald: 'from-emerald-500/35 to-cyan-500/20 border-emerald-400/35',
  rose: 'from-rose-500/35 to-pink-500/20 border-rose-400/35',
};

export default function AssistantsPage() {
  const { user, toast } = useApp();
  const [list, setList] = useState<Assistant[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Assistant | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [modelId, setModelId] = useState('eather-smart');
  const [accentColor, setAccentColor] = useState('purple');
  const [temperature, setTemperature] = useState(0.7);

  const loadList = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    const res = await fetch('/api/assistants');
    if (res.ok) {
      const d = await res.json();
      setList(d.assistants || []);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setInstructions('');
    setModelId('eather-smart');
    setAccentColor('purple');
    setTemperature(0.7);
    setModalOpen(true);
  };

  const openEdit = (a: Assistant) => {
    setEditing(a);
    setName(a.name);
    setDescription(a.description);
    setInstructions(a.instructions);
    setModelId(a.modelId);
    setAccentColor(a.accentColor);
    setTemperature(a.temperature);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { name, description, instructions, modelId, accentColor, temperature };
    const res = await fetch(editing ? `/api/assistants/${editing.id}` : '/api/assistants', {
      method: editing ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Could not save assistant', 'error');
      return;
    }
    toast(editing ? 'Assistant updated!' : 'Custom assistant created!', 'success');
    setModalOpen(false);
    loadList();
  };

  const toggleShare = async (a: Assistant) => {
    const res = await fetch(`/api/assistants/${a.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shareEnabled: !a.shareEnabled }),
    });
    if (res.ok) {
      const d = await res.json();
      toast(
        d.assistant.shareEnabled
          ? 'Private sharing link enabled!'
          : 'Sharing disabled',
        'success'
      );
      loadList();
    }
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-violet-400 font-semibold">
              <Bot className="h-4 w-4" /> Custom AI Assistants
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Build Personal AI Agents</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Save custom system instructions, model preferences, temperature, and privately share assistants you own.
            </p>
          </div>
          <button onClick={openCreate} disabled={!user} className="btn-eather rounded-2xl px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-2">
            <Plus className="h-4 w-4" /> New Assistant
          </button>
        </div>

        {loading ? (
          <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-cyan-400" /></div>
        ) : list.length === 0 ? (
          <div className="liquid-glass rounded-3xl p-14 text-center space-y-3">
            <Bot className="h-12 w-12 text-purple-400 mx-auto opacity-80" />
            <p className="text-sm text-[var(--text-secondary)]">
              Create your first personal assistant — e.g., a Strict Code Reviewer, Interview Coach, or Research Analyst.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {list.map((a) => (
              <div key={a.id} className="liquid-glass rounded-3xl p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div className={`h-11 w-11 rounded-2xl bg-gradient-to-br border flex items-center justify-center ${ACCENTS[a.accentColor] || ACCENTS.purple}`}>
                    <Bot className="h-5 w-5 text-white" />
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => toggleShare(a)} className={`btn-glass p-1.5 rounded-lg ${a.shareEnabled ? 'text-cyan-400' : ''}`} title="Toggle private share link">
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => openEdit(a)} className="btn-glass p-1.5 rounded-lg" title="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={async () => {
                        await fetch(`/api/assistants/${a.id}`, { method: 'DELETE' });
                        setList((p) => p.filter((x) => x.id !== a.id));
                        toast('Assistant deleted', 'info');
                      }}
                      className="btn-glass p-1.5 rounded-lg text-rose-400"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex-1">
                  <h2 className="font-display font-bold text-lg">{a.name}</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{a.description}</p>
                  <div className="mt-2.5 text-[10px] text-[var(--text-muted)] font-mono">
                    {a.modelId} • temp {a.temperature.toFixed(1)}
                  </div>
                </div>
                <Link
                  href={`/chat?assistantId=${a.id}`}
                  className="btn-eather rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Chat with Assistant
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setModalOpen(false)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong max-w-lg w-full rounded-3xl p-6 space-y-4 border border-purple-500/30"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-xl">{editing ? 'Edit Assistant' : 'Create Custom Assistant'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 rounded hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Assistant Name" className="input-eather w-full rounded-xl px-3.5 py-2.5 text-sm" />
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description" className="input-eather w-full rounded-xl px-3.5 py-2.5 text-sm" />
            <textarea required rows={5} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Custom system instructions (role, tone, constraints, formatting rules)..." className="input-eather w-full rounded-xl p-3.5 text-sm" />
            <div className="grid grid-cols-3 gap-2.5">
              <select value={modelId} onChange={(e) => setModelId(e.target.value)} className="input-eather rounded-xl px-2 py-2 text-xs">
                <option value="eather-fast" className="bg-[#0d0e22]">Eather Fast</option>
                <option value="eather-smart" className="bg-[#0d0e22]">Eather Smart</option>
                <option value="eather-pro" className="bg-[#0d0e22]">Eather Pro</option>
                <option value="eather-reasoning" className="bg-[#0d0e22]">Eather Reasoning</option>
                <option value="eather-creative" className="bg-[#0d0e22]">Eather Creative</option>
                <option value="eather-vision" className="bg-[#0d0e22]">Eather Vision</option>
              </select>
              <select value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="input-eather rounded-xl px-2 py-2 text-xs capitalize">
                {Object.keys(ACCENTS).map((c) => (
                  <option key={c} value={c} className="bg-[#0d0e22]">{c}</option>
                ))}
              </select>
              <div className="flex flex-col text-[10px] text-[var(--text-muted)] justify-center">
                <span>Creativity: {temperature.toFixed(1)}</span>
                <input type="range" min="0" max="1.2" step="0.1" value={temperature} onChange={(e) => setTemperature(Number(e.target.value))} className="accent-cyan-400" />
              </div>
            </div>
            <button className="btn-eather w-full rounded-xl py-3 text-sm font-semibold">
              {editing ? 'Save Changes' : 'Create Assistant'}
            </button>
          </form>
        </div>
      )}
    </AppShell>
  );
}

