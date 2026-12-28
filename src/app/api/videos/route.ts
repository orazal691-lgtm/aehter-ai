import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getVideoProvider, startVideoJob } from '@/lib/media-providers';
import { readStoredFile } from '@/lib/storage';
import { checkQuota, recordUsage } from '@/lib/usage';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const videos = await prisma.generatedVideo.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });

  return NextResponse.json({
    videos,
    configured: Boolean(getVideoProvider()),
    provider: getVideoProvider(),
  });
}

const VideoSchema = z.object({
  prompt: z.string().trim().min(3, 'Enter a video prompt').max(1500),
  style: z.string().default('cinematic'),
  durationSec: z.number().int().min(4).max(15).default(5),
  aspectRatio: z.enum(['16:9', '9:16', '1:1']).default('16:9'),
  sourceFileId: z.string().optional().nullable(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const quota = await checkQuota(user.id, user.plan, 'video');
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason, code: 'QUOTA_EXCEEDED' }, { status: 402 });
  }

  const provider = getVideoProvider();
  if (!provider) {
    return NextResponse.json(
      {
        error:
          'Video generation API is not configured yet. Add RUNWAY_API_KEY, LUMA_API_KEY, or REPLICATE_API_TOKEN to your server .env file.',
        code: 'PROVIDER_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = VideoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid video prompt.' },
      { status: 400 }
    );
  }

  let imageDataUrl: string | undefined;
  if (parsed.data.sourceFileId) {
    const file = await prisma.uploadedFile.findFirst({
      where: { id: parsed.data.sourceFileId, userId: user.id },
    });
    if (file && file.mimeType.startsWith('image/')) {
      const buf = await readStoredFile(file.storagePath);
      imageDataUrl = `data:${file.mimeType};base64,${buf.toString('base64')}`;
    }
  }

  try {
    const job = await startVideoJob({
      prompt: parsed.data.prompt,
      style: parsed.data.style,
      durationSec: parsed.data.durationSec,
      aspectRatio: parsed.data.aspectRatio,
      imageDataUrl,
    });

    const video = await prisma.generatedVideo.create({
      data: {
        userId: user.id,
        prompt: parsed.data.prompt,
        style: parsed.data.style,
        durationSec: parsed.data.durationSec,
        aspectRatio: parsed.data.aspectRatio,
        sourceFileId: parsed.data.sourceFileId || null,
        provider: job.provider,
        externalJobId: job.externalJobId,
        status: job.status,
        progress: 10,
      },
    });

    await recordUsage({ userId: user.id, feature: 'video', modelId: job.provider, units: 1 });
    return NextResponse.json({ video }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Video generation failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

