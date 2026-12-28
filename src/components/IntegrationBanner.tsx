'use client';

import { AlertTriangle, CheckCircle2 } from 'lucide-react';

interface IntegrationBannerProps {
  configured: boolean;
  label: string;
  provider?: string | null;
  envHint: string;
}

export function IntegrationBanner({
  configured,
  label,
  provider,
  envHint,
}: IntegrationBannerProps) {
  if (configured) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium bg-emerald-500/12 border border-emerald-400/30 text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>
          {label} connected{provider ? ` (${provider})` : ''}
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl p-4 bg-amber-500/10 border border-amber-400/35 text-sm flex items-start gap-3">
      <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <div className="font-semibold text-amber-300">
          {label} API setup required
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          To enable real {label.toLowerCase()} responses, configure{' '}
          <code className="px-1.5 py-0.5 rounded bg-black/30 text-amber-200 font-mono text-[11px]">
            {envHint}
          </code>{' '}
          in your server <code className="px-1 py-0.5 rounded bg-black/30 font-mono text-[11px]">.env</code> file and restart the server. Unconnected APIs never simulate fake results.
        </p>
      </div>
    </div>
  );
}

