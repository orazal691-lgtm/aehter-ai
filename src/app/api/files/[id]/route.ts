import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getGuestSession } from '@/lib/guest';
import { deleteStoredFile, readStoredFile, StorageNotConfiguredError } from '@/lib/storage';

async function loadAuthorizedFile(id: string) {
  const user = await getCurrentUser();
  const file = await prisma.uploadedFile.findUnique({ where: { id } });
  if (!file) return { status: 404 as const, file: null };

  if (user && file.userId === user.id) {
    return { status: 200 as const, file };
  }

  if (!user && file.guestSessionId) {
    const guest = await getGuestSession();
    if (guest && file.guestSessionId === guest.id) {
      return { status: 200 as const, file };
    }
  }

  return { status: user ? (404 as const) : (401 as const), file: null };
}

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const auth = await loadAuthorizedFile(params.id);
  if (!auth.file) {
    return NextResponse.json(
      { error: auth.status === 401 ? 'Unauthorized' : 'File not found.' },
      { status: auth.status }
    );
  }
  const { file } = auth;

  const { searchParams } = new URL(req.url);
  if (searchParams.get('meta') === 'true') {
    return NextResponse.json({
      file: {
        id: file.id,
        originalName: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        pageCount: file.pageCount,
        extractedText: file.extractedText,
        createdAt: file.createdAt,
      },
    });
  }

  let buffer: Buffer;
  try {
    buffer = await readStoredFile(file.storagePath);
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json({ error: 'Stored file is unavailable.' }, { status: 404 });
  }
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': file.mimeType,
      'Content-Disposition': `inline; filename="${encodeURIComponent(file.originalName)}"`,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const auth = await loadAuthorizedFile(params.id);
  if (!auth.file) {
    return NextResponse.json(
      { error: auth.status === 401 ? 'Unauthorized' : 'File not found.' },
      { status: auth.status }
    );
  }

  await deleteStoredFile(auth.file.storagePath);
  await prisma.uploadedFile.delete({ where: { id: auth.file.id } });
  return NextResponse.json({ ok: true });
}
