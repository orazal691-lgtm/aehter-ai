'use client';

import Link from 'next/link';
import { WifiOff, RefreshCw } from 'lucide-react';
import { EatherLogo } from '@/components/EatherLogo';

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="liquid-glow-border rounded-3xl max-w-md w-full p-8 text-center space-y-5">
        <div className="flex justify-center">
          <EatherLogo size={44} />
        </div>
        <div className="h-14 w-14 mx-auto rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center">
          <WifiOff className="h-7 w-7 text-cyan-400" />
        </div>
        <h1 className="font-display text-2xl font-bold">You&apos;re Offline</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          EATHER AI could not reach the network. Reconnect to continue streaming conversations and accessing your saved studios.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => window.location.reload()}
            className="btn-eather rounded-xl px-5 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className="h-4 w-4" /> Retry Connection
          </button>
          <Link href="/chat" className="btn-glass rounded-xl px-5 py-2.5 text-sm font-medium">
            Open App
          </Link>
        </div>
      </div>
    </div>
  );
}

