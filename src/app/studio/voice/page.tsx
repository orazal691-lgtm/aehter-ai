'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  Loader2,
  Globe,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { EatherOrb3D } from '@/components/EatherOrb3D';
import { IntegrationBanner } from '@/components/IntegrationBanner';
import { useApp } from '@/components/AppProvider';

const LANG_OPTIONS = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'es-ES', label: 'Español' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'de-DE', label: 'Deutsch' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { code: 'ja-JP', label: '日本語 (Japanese)' },
  { code: 'zh-CN', label: '中文 (Mandarin)' },
];

export default function VoiceStudioPage() {
  const { user, integrations, toast } = useApp();
  const [lang, setLang] = useState('en-US');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [turns, setTurns] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [permState, setPermState] = useState<'idle' | 'granted' | 'denied'>('idle');

  const recRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      if (!selectedVoiceURI && list.length > 0) setSelectedVoiceURI(list[0].voiceURI);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }, [selectedVoiceURI]);

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    stopSpeaking();
    const clean = text.replace(/[#*`]/g, '').slice(0, 3500);
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = lang;
    const match = voices.find((v) => v.voiceURI === selectedVoiceURI);
    if (match) utter.voice = match;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const sendVoiceMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || !user) return;
    setTranscript('');
    setTurns((p) => [...p, { role: 'user', text: clean }]);
    setLoading(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          message: clean,
          modelId: 'eather-fast',
        }),
      });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({ error: 'Voice chat failed' }));
        toast(d.error || 'Voice chat failed', 'error');
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let reply = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split('\n\n');
        buf = events.pop() || '';
        for (const ev of events) {
          const line = ev.trim();
          if (!line.startsWith('data:')) continue;
          try {
            const p = JSON.parse(line.slice(5).trim());
            if (p.type === 'meta' && p.conversationId) setConversationId(p.conversationId);
            if (p.type === 'delta' && p.text) reply += p.text;
          } catch {
            // ignore
          }
        }
      }
      if (reply) {
        setTurns((p) => [...p, { role: 'assistant', text: reply }]);
        speakText(reply);
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleMic = async () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }

    // Explicitly request microphone permission first
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((tr) => tr.stop());
      setPermState('granted');
    } catch {
      setPermState('denied');
      toast('Microphone permission was denied. Enable it in browser settings.', 'error');
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      toast('Browser speech recognition is unavailable. Use Chrome/Edge or type below.', 'error');
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      onerror: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = lang;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript || '';
      setTranscript(spoken);
      if (spoken && user) sendVoiceMessage(spoken);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-violet-400 font-semibold">
              <Mic className="h-4 w-4" /> AI Voice Assistant
            </div>
            <h1 className="font-display text-3xl font-bold mt-1">Speak Naturally with EATHER AI</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Real browser Speech-to-Text &amp; Text-to-Speech across multiple languages, plus optional OpenAI Whisper/TTS when configured.
            </p>
          </div>
          {!integrations?.llm.configured && (
            <IntegrationBanner
              configured={false}
              label="Voice AI Replies"
              envHint={integrations?.llm.envHint || 'GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY'}
            />
          )}
        </div>

        <div className="liquid-glow-border rounded-3xl p-8 flex flex-col items-center text-center space-y-6">
          <div className="relative flex items-center justify-center">
            {listening && (
              <div className="absolute inset-0 rounded-full border-2 border-cyan-400/60 animate-ping" />
            )}
            <EatherOrb3D size={210} />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={toggleMic}
              className={`rounded-2xl px-6 py-3.5 text-sm font-semibold inline-flex items-center gap-2 transition ${
                listening
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-500/40'
                  : 'btn-eather'
              }`}
            >
              {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              <span>{listening ? 'Stop Listening' : 'Start Voice Conversation'}</span>
            </button>
            {speaking && (
              <button onClick={stopSpeaking} className="btn-glass rounded-2xl px-5 py-3.5 text-sm font-semibold inline-flex items-center gap-2 text-cyan-400">
                <VolumeX className="h-4 w-4" /> Stop Playback
              </button>
            )}
          </div>

          {permState === 'denied' && (
            <p className="text-xs text-rose-400">Microphone permission denied. Allow microphone access in browser settings to speak.</p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 w-full max-w-xl">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-cyan-400" />
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                className="input-eather rounded-xl px-3 py-1.5 text-xs"
              >
                {LANG_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#0d0e22]">{l.label}</option>
                ))}
              </select>
            </div>
            <select
              value={selectedVoiceURI}
              onChange={(e) => setSelectedVoiceURI(e.target.value)}
              className="input-eather rounded-xl px-3 py-1.5 text-xs max-w-[240px]"
            >
              {voices.length === 0 ? (
                <option className="bg-[#0d0e22]">Default system voice</option>
              ) : (
                voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI} className="bg-[#0d0e22]">
                    {v.name} ({v.lang})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex gap-2 w-full max-w-xl">
            <input
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendVoiceMessage(transcript)}
              placeholder="Or type a phrase to hear EATHER AI respond aloud..."
              className="input-eather flex-1 rounded-xl px-4 py-2.5 text-sm"
            />
            <button
              disabled={loading || !transcript.trim() || !user}
              onClick={() => sendVoiceMessage(transcript)}
              className="btn-glass rounded-xl px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 text-cyan-400" />}
            </button>
          </div>
        </div>

        {turns.length > 0 && (
          <div className="space-y-3">
            {turns.map((turn, idx) => (
              <div
                key={idx}
                className={`rounded-2xl p-4 text-sm flex items-start justify-between gap-3 ${
                  turn.role === 'user'
                    ? 'bg-purple-600/25 border border-purple-400/30'
                    : 'liquid-glass'
                }`}
              >
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-cyan-400 font-semibold">
                    {turn.role === 'user' ? 'You' : 'EATHER AI'}
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{turn.text}</p>
                </div>
                {turn.role === 'assistant' && (
                  <button
                    onClick={() => speakText(turn.text)}
                    className="btn-glass p-2 rounded-xl shrink-0"
                    title="Replay response"
                  >
                    <Volume2 className="h-4 w-4 text-cyan-400" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

