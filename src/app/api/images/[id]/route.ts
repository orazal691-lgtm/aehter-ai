import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { deleteStoredFile, readStoredFile, StorageNotConfiguredError } from '@/lib/storage';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const img = await prisma.generatedImage.findUnique({ where: { id: params.id } });
  if (!img || img.userId !== user.id || !img.storagePath) {
    return NextResponse.json({ error: 'Image not found.' }, { status: 404 });
  }

  let buffer: Buffer;
  try {
    buffer = await readStoredFile(img.storagePath);
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json({ error: 'Stored image is unavailable.' }, { status: 404 });
  }
  const { searchParams } = new URL(req.url);
  const dl = searchParams.get('download') === 'true';

  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': dl
        ? `attachment; filename="eather-ai-${img.id}.png"`
        : 'inline',
      'Cache-Control': 'private, max-age=86400',
    },
  });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const img = await prisma.generatedImage.findUnique({ where: { id: params.id } });
  if (!img || img.userId !== user.id) {
    return NextResponse.json({ error: 'Image not found.' }, { status: 404 });
  }
  if (img.storagePath) await deleteStoredFile(img.storagePath);
  await prisma.generatedImage.delete({ where: { id: img.id } });
  return NextResponse.json({ ok: true });
}

