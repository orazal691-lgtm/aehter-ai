'use client';

import { useEffect, useState } from 'react';
import { Download, Smartphone, Check, X } from 'lucide-react';
import { useApp } from './AppProvider';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPwaButton({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const { toast } = useApp();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      toast('EATHER AI installed to your device!', 'success');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [toast]);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowGuide(true);
  };

  if (isInstalled) {
    return compact ? null : (
      <div className={`inline-flex items-center gap-1.5 text-xs text-emerald-400 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 ${className}`}>
        <Check className="h-3.5 w-3.5" /> App Installed
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstall}
        className={`btn-glass inline-flex items-center justify-center gap-2 rounded-xl font-medium transition ${
          compact ? 'px-2.5 py-2 text-xs w-full' : 'px-4 py-2.5 text-sm'
        } ${className}`}
      >
        <Download className="h-4 w-4 text-cyan-400 shrink-0" />
        <span>Install EATHER AI</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="liquid-glass-strong max-w-md w-full rounded-3xl p-6 relative">
            <button
              onClick={() => setShowGuide(false)}
              className="absolute right-4 top-4 p-1.5 rounded-lg hover:bg-white/10"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-purple-600/30 to-cyan-500/30 border border-cyan-400/30 flex items-center justify-center">
                <Smartphone className="h-5 w-5 text-cyan-400" />
              </div>
              <div>
                <h3 className="font-display font-bold text-lg">Install EATHER AI</h3>
                <p className="text-xs text-[var(--text-muted)]">Add as a standalone app on any device</p>
              </div>
            </div>
            <div className="space-y-3 text-sm text-[var(--text-secondary)]">
              <div className="rounded-xl p-3 bg-white/5 border border-[var(--border-glass)]">
                <div className="font-semibold text-[var(--text-primary)] mb-1">Windows / macOS (Chrome or Edge)</div>
                <p className="text-xs">Click the install icon in the browser address bar, or open menu → <strong>Cast, save, and share</strong> → <strong>Install EATHER AI</strong>.</p>
              </div>
              <div className="rounded-xl p-3 bg-white/5 border border-[var(--border-glass)]">
                <div className="font-semibold text-[var(--text-primary)] mb-1">iPhone / iPad (Safari)</div>
                <p className="text-xs">Tap the <strong>Share</strong> icon at the bottom of Safari, then select <strong>Add to Home Screen</strong>.</p>
              </div>
              <div className="rounded-xl p-3 bg-white/5 border border-[var(--border-glass)]">
                <div className="font-semibold text-[var(--text-primary)] mb-1">Android (Chrome)</div>
                <p className="text-xs">Tap the three-dot menu → <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
              </div>
            </div>
            <button
              onClick={() => setShowGuide(false)}
              className="btn-eather w-full rounded-xl py-2.5 text-sm font-semibold mt-5"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

