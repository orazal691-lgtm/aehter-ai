'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { IntegrationStatus } from '@/lib/integrations';
import type { Locale } from '@/lib/i18n';

export interface ClientUser {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: string | null;
  twoFactorEnabled: boolean;
  plan: 'FREE' | 'PLUS' | 'PRO' | 'BUSINESS';
  subscriptionStatus: string;
  billingCycle: string;
  profile: {
    avatarUrl: string | null;
    bio: string | null;
    theme: string;
    language: string;
    customInstructions: string | null;
    animatedBackground: boolean;
    notifyEmail: boolean;
    notifyUsageAlerts: boolean;
    notifyWorkspaces: boolean;
    defaultModelId: string;
    temporaryDefault: boolean;
    voicePreference: string;
  } | null;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  user: ClientUser | null;
  authLoading: boolean;
  refreshUser: () => Promise<ClientUser | null>;
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
  toggleTheme: () => void;
  animatedBg: boolean;
  setAnimatedBg: (val: boolean) => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  integrations: IntegrationStatus | null;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  toast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setThemeState] = useState<'dark' | 'light'>('dark');
  const [animatedBg, setAnimatedBgState] = useState(true);
  const [locale, setLocaleState] = useState<Locale>('en');
  const [integrations, setIntegrations] = useState<IntegrationStatus | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const applyTheme = useCallback((next: 'dark' | 'light') => {
    setThemeState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark');
      localStorage.setItem('eather-theme', next);
    }
  }, []);

  const setTheme = useCallback(
    (next: 'dark' | 'light') => {
      applyTheme(next);
      if (user) {
        fetch('/api/user/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ theme: next }),
        }).catch(() => {});
      }
    },
    [applyTheme, user]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const setAnimatedBg = useCallback(
    (val: boolean) => {
      setAnimatedBgState(val);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('eather-anim-bg', String(val));
      }
      if (user) {
        fetch('/api/user/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ animatedBackground: val }),
        }).catch(() => {});
      }
    },
    [user]
  );

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('eather-locale', next);
      }
      if (user) {
        fetch('/api/user/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language: next }),
        }).catch(() => {});
      }
    },
    [user]
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const data = await res.json();
      setUser(data.user);
      if (data.user?.profile?.theme === 'light' || data.user?.profile?.theme === 'dark') {
        applyTheme(data.user.profile.theme);
      }
      if (data.user?.profile?.language) {
        setLocaleState(data.user.profile.language as Locale);
      }
      if (typeof data.user?.profile?.animatedBackground === 'boolean') {
        setAnimatedBgState(data.user.profile.animatedBackground);
      }
      return data.user as ClientUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, [applyTheme]);

  useEffect(() => {
    const savedTheme = localStorage.getItem('eather-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      applyTheme(savedTheme);
    } else {
      applyTheme('dark');
    }
    const savedLocale = localStorage.getItem('eather-locale');
    if (savedLocale) setLocaleState(savedLocale as Locale);
    const savedAnim = localStorage.getItem('eather-anim-bg');
    if (savedAnim === 'false') setAnimatedBgState(false);

    refreshUser();
    fetch('/api/status/integrations', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setIntegrations(d))
      .catch(() => {});

    // Register PWA Service Worker
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, [applyTheme, refreshUser]);

  // Global Ctrl+K / Cmd+K shortcut for search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        refreshUser,
        theme,
        setTheme,
        toggleTheme,
        animatedBg,
        setAnimatedBg,
        locale,
        setLocale,
        integrations,
        searchOpen,
        setSearchOpen,
        toast,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto liquid-glass-strong rounded-2xl px-4 py-3 text-sm font-medium shadow-2xl border transition-all ${
              item.type === 'error'
                ? 'border-rose-500/45 text-rose-200 bg-rose-950/60'
                : item.type === 'success'
                ? 'border-emerald-400/45 text-emerald-100 bg-emerald-950/50'
                : 'border-cyan-400/35 text-[var(--text-primary)]'
            }`}
          >
            {item.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

