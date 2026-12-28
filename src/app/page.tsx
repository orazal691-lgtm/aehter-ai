'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  Code2,
  FileSearch,
  FileText,
  Globe,
  GraduationCap,
  ImageIcon,
  Mic,
  Presentation,
  Sparkles,
  Sun,
  Moon,
  Users,
  Video,
  Zap,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { EatherLogo } from '@/components/EatherLogo';
import { EatherOrb3D } from '@/components/EatherOrb3D';
import { InstallPwaButton } from '@/components/InstallPwaButton';
import { useApp } from '@/components/AppProvider';
import { PLANS, PLAN_ORDER } from '@/lib/plans';
import { formatCurrency } from '@/lib/utils';

const CAPABILITIES = [
  { href: '/chat', title: 'Conversational AI', desc: 'Streaming answers, KaTeX math, code highlighting, web search & file analysis.', icon: Sparkles, color: 'from-purple-500/30 to-blue-500/20' },
  { href: '/studio/image', title: 'AI Image Studio', desc: 'Realistic, 3D, anime, cinematic, logos & posters with variations.', icon: ImageIcon, color: 'from-pink-500/30 to-purple-500/20' },
  { href: '/studio/video', title: 'AI Video Studio', desc: 'Text-to-video & image-to-video generation with progress tracking.', icon: Video, color: 'from-amber-500/30 to-rose-500/20' },
  { href: '/studio/presentations', title: 'Presentation Maker', desc: 'Prompt or document to editable slides with PPTX & PDF export.', icon: Presentation, color: 'from-emerald-500/30 to-cyan-500/20' },
  { href: '/studio/documents', title: 'Document Studio', desc: 'Essays, reports, blogs, grammar fixes & DOCX/PDF export.', icon: FileText, color: 'from-blue-500/30 to-indigo-500/20' },
  { href: '/studio/code', title: 'Coding Assistant', desc: 'Generate, explain, debug & preview HTML/CSS/JS/Python/React.', icon: Code2, color: 'from-cyan-500/30 to-blue-500/20' },
  { href: '/studio/research', title: 'Research Assistant', desc: 'Live cited web research, comparisons & structured reports.', icon: Globe, color: 'from-indigo-500/30 to-purple-500/20' },
  { href: '/studio/pdf', title: 'PDF Analyzer', desc: 'Extract, summarize, translate & ask questions across PDFs.', icon: FileSearch, color: 'from-rose-500/30 to-orange-500/20' },
  { href: '/studio/voice', title: 'Voice Assistant', desc: 'Speech-to-text, read aloud & multilingual voice conversations.', icon: Mic, color: 'from-violet-500/30 to-cyan-500/20' },
  { href: '/studio/learning', title: 'Learning Assistant', desc: 'Step-by-step tutoring, quizzes, flashcards & study notes.', icon: GraduationCap, color: 'from-teal-500/30 to-emerald-500/20' },
  { href: '/assistants', title: 'Custom Assistants', desc: 'Build & privately share personalized AI agents with instructions.', icon: Bot, color: 'from-purple-500/30 to-pink-500/20' },
  { href: '/workspaces', title: 'Team Workspaces', desc: 'Shared chats, roles, assistants & analytics for Business teams.', icon: Users, color: 'from-blue-500/30 to-cyan-500/20' },
];

