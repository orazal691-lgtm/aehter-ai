import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const contentType = req.headers.get('content-type') || '';

  // Text-to-Speech via OpenAI if configured
  if (contentType.includes('application/json')) {
    const body = (await req.json().catch(() => null)) as { text?: string; voice?: string } | null;
    if (!body?.text?.trim()) {
      return NextResponse.json({ error: 'Text is required for speech synthesis.' }, { status: 400 });
    }
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        {
          error: 'Cloud TTS requires OPENAI_API_KEY. Use the built-in browser voice mode directly.',
          code: 'VOICE_CLOUD_NOT_CONFIGURED',
        },
        { status: 503 }
      );
    }

    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'tts-1',
        voice: ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'].includes(body.voice || '')
          ? body.voice
          : 'nova',
        input: body.text.slice(0, 4000),
      }),
    });

    if (!res.ok) {
      return NextResponse.json({ error: `TTS provider error (${res.status}).` }, { status: 502 });
    }
    const audioBuffer = await res.arrayBuffer();
    return new Response(audioBuffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  }

  // Speech-to-Text via OpenAI Whisper if configured
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      {
        error: 'Whisper transcription requires OPENAI_API_KEY. Use browser microphone speech recognition instead.',
        code: 'VOICE_CLOUD_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }

  const form = await req.formData().catch(() => null);
  const audio = form?.get('audio');
  if (!(audio instanceof File)) {
    return NextResponse.json({ error: 'Audio file is required.' }, { status: 400 });
  }

  const outForm = new FormData();
  outForm.append('file', audio);
  outForm.append('model', 'whisper-1');

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: outForm,
  });

  if (!res.ok) {
    return NextResponse.json({ error: `Transcription error (${res.status}).` }, { status: 502 });
  }
  const data = await res.json();
  return NextResponse.json({ text: data.text || '' });
}

