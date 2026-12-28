import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { generateImageBuffer, getImageProvider } from '@/lib/media-providers';
import { saveUserBuffer, StorageNotConfiguredError } from '@/lib/storage';
import { checkQuota, recordUsage } from '@/lib/usage';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const images = await prisma.generatedImage.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 60,
  });

  return NextResponse.json({
    images,
    configured: Boolean(getImageProvider()),
    provider: getImageProvider(),
  });
}

const GenerateSchema = z.object({
  prompt: z.string().trim().min(3, 'Enter a descriptive prompt').max(2000),
  style: z.string().default('realistic'),
  aspectRatio: z.enum(['1:1', '16:9', '9:16', '4:3']).default('1:1'),
  parentImageId: z.string().optional().nullable(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const quota = await checkQuota(user.id, user.plan, 'image');
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason, code: 'QUOTA_EXCEEDED' }, { status: 402 });
  }

  const provider = getImageProvider();
  if (!provider) {
    return NextResponse.json(
      {
        error:
          'Image generation API is not configured yet. Add OPENAI_API_KEY, GEMINI_API_KEY (with Imagen access), or REPLICATE_API_TOKEN to your server .env file.',
        code: 'PROVIDER_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = GenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid image prompt.' },
      { status: 400 }
    );
  }

  try {
    const result = await generateImageBuffer({
      prompt: parsed.data.prompt,
      style: parsed.data.style,
      aspectRatio: parsed.data.aspectRatio,
    });
    const storagePath = await saveUserBuffer(
      user.id,
      'images',
      `eather-${Date.now()}.png`,
      result.buffer,
      'image/png'
    );

    const record = await prisma.generatedImage.create({
      data: {
        userId: user.id,
        prompt: parsed.data.prompt,
        style: parsed.data.style,
        aspectRatio: parsed.data.aspectRatio,
        provider: result.provider,
        model: result.model,
        status: 'COMPLETED',
        storagePath,
        parentImageId: parsed.data.parentImageId || null,
      },
    });

    await recordUsage({
      userId: user.id,
      feature: 'image',
      modelId: result.model,
      units: 1,
    });

    return NextResponse.json({ image: record }, { status: 201 });
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : 'Image generation failed.';
    await prisma.generatedImage.create({
      data: {
        userId: user.id,
        prompt: parsed.data.prompt,
        style: parsed.data.style,
        aspectRatio: parsed.data.aspectRatio,
        provider,
        model: 'error',
        status: 'FAILED',
        errorMessage: message,
      },
    });
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