export default function LandingPage() {
  const { user, theme, toggleTheme } = useApp();
  const [year, setYear] = useState(2026);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-40 px-4 sm:px-8 py-3">
        <div className="max-w-7xl mx-auto liquid-glass-strong rounded-2xl px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <Link href="/">
            <EatherLogo size={32} />
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm text-[var(--text-secondary)]">
            <a href="#features" className="hover:text-[var(--text-primary)] transition">Features</a>
            <Link href="/explore" className="hover:text-[var(--text-primary)] transition">Explore AI</Link>
            <a href="#pricing" className="hover:text-[var(--text-primary)] transition">Pricing</a>
            <Link href="/studio" className="hover:text-[var(--text-primary)] transition">AI Studio</Link>
          </nav>
          <div className="flex items-center gap-2">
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
            <div className="hidden sm:block">
              <InstallPwaButton />
            </div>
            {user ? (
              <Link href="/chat" className="btn-eather rounded-xl px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5">
                Open Chat <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link href="/auth" className="btn-eather rounded-xl px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5">
                Get Started <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-8 pt-10 sm:pt-16 pb-16">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 liquid-glass border border-cyan-400/30 text-xs font-medium text-cyan-400">
              <Zap className="h-3.5 w-3.5" />
              <span>Unified All-in-One Liquid Glass AI Platform</span>
            </div>

            <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight leading-[1.06]">
              EATHER AI
              <span className="block text-gradient-eather mt-1">
                Intelligence Beyond Limits.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Experience ChatGPT-grade real-time conversations combined with image &amp; video studios, AI presentation &amp; document authoring, cited research, coding, PDF analysis, voice, interactive learning, and team workspaces.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/chat"
                className="btn-eather rounded-2xl px-7 py-3.5 text-sm font-semibold inline-flex items-center gap-2"
              >
                {user ? 'Launch EATHER AI' : 'Try 15 Free Chats'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/explore"
                className="btn-glass rounded-2xl px-6 py-3.5 text-sm font-semibold inline-flex items-center gap-2"
              >
                Explore All Studios
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-3 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400" /> Verified OAuth &amp; 6-digit OTP
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-purple-400" /> 6 Branded Eather Models
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-cyan-400" /> Dark &amp; Light Mode PWA
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7 }}
            className="flex flex-col items-center justify-center relative"
          >
            <div className="relative flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-purple-600/25 via-blue-500/20 to-cyan-400/25 blur-3xl animate-pulse-glow" />
              <EatherOrb3D size={360} className="max-w-full h-auto" />
            </div>
            <div className="grid grid-cols-3 gap-3 w-full max-w-md -mt-4">
              {[
                { k: '6 Models', v: 'Fast → Reasoning' },
                { k: '10 Studios', v: 'Create & Research' },
                { k: 'PWA Ready', v: 'Desktop & Mobile' },
              ].map((stat) => (
                <div key={stat.k} className="liquid-glass rounded-2xl p-3 text-center">
                  <div className="font-display font-bold text-sm text-gradient-eather">{stat.k}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{stat.v}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="features" className="max-w-7xl mx-auto w-full px-4 sm:px-8 py-14">
        <div className="text-center mb-12 space-y-2">
          <span className="text-xs uppercase tracking-[0.2em] text-cyan-400 font-semibold">Complete Ecosystem</span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold">Every AI Capability in One Glass Workspace</h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl mx-auto">
            Each tool opens its own real, database-backed workspace connected to authorized AI providers.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {CAPABILITIES.map((c) => {
            const Icon = c.icon;
            return (
              <Link
                key={c.title}
                href={c.href}
                className="liquid-glass rounded-2xl p-5 hover:border-cyan-400/45 hover:-translate-y-1 transition-all group flex flex-col gap-3"
              >
                <div
                  className={`h-11 w-11 rounded-2xl bg-gradient-to-br ${c.color} border border-white/15 flex items-center justify-center group-hover:scale-105 transition`}
                >
                  <Icon className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-base">{c.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{c.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Pricing Preview */}
      <section id="pricing" className="max-w-7xl mx-auto w-full px-4 sm:px-8 py-16">
        <div className="text-center mb-12 space-y-2">
          <span className="text-xs uppercase tracking-[0.2em] text-purple-400 font-semibold">Plans</span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold">Scale Your Intelligence</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Server-enforced limits with secure Stripe &amp; Razorpay webhook verification.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PLAN_ORDER.map((id) => {
            const plan = PLANS[id];
            return (
              <div
                key={plan.id}
                className={`rounded-3xl p-6 flex flex-col gap-5 ${
                  plan.popular ? 'liquid-glow-border' : 'liquid-glass'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-xl">{plan.name}</h3>
                    {plan.popular && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-600 to-cyan-500 text-white">
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">{plan.tagline}</p>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="font-display text-3xl font-bold">
                      {formatCurrency(plan.monthlyPriceCents)}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">/ month</span>
                  </div>
                </div>
                <ul className="space-y-2 text-xs text-[var(--text-secondary)] flex-1">
                  {plan.features.slice(0, 5).map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  href="/subscription"
                  className={
                    plan.popular
                      ? 'btn-eather rounded-xl py-2.5 text-xs font-semibold text-center'
                      : 'btn-glass rounded-xl py-2.5 text-xs font-semibold text-center'
                  }
                >
                  Choose {plan.name}
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-[var(--border-glass)] py-8 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <EatherLogo size={24} />
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/explore" className="hover:text-[var(--text-primary)]">Explore AI</Link>
            <Link href="/studio" className="hover:text-[var(--text-primary)]">AI Studio</Link>
            <Link href="/subscription" className="hover:text-[var(--text-primary)]">Pricing</Link>
            <Link href="/auth" className="hover:text-[var(--text-primary)]">Sign In</Link>
          </div>
          <span>© {year} EATHER AI. Intelligence Beyond Limits.</span>
        </div>
      </footer>
    </div>
  );
}

