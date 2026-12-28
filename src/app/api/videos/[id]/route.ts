import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { pollVideoJob } from '@/lib/media-providers';

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let video = await prisma.generatedVideo.findUnique({ where: { id: params.id } });
  if (!video || video.userId !== user.id) {
    return NextResponse.json({ error: 'Video not found.' }, { status: 404 });
  }

  if ((video.status === 'PROCESSING' || video.status === 'QUEUED') && video.externalJobId) {
    const polled = await pollVideoJob(video.provider, video.externalJobId);
    video = await prisma.generatedVideo.update({
      where: { id: video.id },
      data: {
        status: polled.status,
        progress: polled.progress,
        remoteUrl: polled.url || video.remoteUrl,
        errorMessage: polled.error || null,
      },
    });
  }

  return NextResponse.json({ video });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const video = await prisma.generatedVideo.findUnique({ where: { id: params.id } });
  if (!video || video.userId !== user.id) {
    return NextResponse.json({ error: 'Video not found.' }, { status: 404 });
  }
  await prisma.generatedVideo.delete({ where: { id: video.id } });
  return NextResponse.json({ ok: true });
}

