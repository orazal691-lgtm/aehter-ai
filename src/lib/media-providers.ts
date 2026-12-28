export function getImageProvider(): 'openai' | 'gemini' | 'replicate' | null {
  const pref = process.env.IMAGE_PROVIDER?.toLowerCase();
  if (pref === 'openai' && process.env.OPENAI_API_KEY) return 'openai';
  if (pref === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (pref === 'replicate' && process.env.REPLICATE_API_TOKEN) return 'replicate';
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.REPLICATE_API_TOKEN) return 'replicate';
  return null;
}

export function getVideoProvider(): 'runway' | 'luma' | 'replicate' | null {
  if (process.env.RUNWAY_API_KEY) return 'runway';
  if (process.env.LUMA_API_KEY) return 'luma';
  if (process.env.REPLICATE_API_TOKEN) return 'replicate';
  return null;
}

export async function generateImageBuffer(params: {
  prompt: string;
  style: string;
  aspectRatio: string;
}): Promise<{ buffer: Buffer; mimeType: string; provider: string; model: string }> {
  const provider = getImageProvider();
  if (!provider) {
    throw new Error(
      'Image generation is not configured. Add OPENAI_API_KEY, GEMINI_API_KEY (with Imagen access), or REPLICATE_API_TOKEN to your server environment variables.'
    );
  }

  const styledPrompt =
    params.style && params.style !== 'auto'
      ? `${params.prompt}\nStyle direction: ${params.style}, high detail, balanced composition.`
      : params.prompt;

  if (provider === 'openai') {
    const sizeMap: Record<string, string> = {
      '1:1': '1024x1024',
      '16:9': '1792x1024',
      '9:16': '1024x1792',
      '4:3': '1024x1024',
    };
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'dall-e-3',
        prompt: styledPrompt,
        n: 1,
        size: sizeMap[params.aspectRatio] || '1024x1024',
        response_format: 'b64_json',
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`OpenAI image error (${res.status}): ${text.slice(0, 260)}`);
    }
    const data = await res.json();
    const b64 = data?.data?.[0]?.b64_json;
    if (!b64) throw new Error('Image provider returned no image data.');
    return {
      buffer: Buffer.from(b64, 'base64'),
      mimeType: 'image/png',
      provider: 'openai',
      model: 'dall-e-3',
    };
  }

  if (provider === 'gemini') {
    const key = process.env.GEMINI_API_KEY!;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(
      key
    )}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt: styledPrompt }],
        parameters: { sampleCount: 1, aspectRatio: params.aspectRatio || '1:1' },
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Gemini Imagen error (${res.status}): ${text.slice(0, 260)}`);
    }
    const data = await res.json();
    const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
    if (!b64) throw new Error('Imagen returned no image bytes. Ensure Imagen API is enabled for your key.');
    return {
      buffer: Buffer.from(b64, 'base64'),
      mimeType: data?.predictions?.[0]?.mimeType || 'image/png',
      provider: 'gemini',
      model: 'imagen-3.0-generate-002',
    };
  }

  // Replicate (flux-schnell)
  const createRes = await fetch(
    'https://api.replicate.com/v1/models/black-forest-labs/flux-schnell/predictions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
        Prefer: 'wait',
      },
      body: JSON.stringify({
        input: {
          prompt: styledPrompt,
          aspect_ratio: params.aspectRatio || '1:1',
          output_format: 'png',
        },
      }),
    }
  );
  if (!createRes.ok) {
    const text = await createRes.text().catch(() => '');
    throw new Error(`Replicate image error (${createRes.status}): ${text.slice(0, 260)}`);
  }
  const prediction = await createRes.json();
  const outUrl = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
  if (!outUrl) throw new Error('Replicate returned no output image URL yet.');
  const imgRes = await fetch(outUrl);
  const arr = await imgRes.arrayBuffer();
  return {
    buffer: Buffer.from(arr),
    mimeType: 'image/png',
    provider: 'replicate',
    model: 'flux-schnell',
  };
}

export async function startVideoJob(params: {
  prompt: string;
  style: string;
  durationSec: number;
  aspectRatio: string;
  imageDataUrl?: string;
}): Promise<{ provider: string; externalJobId: string; status: string }> {
  const provider = getVideoProvider();
  if (!provider) {
    throw new Error(
      'Video generation is not configured. Add RUNWAY_API_KEY, LUMA_API_KEY, or REPLICATE_API_TOKEN to your server environment variables.'
    );
  }

  const styledPrompt = `${params.prompt} (Style: ${params.style})`;

  if (provider === 'runway') {
    const ratioMap: Record<string, string> = {
      '16:9': '1280:768',
      '9:16': '768:1280',
      '1:1': '960:960',
    };
    const res = await fetch('https://api.dev.runwayml.com/v1/image_to_video', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.RUNWAY_API_KEY}`,
        'X-Runway-Version': '2024-11-06',
      },
      body: JSON.stringify({
        model: 'gen3a_turbo',
        promptText: styledPrompt,
        promptImage: params.imageDataUrl,
        duration: params.durationSec <= 5 ? 5 : 10,
        ratio: ratioMap[params.aspectRatio] || '1280:768',
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Runway API error (${res.status}): ${text.slice(0, 260)}`);
    }
    const data = await res.json();
    return { provider: 'runway', externalJobId: data.id, status: 'PROCESSING' };
  }

  if (provider === 'luma') {
    const res = await fetch('https://api.lumalabs.ai/dream-machine/v1/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.LUMA_API_KEY}`,
      },
      body: JSON.stringify({
        prompt: styledPrompt,
        aspect_ratio: params.aspectRatio || '16:9',
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Luma API error (${res.status}): ${text.slice(0, 260)}`);
    }
    const data = await res.json();
    return { provider: 'luma', externalJobId: data.id, status: 'PROCESSING' };
  }

  // Replicate video
  const model = process.env.REPLICATE_VIDEO_MODEL || 'minimax/video-01';
  const res = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
    },
    body: JSON.stringify({
      input: {
        prompt: styledPrompt,
        ...(params.imageDataUrl ? { first_frame_image: params.imageDataUrl } : {}),
      },
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Replicate video error (${res.status}): ${text.slice(0, 260)}`);
  }
  const data = await res.json();
  return { provider: 'replicate', externalJobId: data.id, status: 'PROCESSING' };
}

