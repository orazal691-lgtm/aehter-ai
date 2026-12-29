'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  MessageSquare,
  Pin,
  Archive,
  Sparkles,
  FolderOpen,
  Compass,
  Bot,
  Users,
  CreditCard,
  Settings,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Bell,
  ChevronDown,
  ChevronRight,
  ImageIcon,
  Video,
  Presentation,
  FileText,
  Code2,
  Globe,
  FileSearch,
  Mic,
  GraduationCap,
  Zap,
  Trash2,
} from 'lucide-react';
import { EatherLogo } from './EatherLogo';
import { InstallPwaButton } from './InstallPwaButton';
import { useApp } from './AppProvider';
import { t } from '@/lib/i18n';

export interface SidebarConversation {
  id: string;
  title: string;
  modelId: string;
  pinned: boolean;
  archived: boolean;
  updatedAt: string;
}

const STUDIO_LINKS = [
  { href: '/studio/image', label: 'AI Image', icon: ImageIcon, color: 'text-pink-400' },
  { href: '/studio/video', label: 'AI Video', icon: Video, color: 'text-amber-400' },
  { href: '/studio/presentations', label: 'Presentations', icon: Presentation, color: 'text-emerald-400' },
  { href: '/studio/documents', label: 'Documents', icon: FileText, color: 'text-blue-400' },
  { href: '/studio/code', label: 'Coding Assistant', icon: Code2, color: 'text-cyan-400' },
  { href: '/studio/research', label: 'Research Assistant', icon: Globe, color: 'text-indigo-400' },
  { href: '/studio/pdf', label: 'PDF Analyzer', icon: FileSearch, color: 'text-rose-400' },
  { href: '/studio/voice', label: 'Voice Assistant', icon: Mic, color: 'text-violet-400' },
  { href: '/studio/learning', label: 'Learning Assistant', icon: GraduationCap, color: 'text-teal-400' },
  { href: '/studio/productivity', label: 'Productivity', icon: Zap, color: 'text-yellow-400' },
];

