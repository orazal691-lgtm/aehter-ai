'use client';

import Link from 'next/link';
import {
  PenTool,
  Code2,
  Globe,
  GraduationCap,
  ImageIcon,
  Video,
  FileText,
  Presentation,
  Mic,
  Zap,
  ArrowUpRight,
  FileSearch,
  Bot,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';

const EXPLORE_ITEMS = [
  { href: '/studio/documents', title: 'AI Writing', desc: 'Essays, articles, reports, emails, grammar fixes, rewriting, and translations with PDF/DOCX export.', icon: PenTool, gradient: 'from-blue-600/30 to-purple-500/20', badge: 'Export Ready' },
  { href: '/studio/code', title: 'AI Coding', desc: 'Generate, explain, debug, format & preview HTML, CSS, JavaScript, Python, React, and Next.js code.', icon: Code2, gradient: 'from-cyan-500/30 to-blue-600/20', badge: 'Live Sandbox' },
  { href: '/studio/research', title: 'AI Research', desc: 'Live source-based web research, comparisons, organized notes, and verified citation reports.', icon: Globe, gradient: 'from-indigo-500/30 to-cyan-500/20', badge: 'Cited Sources' },
  { href: '/studio/learning', title: 'AI Learning', desc: 'Homework help, step-by-step math & science tutoring, vocabulary, interactive quizzes, and flashcards.', icon: GraduationCap, gradient: 'from-teal-500/30 to-emerald-500/20', badge: 'Interactive' },
  { href: '/studio/image', title: 'AI Image', desc: 'Text-to-image studio with realistic, 3D, anime, digital art, cinematic, logos, posters & variations.', icon: ImageIcon, gradient: 'from-pink-500/30 to-purple-600/20', badge: 'Image API' },
  { href: '/studio/video', title: 'AI Video', desc: 'Text-to-video and image-to-video generator with style, duration, ratio & live job tracking.', icon: Video, gradient: 'from-amber-500/30 to-rose-500/20', badge: 'Video API' },
  { href: '/studio/documents', title: 'AI Documents', desc: 'Draft, polish, save to database, and download polished DOCX and PDF documents.', icon: FileText, gradient: 'from-sky-500/30 to-indigo-500/20', badge: 'DOCX & PDF' },
  { href: '/studio/presentations', title: 'AI Presentations', desc: 'Generate decks from prompts or documents, edit & reorder slides, and export PPTX or PDF.', icon: Presentation, gradient: 'from-emerald-500/30 to-cyan-500/20', badge: 'PPTX & PDF' },
  { href: '/studio/voice', title: 'AI Voice', desc: 'Microphone speech-to-text, multilingual voice synthesis, playback controls & waveform visualizer.', icon: Mic, gradient: 'from-violet-500/30 to-fuchsia-500/20', badge: 'Multilingual' },
  { href: '/studio/productivity', title: 'AI Productivity', desc: 'Meeting summaries, email replies, project planners, and reusable workflow templates.', icon: Zap, gradient: 'from-yellow-500/25 to-orange-500/20', badge: 'Workflows' },
  { href: '/studio/pdf', title: 'AI PDF Analyzer', desc: 'Upload real PDFs, extract text, ask Q&A, summarize, translate & export notes.', icon: FileSearch, gradient: 'from-rose-500/30 to-pink-500/20', badge: 'PDF Parsing' },
  { href: '/assistants', title: 'Custom AI Assistants', desc: 'Create personal reusable AI personas with custom instructions, icons, and private sharing.', icon: Bot, gradient: 'from-purple-600/30 to-cyan-500/20', badge: 'Personal AI' },
];

export default function ExplorePage() {
  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        <div className="space-y-2">
          <div className="text-xs uppercase tracking-[0.2em] text-cyan-400 font-semibold">Explore AI</div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            Discover Every <span className="text-gradient-eather">EATHER AI</span> Capability
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Jump straight into specialized workspaces for writing, coding, research, learning, visual creation, voice, and productivity.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {EXPLORE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="liquid-glass rounded-3xl p-5 hover:border-cyan-400/50 hover:-translate-y-1 transition-all group flex flex-col gap-4"
              >
                <div className="flex items-start justify-between">
                  <div className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${item.gradient} border border-white/15 flex items-center justify-center`}>
                    <Icon className="h-6 w-6 text-white" />
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/8 text-cyan-300 border border-white/10">
                    {item.badge}
                  </span>
                </div>
                <div className="flex-1">
                  <h2 className="font-display text-lg font-bold flex items-center gap-1.5">
                    {item.title}
                    <ArrowUpRight className="h-4 w-4 opacity-0 group-hover:opacity-100 text-cyan-400 transition" />
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">{item.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

