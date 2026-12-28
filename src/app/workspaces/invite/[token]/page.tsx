'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Users, Loader2, Check, X } from 'lucide-react';
import { EatherLogo } from '@/components/EatherLogo';
import { useApp } from '@/components/AppProvider';

export default function WorkspaceInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { user, toast } = useApp();
  const [invite, setInvite] = useState<{
    teamName: string;
    inviterName: string;
    role: string;
    email: string;
    status: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/workspaces/invite/${params.token}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Invite not found.');
        setInvite(d.invitation);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [params.token]);

  const respond = async (decision: 'accept' | 'decline') => {
    const res = await fetch(`/api/workspaces/invite/${params.token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Please sign in first', 'error');
      if (res.status === 401) router.push('/auth');
      return;
    }
    toast(decision === 'accept' ? 'Joined workspace!' : 'Invitation declined', 'success');
    router.push('/workspaces');
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="liquid-glow-border max-w-md w-full rounded-3xl p-8 text-center space-y-5">
        <div className="flex justify-center"><EatherLogo size={36} /></div>
        {loading ? (
          <Loader2 className="h-6 w-6 animate-spin text-cyan-400 mx-auto" />
        ) : error || !invite ? (
          <p className="text-sm text-rose-300">{error}</p>
        ) : (
          <>
            <Users className="h-10 w-10 text-cyan-400 mx-auto" />
            <h1 className="font-display text-2xl font-bold">Join {invite.teamName}</h1>
            <p className="text-sm text-[var(--text-secondary)]">
              <strong>{invite.inviterName}</strong> invited you to collaborate as <strong>{invite.role}</strong>.
            </p>
            {!user ? (
              <Link href="/auth" className="btn-eather block w-full rounded-xl py-3 text-sm font-semibold">
                Sign In to Accept
              </Link>
            ) : (
              <div className="flex gap-3">
                <button onClick={() => respond('decline')} className="btn-glass flex-1 rounded-xl py-2.5 text-sm inline-flex items-center justify-center gap-1.5">
                  <X className="h-4 w-4" /> Decline
                </button>
                <button onClick={() => respond('accept')} className="btn-eather flex-1 rounded-xl py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5">
                  <Check className="h-4 w-4" /> Accept
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