interface AppShellProps {
  children: React.ReactNode;
  activeConversationId?: string | null;
  onSelectConversation?: (id: string | null) => void;
  conversationsRefreshKey?: number;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export function AppShell({
  children,
  activeConversationId,
  onSelectConversation,
  conversationsRefreshKey = 0,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, authLoading, refreshUser, theme, toggleTheme, locale, setSearchOpen, toast } =
    useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [studioExpanded, setStudioExpanded] = useState(pathname.startsWith('/studio'));
  const [showArchived, setShowArchived] = useState(false);
  const [conversations, setConversations] = useState<SidebarConversation[]>([]);
  const [archivedConversations, setArchivedConversations] = useState<SidebarConversation[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    try {
      const [activeRes, archRes] = await Promise.all([
        fetch('/api/conversations?archived=false'),
        fetch('/api/conversations?archived=true'),
      ]);
      if (activeRes.ok) {
        const d = await activeRes.json();
        setConversations(d.conversations || []);
      }
      if (archRes.ok) {
        const d = await archRes.json();
        setArchivedConversations(d.conversations || []);
      }
    } catch {
      // ignore transient errors
    }
  }, [user]);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const d = await res.json();
        setNotifications(d.notifications || []);
        setUnreadCount(d.unreadCount || 0);
      }
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadConversations();
    loadNotifications();
  }, [loadConversations, loadNotifications, conversationsRefreshKey]);

  const pinnedList = conversations.filter((c) => c.pinned);
  const regularList = conversations.filter((c) => !c.pinned);

  const handleNewChat = () => {
    setMobileOpen(false);
    if (pathname === '/chat' && onSelectConversation) {
      onSelectConversation(null);
      router.replace('/chat');
    } else {
      router.push('/chat');
    }
  };

  const handleChatAction = async (
    id: string,
    action: 'pin' | 'archive' | 'delete',
    currentValue?: boolean
  ) => {
    if (action === 'delete') {
      await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
      if (activeConversationId === id && onSelectConversation) onSelectConversation(null);
      toast('Conversation deleted', 'info');
    } else if (action === 'pin') {
      await fetch(`/api/conversations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: !currentValue }),
      });
    } else {
      await fetch(`/api/conversations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ archived: !currentValue }),
      });
    }
    loadConversations();
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    await refreshUser();
    toast('Signed out successfully', 'info');
    router.push('/');
  };

  const markAllRead = async () => {
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    });
    loadNotifications();
  };

  const renderConvItem = (c: SidebarConversation) => {
    const active = pathname === '/chat' && activeConversationId === c.id;
    return (
      <div
        key={c.id}
        className={`group flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs transition cursor-pointer ${
          active
            ? 'bg-gradient-to-r from-purple-600/28 to-cyan-500/20 border border-purple-400/35 text-[var(--text-primary)]'
            : 'hover:bg-white/8 text-[var(--text-secondary)] border border-transparent'
        }`}
        onClick={() => {
          setMobileOpen(false);
          if (pathname === '/chat' && onSelectConversation) {
            onSelectConversation(c.id);
          } else {
            router.push(`/chat?c=${c.id}`);
          }
        }}
      >
        {c.pinned ? (
          <Pin className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
        ) : (
          <MessageSquare className="h-3.5 w-3.5 opacity-60 shrink-0" />
        )}
        <span className="truncate flex-1">{c.title}</span>
        <div
          className="hidden group-hover:flex items-center gap-0.5 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            title={c.pinned ? 'Unpin' : 'Pin'}
            onClick={() => handleChatAction(c.id, 'pin', c.pinned)}
            className="p-1 rounded hover:bg-white/15"
          >
            <Pin className="h-3 w-3" />
          </button>
          <button
            title={c.archived ? 'Unarchive' : 'Archive'}
            onClick={() => handleChatAction(c.id, 'archive', c.archived)}
            className="p-1 rounded hover:bg-white/15"
          >
            <Archive className="h-3 w-3" />
          </button>
          <button
            title="Delete"
            onClick={() => handleChatAction(c.id, 'delete')}
            className="p-1 rounded hover:bg-rose-500/25 text-rose-400"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full liquid-glass-strong border-r border-[var(--border-glass)]">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-3.5 border-b border-[var(--border-glass)]">
        <Link href="/chat" className="min-w-0">
          <EatherLogo compact={collapsed} size={30} />
        </Link>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="hidden lg:flex p-1.5 rounded-lg hover:bg-white/10 text-[var(--text-secondary)]"
            aria-label="Toggle sidebar"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Primary actions */}
      <div className="p-2.5 space-y-1.5">
        <button
          onClick={handleNewChat}
          className="btn-eather w-full rounded-xl py-2.5 px-3 text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Plus className="h-4 w-4 shrink-0" />
          {!collapsed && <span>{t(locale, 'newChat')}</span>}
        </button>

        <button
          onClick={() => setSearchOpen(true)}
          className="btn-glass w-full rounded-xl py-2 px-3 text-xs flex items-center gap-2 text-[var(--text-secondary)]"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">{t(locale, 'searchChats')}</span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-white/10">⌘K</kbd>
            </>
          )}
        </button>
      </div>

      {/* Scrollable nav & history */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-3">
        {/* Core Nav */}
        <nav className="space-y-0.5">
          <button
            onClick={() => setStudioExpanded((v) => !v)}
            className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
              pathname.startsWith('/studio')
                ? 'bg-purple-500/20 text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-white/8'
            }`}
          >
            <Sparkles className="h-4 w-4 text-purple-400 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">{t(locale, 'aiStudio')}</span>
                {studioExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </>
            )}
          </button>

          {studioExpanded && !collapsed && (
            <div className="pl-3 space-y-0.5 mt-1 border-l border-[var(--border-glass)] ml-4">
              {STUDIO_LINKS.map((s) => {
                const Icon = s.icon;
                const active = pathname === s.href;
                return (
                  <Link
                    key={s.href}
                    href={s.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                      active
                        ? 'bg-cyan-500/18 text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:bg-white/8'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 ${s.color} shrink-0`} />
                    <span>{s.label}</span>
                  </Link>
                );
              })}
            </div>
          )}

          {[
            { href: '/library', label: t(locale, 'library'), icon: FolderOpen, color: 'text-pink-400' },
            { href: '/explore', label: t(locale, 'exploreAi'), icon: Compass, color: 'text-cyan-400' },
            { href: '/assistants', label: t(locale, 'assistants'), icon: Bot, color: 'text-violet-400' },
            { href: '/workspaces', label: t(locale, 'workspaces'), icon: Users, color: 'text-blue-400' },
            { href: '/subscription', label: t(locale, 'subscription'), icon: CreditCard, color: 'text-emerald-400' },
            { href: '/settings', label: t(locale, 'settings'), icon: Settings, color: 'text-slate-400' },
          ].map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-purple-600/25 to-cyan-500/15 text-[var(--text-primary)] border border-purple-400/25'
                    : 'text-[var(--text-secondary)] hover:bg-white/8 border border-transparent'
                }`}
              >
                <Icon className={`h-4 w-4 ${item.color} shrink-0`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Chat History */}
        {!collapsed && user && (
          <div className="space-y-3 pt-2 border-t border-[var(--border-glass)]">
            {pinnedList.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 text-[10px] font-semibold uppercase tracking-widest text-cyan-400">
                  {t(locale, 'pinned')}
                </div>
                {pinnedList.map(renderConvItem)}
              </div>
            )}

            <div className="space-y-1">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                {t(locale, 'history')}
              </div>
              {regularList.length === 0 ? (
                <p className="px-2 text-[11px] text-[var(--text-muted)]">No conversations yet.</p>
              ) : (
                regularList.map(renderConvItem)
              )}
            </div>

            {archivedConversations.length > 0 && (
              <div className="space-y-1">
                <button
                  onClick={() => setShowArchived((v) => !v)}
                  className="px-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <Archive className="h-3 w-3" />
                  <span>
                    {t(locale, 'archived')} ({archivedConversations.length})
                  </span>
                </button>
                {showArchived && archivedConversations.map(renderConvItem)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer controls */}
      <div className="p-2.5 border-t border-[var(--border-glass)] space-y-2">
        {!collapsed && <InstallPwaButton compact />}

        <div className={`flex items-center gap-1.5 ${collapsed ? 'flex-col' : ''}`}>
          <button
            onClick={toggleTheme}
            className="btn-glass flex-1 rounded-xl py-2 px-2 text-xs flex items-center justify-center gap-1.5"
            title="Toggle Dark / Light Mode"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-indigo-500" />
            )}
            {!collapsed && <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>}
          </button>

          {user && (
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="btn-glass rounded-xl p-2 relative"
                title="Notifications"
              >
                <Bell className="h-3.5 w-3.5 text-cyan-400" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-purple-600 text-[9px] font-bold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute bottom-11 left-0 sm:left-auto sm:right-0 w-72 liquid-glass-strong rounded-2xl border border-purple-500/30 p-3 shadow-2xl z-50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold">Notifications</span>
                    {unreadCount > 0 && (
                      <button onClick={markAllRead} className="text-[11px] text-cyan-400 hover:underline">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-1.5">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)] py-4 text-center">All caught up!</p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.link || '/settings'}
                          onClick={() => setNotifOpen(false)}
                          className={`block rounded-xl p-2 text-xs transition ${
                            n.read ? 'opacity-65 hover:bg-white/5' : 'bg-purple-500/12 border border-purple-400/20'
                          }`}
                        >
                          <div className="font-semibold text-[var(--text-primary)]">{n.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)] line-clamp-2">{n.body}</div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* User Profile */}
        {authLoading ? (
          <div className="h-10 rounded-xl bg-white/5 animate-pulse" />
        ) : user ? (
          <div className="flex items-center gap-2 rounded-xl p-2 bg-white/5 border border-[var(--border-glass)]">
            <Link href="/settings" className="flex items-center gap-2 min-w-0 flex-1">
              {user.profile?.avatarUrl ? (
                <img
                  src={user.profile.avatarUrl}
                  alt={user.name}
                  className="h-8 w-8 rounded-full object-cover border border-cyan-400/40 shrink-0"
                />
              ) : (
                <div className="h-8 w-8 rounded-full bg-gradient-to-br from-purple-600 to-cyan-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {user.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{user.name}</div>
                  <div className="text-[10px] text-cyan-400 font-medium">{user.plan} Plan</div>
                </div>
              )}
            </Link>
            {!collapsed && (
              <button
                onClick={handleLogout}
                title={t(locale, 'signOut')}
                className="p-1.5 rounded-lg hover:bg-rose-500/20 text-[var(--text-muted)] hover:text-rose-400 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <Link
            href="/auth"
            className="btn-glass w-full rounded-xl py-2 text-xs font-semibold flex items-center justify-center"
          >
            {collapsed ? 'In' : t(locale, 'signIn')}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block h-full shrink-0 transition-all duration-300 ${
          collapsed ? 'w-[74px]' : 'w-[272px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-sm flex"
          onClick={() => setMobileOpen(false)}
        >
          <aside className="w-[280px] h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Mobile top header */}
        <header className="lg:hidden flex items-center justify-between px-3.5 py-2.5 liquid-glass-strong border-b border-[var(--border-glass)] shrink-0">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-xl hover:bg-white/10"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <EatherLogo size={26} />
          <button
            onClick={() => setSearchOpen(true)}
            className="p-2 rounded-xl hover:bg-white/10"
            aria-label="Search"
          >
            <Search className="h-4 w-4 text-cyan-400" />
          </button>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}

