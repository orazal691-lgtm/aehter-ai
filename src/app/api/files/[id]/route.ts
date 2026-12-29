import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getGuestSession } from '@/lib/guest';
import {
  createSignedFileUrl,
  deleteStoredFileStrict,
  isSupabaseObjectPath,
  readStoredFile,
  StorageNotConfiguredError,
} from '@/lib/storage';
import { getUserStorageSummary } from '@/lib/storage-stats';
import { getFileExtension, getPreviewKind, classifyFileCategory } from '@/lib/file-library';

export const dynamic = 'force-dynamic';

async function loadAuthorizedFile(id: string) {
  const user = await getCurrentUser();
  const file = await prisma.uploadedFile.findUnique({
    where: { id },
    include: { conversation: { select: { title: true } } },
  });
  if (!file) return { status: 404 as const, file: null, user: null, guestId: null };

  if (user && file.userId === user.id) {
    return { status: 200 as const, file, user, guestId: null };
  }

  if (!user && file.guestSessionId) {
    const guest = await getGuestSession();
    if (guest && file.guestSessionId === guest.id) {
      return { status: 200 as const, file, user: null, guestId: guest.id };
    }
  }

  // Return 404 to authenticated non-owners so file IDs are never disclosed across users
  return { status: user ? (404 as const) : (401 as const), file: null, user: null, guestId: null };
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
  const download = searchParams.get('download') === 'true';

  if (searchParams.get('meta') === 'true') {
    return NextResponse.json({
      file: {
        id: file.id,
        originalName: file.originalName,
        extension: getFileExtension(file.originalName),
        mimeType: file.mimeType,
        category: classifyFileCategory(file.originalName, file.mimeType),
        previewKind: getPreviewKind(file.originalName, file.mimeType),
        sizeBytes: file.sizeBytes,
        pageCount: file.pageCount,
        conversationId: file.conversationId,
        conversationTitle: file.conversation?.title || null,
        extractedText: file.extractedText,
        storageBackend: isSupabaseObjectPath(file.storagePath) ? 'supabase' : 'local',
        createdAt: file.createdAt,
      },
    });
  }

  // Generate a short-lived private Supabase signed URL (or authenticated proxy URL for local dev)
  if (searchParams.get('signed') === 'true') {
    try {
      const signedUrl = await createSignedFileUrl(file.storagePath, 180, {
        download,
        filename: file.originalName,
      });
      if (signedUrl) {
        return NextResponse.json({
          url: signedUrl,
          expiresIn: 180,
          mode: 'signed',
          fileName: file.originalName,
          mimeType: file.mimeType,
        });
      }
      return NextResponse.json({
        url: `/api/files/${file.id}${download ? '?download=true' : ''}`,
        expiresIn: null,
        mode: 'authenticated',
        fileName: file.originalName,
        mimeType: file.mimeType,
      });
    } catch (err) {
      if (err instanceof StorageNotConfiguredError) {
        return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
      }
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Could not prepare secure file URL.' },
        { status: 502 }
      );
    }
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

  const disposition = download ? 'attachment' : 'inline';
  const safeEncodedName = encodeURIComponent(file.originalName);
  const rangeHeader = req.headers.get('range');

  // Support byte-range requests so MP4/WebM video previews seek cleanly
  if (rangeHeader && !download && buffer.length > 0) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(Number.parseInt(match[2], 10), buffer.length - 1) : buffer.length - 1;
      if (start >= 0 && start <= end && end < buffer.length) {
        const chunk = buffer.subarray(start, end + 1);
        return new Response(new Uint8Array(chunk), {
          status: 206,
          headers: {
            'Content-Type': file.mimeType,
            'Content-Range': `bytes ${start}-${end}/${buffer.length}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunk.length),
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'private, max-age=300',
          },
        });
      }
    }
  }

  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': file.mimeType,
      'Content-Length': String(buffer.length),
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `${disposition}; filename="${safeEncodedName}"; filename*=UTF-8''${safeEncodedName}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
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

  const { file, user, guestId } = auth;

  // Step 1: Strictly remove the actual object from Supabase Storage / local disk FIRST.
  // If storage deletion fails, abort and keep the DB record intact (no orphaned files or false success).
  let removal;
  try {
    removal = await deleteStoredFileStrict(file.storagePath);
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Deletion aborted so data stays consistent: ${err.message}`
            : 'Could not delete file from storage. Please try again.',
        code: 'STORAGE_DELETE_FAILED',
      },
      { status: 502 }
    );
  }

  // Step 2: Remove the DB metadata record scoped strictly to the verified owner.
  const deleted = await prisma.uploadedFile.deleteMany({
    where: user
      ? { id: file.id, userId: user.id }
      : { id: file.id, guestSessionId: guestId, userId: null },
  });

  if (deleted.count === 0) {
    return NextResponse.json(
      { error: 'Database record could not be deleted or was already removed.' },
      { status: 404 }
    );
  }

  const storage = user ? await getUserStorageSummary(user.id, user.plan) : null;

  return NextResponse.json({
    ok: true,
    deletedId: file.id,
    releasedBytes: file.sizeBytes,
    storageBackend: removal.backend,
    alreadyMissingInStorage: removal.alreadyMissing,
    storage,
  });
}