export async function pollVideoJob(
  provider: string,
  externalJobId: string
): Promise<{ status: 'PROCESSING' | 'COMPLETED' | 'FAILED'; url?: string; progress: number; error?: string }> {
  if (provider === 'runway' && process.env.RUNWAY_API_KEY) {
    const res = await fetch(`https://api.dev.runwayml.com/v1/tasks/${externalJobId}`, {
      headers: {
        Authorization: `Bearer ${process.env.RUNWAY_API_KEY}`,
        'X-Runway-Version': '2024-11-06',
      },
    });
    if (!res.ok) return { status: 'FAILED', progress: 0, error: `Runway status error (${res.status})` };
    const data = await res.json();
    if (data.status === 'SUCCEEDED') {
      return { status: 'COMPLETED', progress: 100, url: data.output?.[0] };
    }
    if (data.status === 'FAILED') {
      return { status: 'FAILED', progress: 0, error: data.failure || 'Video generation failed' };
    }
    return { status: 'PROCESSING', progress: Math.round((data.progress || 0.2) * 100) };
  }

  if (provider === 'luma' && process.env.LUMA_API_KEY) {
    const res = await fetch(
      `https://api.lumalabs.ai/dream-machine/v1/generations/${externalJobId}`,
      { headers: { Authorization: `Bearer ${process.env.LUMA_API_KEY}` } }
    );
    if (!res.ok) return { status: 'FAILED', progress: 0, error: `Luma status error (${res.status})` };
    const data = await res.json();
    if (data.state === 'completed') {
      return { status: 'COMPLETED', progress: 100, url: data.assets?.video };
    }
    if (data.state === 'failed') {
      return { status: 'FAILED', progress: 0, error: data.failure_reason || 'Generation failed' };
    }
    return { status: 'PROCESSING', progress: 50 };
  }

  if (provider === 'replicate' && process.env.REPLICATE_API_TOKEN) {
    const res = await fetch(`https://api.replicate.com/v1/predictions/${externalJobId}`, {
      headers: { Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}` },
    });
    if (!res.ok) return { status: 'FAILED', progress: 0, error: `Replicate status error (${res.status})` };
    const data = await res.json();
    if (data.status === 'succeeded') {
      const url = Array.isArray(data.output) ? data.output[0] : data.output;
      return { status: 'COMPLETED', progress: 100, url };
    }
    if (data.status === 'failed' || data.status === 'canceled') {
      return { status: 'FAILED', progress: 0, error: data.error || 'Generation failed' };
    }
    return { status: 'PROCESSING', progress: 45 };
  }

  return { status: 'FAILED', progress: 0, error: 'Video provider credentials are not configured.' };
}

