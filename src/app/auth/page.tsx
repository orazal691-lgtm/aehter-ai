'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sun,
  Moon,
  RefreshCw,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Check,
  X,
} from 'lucide-react';
import { EatherLogo } from '@/components/EatherLogo';
import { EatherOrb3D } from '@/components/EatherOrb3D';
import { useApp } from '@/components/AppProvider';
import { clearAllGuestChats, loadGuestChats } from '@/lib/guest-chat-storage';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type AuthMode = 'login' | 'register' | 'otp' | 'forgot' | 'reset';

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: 'bg-white/10' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-400' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-blue-400' };
  return { score: 4, label: 'Strong', color: 'bg-emerald-400' };
}

function AuthContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, refreshUser, integrations, theme, toggleTheme, toast } = useApp();

  const [mode, setMode] = useState<AuthMode>(
    params.get('mode') === 'register' ? 'register' : 'login'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [otpPurpose, setOtpPurpose] = useState<'EMAIL_VERIFY' | 'TWO_FACTOR'>('EMAIL_VERIFY');
  const [otpCode, setOtpCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [expiryTimer, setExpiryTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [googleRedirecting, setGoogleRedirecting] = useState(false);
  const [showGoogleGuide, setShowGoogleGuide] = useState(false);
  const [pendingGuestChats, setPendingGuestChats] = useState(0);
  const [pendingGuestCount, setPendingGuestCount] = useState(0);
  const [error, setError] = useState<string | null>(params.get('error'));
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const drafts = loadGuestChats();
    if (drafts.length > 0) {
      setPendingGuestChats(drafts.length);
      setPendingGuestCount(drafts.reduce((sum, item) => sum + item.messages.length, 0));
    }
  }, []);

  const migratePendingGuestChat = useCallback(async (): Promise<string | null> => {
    const drafts = loadGuestChats();
    if (drafts.length === 0) return null;
    try {
      const res = await fetch('/api/guest/migrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversations: drafts.map((draft) => ({
            key: draft.key,
            batchId: draft.batchId,
            title: draft.title,
            modelId: draft.modelId,
            messages: draft.messages.map((m) => ({
              role: m.role,
              content: m.content,
              modelId: m.modelId || null,
              createdAt: m.createdAt,
              attachments: m.attachments,
            })),
          })),
        }),
      });
      if (res.ok) {
        const d = await res.json();
        clearAllGuestChats();
        setPendingGuestChats(0);
        setPendingGuestCount(0);
        if (!d.alreadyMigrated && d.migratedCount > 0) {
          toast(
            `Saved ${d.conversationsMigrated || 1} guest conversation${(d.conversationsMigrated || 1) === 1 ? '' : 's'} (${d.migratedCount} messages) to your account!`,
            'success'
          );
        }
        return d.conversationId || null;
      }
    } catch {
      // Leave localStorage intact so /chat retries seamlessly
    }
    return null;
  }, [toast]);

  useEffect(() => {
    if (user) {
      router.replace('/chat');
    }
  }, [user, router]);

  useEffect(() => {
    const id = setInterval(() => {
      setResendTimer((v) => (v > 0 ? v - 1 : 0));
      setExpiryTimer((v) => (v > 0 ? v - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const pwStrength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMatch =
    confirmPassword.length > 0 ? password === confirmPassword : null;

  const [callbackOrigin, setCallbackOrigin] = useState('http://localhost:3000');

  useEffect(() => {
    setCallbackOrigin(window.location.origin);
  }, []);

  const formatTimer = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  const googleConfigured = Boolean(
    integrations?.oauth.supabaseGoogle || integrations?.oauth.google
  );

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setGoogleRedirecting(true);

    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent('/chat')}`;
        const { error: oauthErr } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo,
            queryParams: {
              prompt: 'select_account',
              access_type: 'online',
            },
          },
        });
        if (oauthErr) {
          setGoogleRedirecting(false);
          setError(`Google sign-in could not start: ${oauthErr.message}`);
          return;
        }
        return;
      }

      if (integrations?.oauth.google) {
        window.location.href = '/api/auth/oauth/google';
        return;
      }

      setGoogleRedirecting(false);
      setShowGoogleGuide(true);
      setError(
        'Supabase Google Auth is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to your .env file and enable the Google provider in Supabase.'
      );
    } catch (err) {
      setGoogleRedirecting(false);
      setError(
        err instanceof Error
          ? `Google sign-in failed: ${err.message}`
          : 'Unable to start Google sign-in. Please try again.'
      );
    }
  };

  const switchMode = (next: AuthMode) => {
    setError(null);
    setInfo(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setMode(next);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, rememberMe }),
      });
      const data = await res.json();
      if (data.requiresOtp) {
        setOtpPurpose(data.purpose || 'EMAIL_VERIFY');
        setMode('otp');
        setResendTimer(data.resendInSeconds || 60);
        setExpiryTimer(data.expiresInSeconds || 300);
        setInfo(data.message || null);
        if (!res.ok) setError(data.error);
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Sign in failed. Please check your email and password.');
        return;
      }
      await refreshUser();
      const migratedId = await migratePendingGuestChat();
      toast('Welcome back to EATHER AI!', 'success');
      router.push(migratedId ? `/chat?c=${migratedId}` : '/chat');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (data.requiresOtp) {
        setOtpPurpose('EMAIL_VERIFY');
        setMode('otp');
        setResendTimer(data.resendInSeconds || 60);
        setExpiryTimer(data.expiresInSeconds || 300);
        if (res.ok) {
          setInfo(data.message);
        } else {
          setError(data.error);
        }
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Registration failed.');
        return;
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          code: otpCode.trim(),
          purpose: otpPurpose,
          rememberMe,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid verification code.');
        return;
      }
      await refreshUser();
      const migratedId = await migratePendingGuestChat();
      toast('Email verified! Welcome to EATHER AI.', 'success');
      router.push(migratedId ? `/chat?c=${migratedId}` : '/chat');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          purpose: mode === 'reset' ? 'PASSWORD_RESET' : otpPurpose,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not resend verification code.');
        if (data.resendInSeconds) setResendTimer(data.resendInSeconds);
        return;
      }
      setInfo(data.message);
      setResendTimer(data.resendInSeconds || 60);
      setExpiryTimer(data.expiresInSeconds || 300);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send reset code.');
        return;
      }
      setInfo(data.message);
      setResendTimer(data.resendInSeconds || 60);
      setExpiryTimer(data.expiresInSeconds || 300);
      setMode('reset');
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          code: resetCode.trim(),
          password,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Password reset failed.');
        return;
      }
      setInfo(data.message);
      setPassword('');
      setConfirmPassword('');
      setResetCode('');
      setMode('login');
      toast('Password updated! You can now sign in.', 'success');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative">
      {/* Top Bar */}
      <header className="px-4 sm:px-8 py-4 flex items-center justify-between max-w-6xl w-full mx-auto">
        <Link href="/" className="hover:opacity-90 transition">
          <EatherLogo size={32} />
        </Link>
        <div className="flex items-center gap-2.5">
          <Link
            href="/chat"
            className="btn-glass rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hidden sm:inline-flex items-center gap-1.5"
          >
            <MessageSquare className="h-3.5 w-3.5 text-cyan-400" /> Try Guest Chat
          </Link>
          <button
            onClick={toggleTheme}
            className="btn-glass p-2 rounded-xl"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" />
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="max-w-5xl w-full grid lg:grid-cols-2 gap-10 items-center">
          {/* Left Futuristic Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="hidden lg:flex flex-col items-center text-center space-y-6"
          >
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-purple-600/25 via-blue-500/20 to-cyan-400/25 blur-3xl animate-pulse-glow" />
              <EatherOrb3D size={320} />
            </div>
            <div className="space-y-2 max-w-md">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full liquid-glass text-[11px] font-medium text-cyan-300 border border-cyan-400/25">
                <Sparkles className="h-3 w-3" /> Intelligence Beyond Limits
              </div>
              <h2 className="font-display text-3xl font-bold leading-tight">
                Access Your Private <span className="text-gradient-eather">AI Universe</span>
              </h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Sign in with any eligible Google account or verified email. Your chats, guest history, files, and studio creations sync seamlessly and stay private to your account.
              </p>
            </div>
            <div className="flex items-center gap-5 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400" /> Hashed Sessions &amp; 2FA
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-cyan-400" /> Auto Guest Sync
              </span>
            </div>
          </motion.div>

          {/* Liquid Glass Auth Card */}
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glow-border rounded-3xl p-6 sm:p-8 w-full max-w-md mx-auto shadow-2xl"
          >
            {/* Pending guest chat migration notice */}
            {pendingGuestCount > 0 && (
              <div className="mb-4 rounded-2xl px-3.5 py-2.5 bg-cyan-500/12 border border-cyan-400/35 text-[11px] text-cyan-200 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-cyan-400 shrink-0" />
                <span>
                  Your{' '}
                  <strong>
                    {pendingGuestChats > 1
                      ? `${pendingGuestChats} guest conversations (${pendingGuestCount} messages)`
                      : `${pendingGuestCount} guest chat message${pendingGuestCount === 1 ? '' : 's'}`}
                  </strong>{' '}
                  will transfer automatically into your account after sign-in.
                </span>
              </div>
            )}

            {/* Segmented Mode Switcher for Login / Signup */}
            {(mode === 'login' || mode === 'register') && (
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-black/20 dark:bg-white/5 border border-[var(--border-glass)] mb-6">
                {(
                  [
                    { id: 'login', label: 'Sign In' },
                    { id: 'register', label: 'Create Account' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchMode(tab.id)}
                    className={`relative rounded-xl py-2 text-xs font-semibold transition ${
                      mode === tab.id
                        ? 'text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {mode === tab.id && (
                      <motion.span
                        layoutId="auth-active-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl btn-eather -z-0"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Headings */}
            <div className="mb-5">
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {mode === 'login' && 'Welcome back'}
                {mode === 'register' && 'Create your account'}
                {mode === 'otp' && 'Verify your email'}
                {mode === 'forgot' && 'Forgot password?'}
                {mode === 'reset' && 'Set new password'}
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                {mode === 'login' && 'Sign in with any eligible Google account or your email.'}
                {mode === 'register' && 'Start with full chat history, image/PPT uploads, and all studios.'}
                {mode === 'otp' && `Enter the 6-digit verification code sent to ${email}.`}
                {mode === 'forgot' && 'Enter your registered email to receive a 6-digit reset code.'}
                {mode === 'reset' && 'Confirm the emailed code and choose a strong new password.'}
              </p>
            </div>

            {/* Alerts */}
            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  key="auth-error"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mb-4 rounded-2xl p-3 bg-rose-500/12 border border-rose-500/35 text-xs text-rose-200 flex items-start gap-2 leading-relaxed"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{error}</span>
                </motion.div>
              )}
              {info && (
                <motion.div
                  key="auth-info"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mb-4 rounded-2xl p-3 bg-emerald-500/12 border border-emerald-400/35 text-xs text-emerald-200 flex items-start gap-2 leading-relaxed"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                  <span>{info}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Google Sign-In */}
            {(mode === 'login' || mode === 'register') && (
              <>
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={googleRedirecting}
                    onClick={handleGoogleSignIn}
                    className="w-full rounded-2xl py-3 px-4 text-sm font-semibold flex items-center justify-center gap-3 bg-white hover:bg-slate-50 text-slate-900 shadow-[0_8px_28px_-10px_rgba(255,255,255,0.45)] border border-slate-200/80 transition active:scale-[0.99] disabled:opacity-75"
                  >
                    {googleRedirecting ? (
                      <Loader2 className="h-4 w-4 animate-spin text-slate-700" />
                    ) : (
                      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                      </svg>
                    )}
                    <span>{googleRedirecting ? 'Connecting to Google…' : 'Continue with Google'}</span>
                    {!googleConfigured && (
                      <span className="ml-auto text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Setup
                      </span>
                    )}
                  </button>

                  {!googleConfigured && (
                    <div className="rounded-2xl border border-amber-400/25 bg-amber-500/8 px-3.5 py-2.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setShowGoogleGuide((v) => !v)}
                        className="w-full flex items-center justify-between text-amber-300 font-medium"
                      >
                        <span>How to connect Supabase Google Sign-In for all Gmail accounts</span>
                        {showGoogleGuide ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {showGoogleGuide && (
                        <ol className="mt-2.5 space-y-1.5 text-[var(--text-secondary)] list-decimal pl-4 leading-relaxed">
                          <li>Add <code className="font-mono text-amber-200">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="font-mono text-amber-200">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (public anon key only — never the service-role key) to <code className="font-mono">.env</code> and restart.</li>
                          <li>In <strong>Supabase Dashboard → Authentication → Providers → Google</strong>, enable Google with your Google Cloud Web OAuth Client ID and Client Secret (kept only inside Supabase).</li>
                          <li>In <strong>Supabase → Authentication → URL Configuration → Redirect URLs</strong>, add <code className="font-mono text-cyan-300 break-all">{callbackOrigin}/auth/callback</code>.</li>
                          <li>In <strong>Google Cloud Console → OAuth consent screen</strong>, choose <strong>External</strong> and click <strong>Publish App</strong> so different eligible Gmail accounts can sign in.</li>
                        </ol>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 my-5">
                  <div className="flex-1 h-px bg-[var(--border-glass)]" />
                  <span className="text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
                    or continue with email
                  </span>
                  <div className="flex-1 h-px bg-[var(--border-glass)]" />
                </div>
              </>
            )}

            {/* Animated Forms */}
            <AnimatePresence mode="wait">
              {mode === 'login' && (
                <motion.form
                  key="form-login"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleLogin}
                  className="space-y-3.5"
                >
                  <div className="relative">
                    <Mail className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="input-eather w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      className="input-eather w-full rounded-xl pl-10 pr-10 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <label className="flex items-center gap-2 text-[var(--text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="rounded accent-purple-500"
                      />
                      Remember me
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-cyan-400 hover:underline font-medium"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <button
                    disabled={loading}
                    className="btn-eather w-full rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{loading ? 'Signing in…' : 'Sign In'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </motion.form>
              )}

              {mode === 'register' && (
                <motion.form
                  key="form-register"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleRegister}
                  className="space-y-3.5"
                >
                  <div className="relative">
                    <User className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                    <input
                      required
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name"
                      className="input-eather w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                    />
                  </div>
                  <div className="relative">
                    <Mail className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email Address"
                      className="input-eather w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="relative">
                      <Lock className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                      <input
                        required
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password (8+ chars, letter & number)"
                        className="input-eather w-full rounded-xl pl-10 pr-10 py-2.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-2.5 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {password && (
                      <div className="flex items-center gap-2 px-1">
                        <div className="flex-1 flex gap-1">
                          {[1, 2, 3, 4].map((level) => (
                            <div
                              key={level}
                              className={`h-1 flex-1 rounded-full transition-colors ${
                                level <= pwStrength.score ? pwStrength.color : 'bg-white/10'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] text-[var(--text-muted)]">{pwStrength.label}</span>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="relative">
                      <Lock className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                      <input
                        required
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm Password"
                        className="input-eather w-full rounded-xl pl-10 pr-10 py-2.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-3 top-2.5 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {passwordsMatch !== null && (
                      <div
                        className={`flex items-center gap-1 text-[10px] px-1 ${
                          passwordsMatch ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {passwordsMatch ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                        <span>{passwordsMatch ? 'Passwords match' : 'Passwords do not match'}</span>
                      </div>
                    )}
                  </div>
                  <button
                    disabled={loading}
                    className="btn-eather w-full rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{loading ? 'Creating account…' : 'Create Account & Verify Email'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </motion.form>
              )}

              {mode === 'otp' && (
                <motion.form
                  key="form-otp"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleVerifyOtp}
                  className="space-y-4"
                >
                  <div className="relative">
                    <KeyRound className="h-4 w-4 absolute left-3.5 top-3.5 text-cyan-400" />
                    <input
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      pattern="\d{6}"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="input-eather w-full rounded-xl pl-10 pr-4 py-3 text-center text-xl font-mono tracking-[0.5em]"
                    />
                  </div>
                  {expiryTimer > 0 && (
                    <div className="text-xs text-center text-[var(--text-muted)]">
                      Code expires in <strong className="text-cyan-400">{formatTimer(expiryTimer)}</strong>
                    </div>
                  )}
                  <button
                    disabled={loading || otpCode.length !== 6}
                    className="btn-eather w-full rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Verify &amp; Continue</span>
                  </button>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      disabled={resendTimer > 0 || loading}
                      onClick={handleResendOtp}
                      className="inline-flex items-center gap-1.5 text-cyan-400 disabled:text-[var(--text-muted)] hover:underline"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-[var(--text-muted)] hover:underline"
                    >
                      Back to sign in
                    </button>
                  </div>
                </motion.form>
              )}

              {mode === 'forgot' && (
                <motion.form
                  key="form-forgot"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleForgotPassword}
                  className="space-y-4"
                >
                  <div className="relative">
                    <Mail className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Registered email address"
                      className="input-eather w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                    />
                  </div>
                  <button
                    disabled={loading}
                    className="btn-eather w-full rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Send Reset Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full text-center text-xs text-[var(--text-muted)] hover:underline"
                  >
                    Back to sign in
                  </button>
                </motion.form>
              )}

              {mode === 'reset' && (
                <motion.form
                  key="form-reset"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleResetConfirm}
                  className="space-y-3.5"
                >
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit reset code"
                    className="input-eather w-full rounded-xl px-4 py-2.5 text-center font-mono tracking-[0.45em]"
                  />
                  <div className="relative">
                    <Lock className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="New password"
                      className="input-eather w-full rounded-xl pl-10 pr-10 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 absolute left-3.5 top-3 text-[var(--text-muted)]" />
                    <input
                      required
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                      className="input-eather w-full rounded-xl pl-10 pr-10 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-2.5 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <button
                    disabled={loading}
                    className="btn-eather w-full rounded-xl py-3 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{loading ? 'Updating…' : 'Update Password'}</span>
                  </button>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      disabled={resendTimer > 0}
                      onClick={handleResendOtp}
                      className="text-cyan-400 disabled:text-[var(--text-muted)] hover:underline"
                    >
                      {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend reset code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-[var(--text-muted)] hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {!integrations?.email.configured &&
              (mode === 'register' || mode === 'otp' || mode === 'forgot') && (
                <div className="mt-4 pt-3 border-t border-[var(--border-glass)] text-[11px] text-amber-300/90 leading-relaxed">
                  Email OTP delivery requires <code className="font-mono">RESEND_API_KEY</code> or{' '}
                  <code className="font-mono">SMTP_HOST</code>/<code className="font-mono">SMTP_USER</code>/
                  <code className="font-mono">SMTP_PASS</code> in your server <code className="font-mono">.env</code> file.
                </div>
              )}
          </motion.div>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
