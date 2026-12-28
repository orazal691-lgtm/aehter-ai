import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { attachGuestCookie, getOrCreateGuestSession } from '@/lib/guest';
import {
  GUEST_MAX_FILE_SIZE_MB,
  GUEST_MAX_UPLOADS,
  validateGuestFileUpload,
} from '@/lib/guest-file-rules';
import { PLANS } from '@/lib/plans';
import {
  ALLOWED_MIME_TYPES,
  extractTextFromFile,
  saveUserBuffer,
  StorageNotConfiguredError,
} from '@/lib/storage';
import { checkQuota } from '@/lib/usage';
import { getClientIp } from '@/lib/rate-limit';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const files = await prisma.uploadedFile.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 80,
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      pageCount: true,
      createdAt: true,
      conversationId: true,
      extractedText: true,
    },
  });

  return NextResponse.json({
    files: files.map((f) => ({
      ...f,
      hasExtractedText: Boolean(f.extractedText),
      textPreview: f.extractedText ? f.extractedText.slice(0, 400) : null,
      extractedText: undefined,
    })),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: 'Invalid multipart upload.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
  }

  const mime = file.type || 'application/octet-stream';

  // =========================================================================
  // GUEST UPLOAD RULES: Document/text files ONLY. No images, PPT, audio/video!
  // =========================================================================
  if (!user) {
    const check = validateGuestFileUpload(file.name, mime);
    if (!check.allowed) {
      return NextResponse.json(
        { error: check.reason, code: 'GUEST_FILE_NOT_ALLOWED' },
        { status: 403 }
      );
    }

    const maxBytes = GUEST_MAX_FILE_SIZE_MB * 1024 * 1024;
    if (file.size > maxBytes) {
      return NextResponse.json(
        {
          error: `Guest file uploads are limited to ${GUEST_MAX_FILE_SIZE_MB} MB. Sign in for larger files.`,
        },
        { status: 413 }
      );
    }

    const guest = await getOrCreateGuestSession(getClientIp(req));
    if (guest.uploadCount >= GUEST_MAX_UPLOADS) {
      const res = NextResponse.json(
        {
          error: `Guest upload limit reached (${GUEST_MAX_UPLOADS} files). Sign in for more uploads.`,
        },
        { status: 402 }
      );
      if (guest.newRawToken) attachGuestCookie(res, guest.newRawToken);
      return res;
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    let storagePath: string;
    try {
      storagePath = await saveUserBuffer(`guest-${guest.id}`, 'uploads', file.name, buffer, mime);
    } catch (err) {
      if (err instanceof StorageNotConfiguredError) {
        return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
      }
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'File upload storage failed.' },
        { status: 500 }
      );
    }
    const { text, pageCount } = await extractTextFromFile(buffer, mime, file.name);

    const saved = await prisma.$transaction(async (tx) => {
      await tx.guestSession.update({
        where: { id: guest.id },
        data: { uploadCount: { increment: 1 } },
      });
      return tx.uploadedFile.create({
        data: {
          userId: null,
          guestSessionId: guest.id,
          originalName: file.name,
          mimeType: mime,
          sizeBytes: file.size,
          storagePath,
          extractedText: text,
          pageCount,
        },
      });
    });

    const res = NextResponse.json(
      {
        file: {
          id: saved.id,
          originalName: saved.originalName,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          pageCount: saved.pageCount,
          hasExtractedText: Boolean(saved.extractedText),
          textPreview: saved.extractedText ? saved.extractedText.slice(0, 800) : null,
          createdAt: saved.createdAt,
        },
      },
      { status: 201 }
    );
    if (guest.newRawToken) attachGuestCookie(res, guest.newRawToken);
    return res;
  }

  // =========================================================================
  // AUTHENTICATED UPLOAD RULES
  // =========================================================================
  const quota = await checkQuota(user.id, user.plan, 'upload');
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 402 });
  }

  const maxBytes = PLANS[user.plan].limits.maxFileSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    return NextResponse.json(
      {
        error: `File exceeds the ${PLANS[user.plan].limits.maxFileSizeMB} MB limit on the ${PLANS[user.plan].name} plan.`,
      },
      { status: 413 }
    );
  }

  const extOk = /\.(pdf|docx|xlsx|xls|csv|txt|md|json|js|ts|tsx|jsx|py|html|css|sql|png|jpg|jpeg|webp|gif)$/i.test(
    file.name
  );
  if (!ALLOWED_MIME_TYPES.has(mime) && !extOk) {
    return NextResponse.json(
      { error: `Unsupported file type (${mime}). Upload PDF, DOCX, XLSX, CSV, TXT, code, or image files.` },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  let storagePath: string;
  try {
    storagePath = await saveUserBuffer(user.id, 'uploads', file.name, buffer, mime);
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'File upload storage failed.' },
      { status: 500 }
    );
  }
  const { text, pageCount } = await extractTextFromFile(buffer, mime, file.name);

  const conversationId = formData.get('conversationId')
    ? String(formData.get('conversationId'))
    : null;

  const saved = await prisma.uploadedFile.create({
    data: {
      userId: user.id,
      conversationId,
      originalName: file.name,
      mimeType: mime,
      sizeBytes: file.size,
      storagePath,
      extractedText: text,
      pageCount,
    },
  });

  return NextResponse.json(
    {
      file: {
        id: saved.id,
        originalName: saved.originalName,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        pageCount: saved.pageCount,
        hasExtractedText: Boolean(saved.extractedText),
        textPreview: saved.extractedText ? saved.extractedText.slice(0, 800) : null,
        createdAt: saved.createdAt,
      },
    },
    { status: 201 }
  );
}
