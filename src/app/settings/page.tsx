'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User,
  Palette,
  Globe,
  Bell,
  Sparkles,
  Shield,
  Download,
  Trash2,
  LogOut,
  Upload,
  CreditCard,
  Loader2,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useApp } from '@/components/AppProvider';
import { LOCALE_OPTIONS, type Locale } from '@/lib/i18n';

type Tab = 'general' | 'appearance' | 'notifications' | 'personalization' | 'security' | 'data';

interface SessionRow {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  lastSeenAt: string;
  createdAt: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, refreshUser, theme, setTheme, animatedBg, setAnimatedBg, locale, setLocale, toast } =
    useApp();

  const [tab, setTab] = useState<Tab>('general');
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyUsageAlerts, setNotifyUsageAlerts] = useState(true);
  const [notifyWorkspaces, setNotifyWorkspaces] = useState(true);
  const [temporaryDefault, setTemporaryDefault] = useState(false);

  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState('');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setBio(user.profile?.bio || '');
    setCustomInstructions(user.profile?.customInstructions || '');
    setNotifyEmail(user.profile?.notifyEmail ?? true);
    setNotifyUsageAlerts(user.profile?.notifyUsageAlerts ?? true);
    setNotifyWorkspaces(user.profile?.notifyWorkspaces ?? true);
    setTemporaryDefault(Boolean(user.profile?.temporaryDefault));
    setTwoFactorEnabled(Boolean(user.twoFactorEnabled));
  }, [user]);

  const loadSecurity = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/user/security');
    if (res.ok) {
      const d = await res.json();
      setSessions(d.sessions || []);
      setCurrentSessionId(d.currentSessionId || '');
      setTwoFactorEnabled(Boolean(d.twoFactorEnabled));
    }
  }, [user]);

  useEffect(() => {
    if (tab === 'security') loadSecurity();
  }, [tab, loadSecurity]);

  const saveProfile = async (fields: Record<string, unknown>) => {
    setSaving(true);
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      });
      if (res.ok) {
        await refreshUser();
        toast('Settings saved!', 'success');
      } else {
        toast('Could not save settings', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('avatar', file);
    const res = await fetch('/api/user/profile', { method: 'POST', body: fd });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Avatar upload failed', 'error');
      return;
    }
    await refreshUser();
    toast('Profile picture updated!', 'success');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/user/security', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Could not update password', 'error');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    toast('Password updated successfully!', 'success');
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/user/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: deleteConfirm, password: deletePassword }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast(d.error || 'Could not delete account', 'error');
      return;
    }
    await refreshUser();
    toast('Account deleted permanently.', 'info');
    router.push('/');
  };

  const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'general', label: 'General & Profile', icon: <User className="h-4 w-4" /> },
    { id: 'appearance', label: 'Appearance & Language', icon: <Palette className="h-4 w-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { id: 'personalization', label: 'Personalization & Privacy', icon: <Sparkles className="h-4 w-4" /> },
    { id: 'security', label: 'Security & Sessions', icon: <Shield className="h-4 w-4" /> },
    { id: 'data', label: 'Data Export & Account', icon: <Download className="h-4 w-4" /> },
  ];

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-cyan-400 font-semibold">User Dashboard &amp; Settings</div>
            <h1 className="font-display text-3xl font-bold mt-1">Manage Your Private Account</h1>
          </div>
          {user && (
            <button
              onClick={async () => {
                await fetch('/api/auth/logout', { method: 'POST' });
                await refreshUser();
                router.push('/');
              }}
              className="btn-glass rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" /> Log Out
            </button>
          )}
        </div>

        {!user ? (
          <div className="liquid-glass rounded-3xl p-12 text-center space-y-4">
            <p className="text-sm text-[var(--text-secondary)]">Sign in to manage your profile, security, privacy, and data exports.</p>
            <Link href="/auth" className="btn-eather inline-flex rounded-xl px-6 py-2.5 text-sm font-semibold">
              Sign In
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-3 space-y-1.5">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`w-full flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-semibold transition border ${
                    tab === t.id
                      ? 'bg-gradient-to-r from-purple-600/28 to-cyan-500/20 border-cyan-400/45 text-[var(--text-primary)]'
                      : 'liquid-glass border-transparent text-[var(--text-secondary)] hover:bg-white/10'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
              <Link href="/subscription" className="w-full flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-semibold liquid-glass border-transparent text-emerald-400 hover:bg-white/10">
                <CreditCard className="h-4 w-4" />
                <span>Billing &amp; Usage ({user.plan})</span>
              </Link>
            </div>

            <div className="lg:col-span-9 liquid-glass rounded-3xl p-6 space-y-6">
              {tab === 'general' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-4">
                    {user.profile?.avatarUrl ? (
                      <img src={user.profile.avatarUrl} alt={user.name} className="h-16 w-16 rounded-full object-cover border-2 border-cyan-400/50" />
                    ) : (
                      <div className="h-16 w-16 rounded-full bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center text-white font-bold text-xl">
                        {user.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <label className="btn-glass rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="h-3.5 w-3.5 text-cyan-400" /> Upload Avatar
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAvatarUpload} />
                    </label>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-[var(--text-muted)]">Full Name</label>
                      <input value={name} onChange={(e) => setName(e.target.value)} className="input-eather w-full rounded-xl px-3.5 py-2.5 text-sm mt-1" />
                    </div>
                    <div>
                      <label className="text-xs text-[var(--text-muted)]">Email Address</label>
                      <input disabled value={user.email} className="input-eather w-full rounded-xl px-3.5 py-2.5 text-sm mt-1 opacity-70" />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-[var(--text-muted)]">Bio</label>
                    <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell EATHER AI a bit about your role or goals..." className="input-eather w-full rounded-xl p-3.5 text-sm mt-1" />
                  </div>
                  <button disabled={saving} onClick={() => saveProfile({ name, bio })} className="btn-eather rounded-xl px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-2">
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Profile
                  </button>
                </div>
              )}

              {tab === 'appearance' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-display font-bold text-lg mb-3">Theme Mode</h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {(['dark', 'light'] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => setTheme(m)}
                          className={`rounded-2xl p-4 text-left border transition ${
                            theme === m ? 'border-cyan-400 bg-cyan-500/15' : 'liquid-glass border-transparent'
                          }`}
                        >
                          <div className="font-semibold capitalize">{m} Mode</div>
                          <div className="text-xs text-[var(--text-muted)] mt-0.5">
                            {m === 'dark' ? 'Deep obsidian liquid glass with neon aurora glow' : 'Crisp frosted glass with luminous daylight contrast'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between rounded-2xl p-4 bg-white/5 border border-[var(--border-glass)] cursor-pointer">
                    <div>
                      <div className="text-sm font-semibold">Animated Galaxy Particles &amp; Aurora</div>
                      <div className="text-xs text-[var(--text-muted)]">Disable for minimal motion or battery savings</div>
                    </div>
                    <input type="checkbox" checked={animatedBg} onChange={(e) => setAnimatedBg(e.target.checked)} className="h-4 w-4 accent-cyan-400" />
                  </label>

                  <div>
                    <h3 className="font-display font-bold text-lg mb-2 flex items-center gap-2">
                      <Globe className="h-4 w-4 text-cyan-400" /> Language
                    </h3>
                    <select
                      value={locale}
                      onChange={(e) => setLocale(e.target.value as Locale)}
                      className="input-eather rounded-xl px-4 py-2.5 text-sm min-w-[220px]"
                    >
                      {LOCALE_OPTIONS.map((l) => (
                        <option key={l.code} value={l.code} className="bg-[#0d0e22]">
                          {l.native} ({l.label})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {tab === 'notifications' && (
                <div className="space-y-3">
                  {[
                    { label: 'Email Notifications', desc: 'Security alerts, verification emails, and billing confirmations', checked: notifyEmail, set: setNotifyEmail },
                    { label: 'Usage Limit Alerts', desc: 'Notify when nearing daily or monthly quota limits', checked: notifyUsageAlerts, set: setNotifyUsageAlerts },
                    { label: 'Workspace Invitations & Activity', desc: 'Alerts for team invitations and shared resources', checked: notifyWorkspaces, set: setNotifyWorkspaces },
                  ].map((item) => (
                    <label key={item.label} className="flex items-center justify-between rounded-2xl p-4 bg-white/5 border border-[var(--border-glass)] cursor-pointer">
                      <div>
                        <div className="text-sm font-semibold">{item.label}</div>
                        <div className="text-xs text-[var(--text-muted)]">{item.desc}</div>
                      </div>
                      <input type="checkbox" checked={item.checked} onChange={(e) => item.set(e.target.checked)} className="h-4 w-4 accent-purple-500" />
                    </label>
                  ))}
                  <button
                    onClick={() => saveProfile({ notifyEmail, notifyUsageAlerts, notifyWorkspaces })}
                    className="btn-eather rounded-xl px-5 py-2.5 text-sm font-semibold mt-2"
                  >
                    Save Notification Preferences
                  </button>
                </div>
              )}

              {tab === 'personalization' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-lg">Custom AI Instructions</h3>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Applied automatically across all your EATHER AI conversations to tailor tone, depth, and format.
                    </p>
                    <textarea
                      rows={6}
                      value={customInstructions}
                      onChange={(e) => setCustomInstructions(e.target.value)}
                      placeholder="Example: Prefer concise explanations, show TypeScript examples, and explain trade-offs clearly."
                      className="input-eather w-full rounded-2xl p-4 text-sm mt-3"
                    />
                  </div>
                  <label className="flex items-center justify-between rounded-2xl p-4 bg-white/5 border border-[var(--border-glass)] cursor-pointer">
                    <div>
                      <div className="text-sm font-semibold">Default to Temporary Chat Mode</div>
                      <div className="text-xs text-[var(--text-muted)]">Start new chats without saving messages to history</div>
                    </div>
                    <input type="checkbox" checked={temporaryDefault} onChange={(e) => setTemporaryDefault(e.target.checked)} className="h-4 w-4 accent-cyan-400" />
                  </label>
                  <button onClick={() => saveProfile({ customInstructions, temporaryDefault })} className="btn-eather rounded-xl px-5 py-2.5 text-sm font-semibold">
                    Save Personalization
                  </button>
                </div>
              )}

              {tab === 'security' && (
                <div className="space-y-6">
                  <label className="flex items-center justify-between rounded-2xl p-4 bg-white/5 border border-[var(--border-glass)] cursor-pointer">
                    <div>
                      <div className="text-sm font-semibold">Two-Step Email Verification (2FA)</div>
                      <div className="text-xs text-[var(--text-muted)]">Require a 6-digit emailed OTP code on every login</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={twoFactorEnabled}
                      onChange={async (e) => {
                        const next = e.target.checked;
                        const res = await fetch('/api/user/security', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ twoFactorEnabled: next }),
                        });
                        if (res.ok) {
                          setTwoFactorEnabled(next);
                          toast(next ? 'Two-step verification enabled' : 'Two-step verification disabled', 'success');
                        }
                      }}
                      className="h-4 w-4 accent-emerald-400"
                    />
                  </label>

                  <form onSubmit={handleChangePassword} className="space-y-3 border-t border-[var(--border-glass)] pt-4">
                    <h3 className="font-display font-bold text-base">Change Password</h3>
                    <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" className="input-eather w-full max-w-sm rounded-xl px-3.5 py-2 text-sm block" />
                    <input required type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (8+ chars, letter & number)" className="input-eather w-full max-w-sm rounded-xl px-3.5 py-2 text-sm block" />
                    <button className="btn-glass rounded-xl px-4 py-2 text-xs font-semibold">Update Password</button>
                  </form>

                  <div className="space-y-3 border-t border-[var(--border-glass)] pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-base">Active Sessions ({sessions.length})</h3>
                      {sessions.length > 1 && (
                        <button
                          onClick={async () => {
                            await fetch('/api/user/security?sessionId=others', { method: 'DELETE' });
                            loadSecurity();
                            toast('Signed out all other sessions', 'info');
                          }}
                          className="text-xs text-rose-400 hover:underline"
                        >
                          Sign out other sessions
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {sessions.map((s) => (
                        <div key={s.id} className="rounded-xl p-3 bg-white/5 border border-[var(--border-glass)] flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium truncate">
                              {s.userAgent || 'Browser Session'}
                              {s.id === currentSessionId && (
                                <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">Current</span>
                              )}
                            </div>
                            <div className="text-[var(--text-muted)]">IP: {s.ipAddress || 'local'} • Active {new Date(s.lastSeenAt).toLocaleString()}</div>
                          </div>
                          {s.id !== currentSessionId && (
                            <button
                              onClick={async () => {
                                await fetch(`/api/user/security?sessionId=${s.id}`, { method: 'DELETE' });
                                loadSecurity();
                              }}
                              className="btn-glass px-2.5 py-1 rounded-lg text-rose-400"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'data' && (
                <div className="space-y-6">
                  <div className="rounded-2xl p-5 bg-white/5 border border-[var(--border-glass)] space-y-3">
                    <h3 className="font-display font-bold text-lg">Export Your Data</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Download a complete JSON archive of your profile, conversations, messages, documents, presentations, custom assistants, research notes, and learning items.
                    </p>
                    <a href="/api/user/export" className="btn-eather inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold">
                      <Download className="h-4 w-4" /> Export All Data (JSON)
                    </a>
                  </div>

                  <form onSubmit={handleDeleteAccount} className="rounded-2xl p-5 bg-rose-950/25 border border-rose-500/35 space-y-3">
                    <h3 className="font-display font-bold text-lg text-rose-300 flex items-center gap-2">
                      <Trash2 className="h-5 w-5" /> Delete Account Permanently
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      This permanently deletes your account, conversations, files, images, videos, presentations, and workspaces. This cannot be undone.
                    </p>
                    <input
                      value={deleteConfirm}
                      onChange={(e) => setDeleteConfirm(e.target.value)}
                      placeholder="Type DELETE to confirm"
                      className="input-eather w-full max-w-xs rounded-xl px-3.5 py-2 text-sm block"
                    />
                    <input
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Current password (if email account)"
                      className="input-eather w-full max-w-xs rounded-xl px-3.5 py-2 text-sm block"
                    />
                    <button
                      disabled={deleteConfirm !== 'DELETE'}
                      className="rounded-xl px-5 py-2.5 text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-40"
                    >
                      Permanently Delete Account
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

