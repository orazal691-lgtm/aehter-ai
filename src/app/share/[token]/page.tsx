'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { EatherLogo } from '@/components/EatherLogo';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { Loader2, ArrowRight, Lock } from 'lucide-react';

interface SharedConv {
  title: string;
  modelId: string;
  sharePermission: string;
  updatedAt: string;
  user: { name: string };
  messages: Array<{ id: string; role: string; content: string; createdAt: string }>;
}

export default function SharedConversationPage() {
  const params = useParams<{ token: string }>();
  const [conv, setConv] = useState<SharedConv | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/share/${params.token}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Link unavailable.');
        setConv(d.conversation);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.token]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-4 sm:px-8 py-4 border-b border-[var(--border-glass)] liquid-glass-strong flex items-center justify-between">
        <Link href="/">
          <EatherLogo size={28} />
        </Link>
        <Link href="/chat" className="btn-eather rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
          Open EATHER AI <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </header>
      <main className="max-w-4xl w-full mx-auto px-4 py-10 flex-1">
        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
          </div>
        ) : error || !conv ? (
          <div className="liquid-glass rounded-3xl p-10 text-center space-y-3">
            <Lock className="h-10 w-10 text-rose-400 mx-auto" />
            <h1 className="font-display text-2xl font-bold">Link Unavailable</h1>
            <p className="text-sm text-[var(--text-secondary)]">{error}</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="liquid-glass rounded-2xl p-5">
              <div className="text-[11px] uppercase tracking-widest text-cyan-400 font-semibold">
                Shared by {conv.user.name} • {conv.sharePermission === 'CONTINUE' ? 'View & Continue' : 'View Only'}
              </div>
              <h1 className="font-display text-2xl font-bold mt-1">{conv.title}</h1>
            </div>
            <div className="space-y-4">
              {conv.messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-3xl p-5 ${
                    m.role === 'user'
                      ? 'bg-purple-600/20 border border-purple-400/30 ml-auto max-w-[85%]'
                      : 'liquid-glass max-w-[92%]'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="text-sm whitespace-pre-wrap">{m.content}</p>
                  ) : (
                    <MarkdownRenderer content={m.content} />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

