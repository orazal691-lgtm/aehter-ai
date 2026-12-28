'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Plus,
  UserPlus,
  Trash2,
  BarChart3,
  MessageSquare,
  Bot,
  Copy,
  Lock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import { useApp } from '@/components/AppProvider';

interface TeamSummary {
  id: string;
  name: string;
  ownerId: string;
  owner: { id: string; name: string; email: string };
  members: Array<{ id: string; role: string; user: { id: string; name: string; email: string } }>;
  workspaces: Array<{
    id: string;
    name: string;
    description: string | null;
    _count: { conversations: number; assistants: number; documents: number };
  }>;
  invitations: Array<{ id: string; email: string; role: string; token: string }>;
}

interface WorkspaceDetail {
  workspace: {
    id: string;
    name: string;
    description: string | null;
    monthlyCap: number;
    team: TeamSummary;
  };
  myRole: string;
  conversations: Array<{ id: string; title: string; updatedAt: string; user: { name: string } }>;
  assistants: Array<{ id: string; name: string; description: string }>;
  analytics: Array<{ feature: string; units: number; tokens: number }>;
}

export default function WorkspacesPage() {
  const { user, toast } = useApp();
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [canCreate, setCanCreate] = useState(false);
  const [selectedWsId, setSelectedWsId] = useState<string | null>(null);
  const [detail, setDetail] = useState<WorkspaceDetail | null>(null);

  const [teamName, setTeamName] = useState('');
  const [wsName, setWsName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'MEMBER' | 'EDITOR'>('MEMBER');
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);

  const loadTeams = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/workspaces');
    if (res.ok) {
      const d = await res.json();
      setTeams(d.teams || []);
      setCanCreate(Boolean(d.canCreate));
      if (!selectedWsId && d.teams?.[0]?.workspaces?.[0]?.id) {
        setSelectedWsId(d.teams[0].workspaces[0].id);
      }
    }
  }, [user, selectedWsId]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/workspaces/${id}`);
    if (res.ok) {
      const d = await res.json();
      setDetail(d);
    }
  }, []);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  useEffect(() => {
    if (selectedWsId) loadDetail(selectedWsId);
  }, [selectedWsId, loadDetail]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamName, workspaceName: wsName || 'General' }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Could not create workspace', 'error');
      return;
    }
    setTeamName('');
    setWsName('');
    toast('Team workspace created!', 'success');
    loadTeams();
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWsId) return;
    const res = await fetch(`/api/workspaces/${selectedWsId}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Invitation failed', 'error');
      return;
    }
    setInviteEmail('');
    setLastInviteUrl(d.inviteUrl);
    toast(d.emailSent ? 'Invitation email sent!' : 'Invite link generated! Share it securely.', 'success');
    loadDetail(selectedWsId);
  };

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-blue-400 font-semibold">
              <Users className="h-4 w-4" /> Team Workspaces
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Collaborate Within Your Team</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Workspace-scoped sharing, member roles, team assistants, usage analytics, and centralized billing for Business teams.
            </p>
          </div>
          {!canCreate && (
            <Link href="/subscription" className="btn-eather rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" /> Upgrade to Business
            </Link>
          )}
        </div>

        {/* Create Workspace Form (Business Plan) */}
        {canCreate && (
          <form onSubmit={handleCreate} className="liquid-glow-border rounded-3xl p-4 flex flex-col sm:flex-row gap-3">
            <input required value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="Team Name (e.g., Nova Labs)" className="input-eather flex-1 rounded-xl px-4 py-2.5 text-sm" />
            <input value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder="Workspace Name (default: General)" className="input-eather flex-1 rounded-xl px-4 py-2.5 text-sm" />
            <button className="btn-eather rounded-xl px-5 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5">
              <Plus className="h-4 w-4" /> Create Team
            </button>
          </form>
        )}

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Team list */}
          <div className="lg:col-span-3 space-y-2">
            {teams.length === 0 ? (
              <div className="liquid-glass rounded-2xl p-6 text-center text-xs text-[var(--text-muted)]">
                {canCreate
                  ? 'Create your first team workspace above.'
                  : 'Business subscribers can create team workspaces, or accept an invite link from a team owner.'}
              </div>
            ) : (
              teams.map((t) =>
                t.workspaces.map((ws) => (
                  <button
                    key={ws.id}
                    onClick={() => setSelectedWsId(ws.id)}
                    className={`w-full text-left rounded-2xl p-3.5 border transition ${
                      selectedWsId === ws.id
                        ? 'bg-blue-600/25 border-cyan-400/50'
                        : 'liquid-glass border-transparent hover:border-white/20'
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-cyan-400 font-semibold">{t.name}</div>
                    <div className="font-display font-bold text-sm mt-0.5">{ws.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-1">
                      {t.members.length} members • {ws._count.conversations} chats
                    </div>
                  </button>
                ))
              )
            )}
          </div>

          {/* Detail pane */}
          <div className="lg:col-span-9 space-y-5">
            {!detail ? (
              <div className="liquid-glass rounded-3xl p-14 text-center text-sm text-[var(--text-secondary)]">
                Select or create a workspace to manage members, view analytics, and share conversations.
              </div>
            ) : (
              <>
                <div className="liquid-glass rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-cyan-400 font-semibold">
                      {detail.workspace.team.name} • Your Role: {detail.myRole}
                    </div>
                    <h2 className="font-display text-2xl font-bold">{detail.workspace.name}</h2>
                  </div>
                  <Link href="/subscription" className="btn-glass rounded-xl px-3.5 py-2 text-xs font-semibold">
                    Centralized Team Billing
                  </Link>
                </div>

                {/* Members & Invitations */}
                <div className="liquid-glass rounded-3xl p-5 space-y-4">
                  <h3 className="font-display font-bold text-base">Team Members ({detail.workspace.team.members.length})</h3>
                  {detail.myRole === 'OWNER' && (
                    <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
                      <input required type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="Invite member by email..." className="input-eather flex-1 rounded-xl px-3.5 py-2 text-xs" />
                      <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as 'MEMBER' | 'EDITOR')} className="input-eather rounded-xl px-3 py-2 text-xs">
                        <option value="MEMBER" className="bg-[#0d0e22]">Member</option>
                        <option value="EDITOR" className="bg-[#0d0e22]">Editor</option>
                      </select>
                      <button className="btn-eather rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
                        <UserPlus className="h-3.5 w-3.5" /> Invite
                      </button>
                    </form>
                  )}

                  {lastInviteUrl && (
                    <div className="rounded-xl p-2.5 bg-cyan-500/10 border border-cyan-400/30 flex items-center gap-2 text-xs">
                      <span className="truncate flex-1 font-mono">{lastInviteUrl}</span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(lastInviteUrl);
                          toast('Invite link copied!', 'success');
                        }}
                        className="text-cyan-400 inline-flex items-center gap-1 font-semibold"
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    {detail.workspace.team.members.map((m) => (
                      <div key={m.id} className="rounded-xl px-3.5 py-2.5 bg-white/5 border border-[var(--border-glass)] flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold">{m.user.name}</div>
                          <div className="text-[var(--text-muted)]">{m.user.email}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          {detail.myRole === 'OWNER' && m.role !== 'OWNER' ? (
                            <>
                              <select
                                value={m.role}
                                onChange={async (e) => {
                                  await fetch(`/api/workspaces/${detail.workspace.id}/members`, {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ memberId: m.id, role: e.target.value }),
                                  });
                                  loadDetail(detail.workspace.id);
                                }}
                                className="input-eather rounded-lg px-2 py-1 text-[11px]"
                              >
                                <option value="MEMBER" className="bg-[#0d0e22]">MEMBER</option>
                                <option value="EDITOR" className="bg-[#0d0e22]">EDITOR</option>
                              </select>
                              <button
                                onClick={async () => {
                                  await fetch(`/api/workspaces/${detail.workspace.id}/members?memberId=${m.id}`, { method: 'DELETE' });
                                  loadDetail(detail.workspace.id);
                                }}
                                className="p-1.5 text-rose-400 hover:bg-rose-500/20 rounded-lg"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-semibold text-[10px]">
                              {m.role}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Usage Analytics */}
                <div className="liquid-glass rounded-3xl p-5 space-y-3">
                  <h3 className="font-display font-bold text-base flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-cyan-400" /> Workspace Usage Analytics (This Month)
                  </h3>
                  {detail.analytics.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-6 text-center">No workspace usage recorded yet this month.</p>
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={detail.analytics}>
                          <XAxis dataKey="feature" stroke="#94a3b8" fontSize={12} />
                          <YAxis stroke="#94a3b8" fontSize={12} />
                          <Tooltip contentStyle={{ background: '#0d0e22', border: '1px solid #334155', borderRadius: 12 }} />
                          <Bar dataKey="units" fill="#22d3ee" radius={[8, 8, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {/* Shared Conversations & Team Assistants */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="liquid-glass rounded-3xl p-5 space-y-2.5">
                    <h3 className="font-display font-bold text-sm flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-purple-400" /> Shared Conversations
                    </h3>
                    {detail.conversations.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No shared conversations yet.</p>
                    ) : (
                      detail.conversations.map((c) => (
                        <Link key={c.id} href={`/chat?c=${c.id}`} className="block rounded-xl p-2.5 bg-white/5 hover:bg-white/10 text-xs">
                          <div className="font-semibold truncate">{c.title}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">by {c.user.name}</div>
                        </Link>
                      ))
                    )}
                  </div>

                  <div className="liquid-glass rounded-3xl p-5 space-y-2.5">
                    <h3 className="font-display font-bold text-sm flex items-center gap-2">
                      <Bot className="h-4 w-4 text-cyan-400" /> Team AI Assistants
                    </h3>
                    {detail.assistants.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No team assistants yet.</p>
                    ) : (
                      detail.assistants.map((a) => (
                        <Link key={a.id} href={`/chat?assistantId=${a.id}`} className="block rounded-xl p-2.5 bg-white/5 hover:bg-white/10 text-xs">
                          <div className="font-semibold">{a.name}</div>
                          <div className="text-[10px] text-[var(--text-muted)] line-clamp-1">{a.description}</div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

