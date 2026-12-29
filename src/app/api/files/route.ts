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
  deleteStoredFileStrict,
  extractTextFromFile,
  isSupabaseObjectPath,
  saveUserBuffer,
  StorageNotConfiguredError,
} from '@/lib/storage';
import { getUserStorageSummary } from '@/lib/storage-stats';
import {
  classifyFileCategory,
  formatStorageSize,
  getFileExtension,
  getPreviewKind,
  type FileCategoryFilter,
  type FileSortOption,
  type LibraryFileItem,
} from '@/lib/file-library';
import { checkQuota } from '@/lib/usage';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const AUTH_UPLOAD_EXT_RE =
  /\.(pdf|doc|docx|xls|xlsx|csv|ppt|pptx|txt|md|rtf|json|js|ts|tsx|jsx|py|html|css|sql|xml|yaml|yml|log|jpg|jpeg|png|webp|gif|bmp|avif|mp4|webm|mov|zip|rar|7z|tar|gz)$/i;

const VALID_CATEGORIES = new Set<FileCategoryFilter>([
  'all',
  'pdf',
  'images',
  'documents',
  'videos',
  'archives',
  'others',
]);

const VALID_SORTS = new Set<FileSortOption>([
  'newest',
  'oldest',
  'name',
  'size_desc',
  'size_asc',
]);

type MappedSourceRow = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  createdAt: Date;
  conversationId: string | null;
  storagePath: string;
  extractedText?: string | null;
  conversation?: { title: string } | null;
};

function mapFileToLibraryItem(f: MappedSourceRow): LibraryFileItem {
  return {
    id: f.id,
    originalName: f.originalName,
    extension: getFileExtension(f.originalName),
    mimeType: f.mimeType,
    category: classifyFileCategory(f.originalName, f.mimeType),
    previewKind: getPreviewKind(f.originalName, f.mimeType),
    sizeBytes: f.sizeBytes,
    pageCount: f.pageCount,
    createdAt: f.createdAt.toISOString(),
    conversationId: f.conversationId,
    conversationTitle: f.conversation?.title || null,
    hasExtractedText: Boolean(f.extractedText),
    textPreview: f.extractedText ? f.extractedText.slice(0, 400) : null,
    storageBackend: isSupabaseObjectPath(f.storagePath) ? 'supabase' : 'local',
  };
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const rawCategory = (searchParams.get('category') || 'all').toLowerCase() as FileCategoryFilter;
  const category: FileCategoryFilter = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'all';
  const rawSort = (searchParams.get('sort') || 'newest').toLowerCase() as FileSortOption;
  const sort: FileSortOption = VALID_SORTS.has(rawSort) ? rawSort : 'newest';

  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get('pageSize') || '24', 10) || 24)
  );

  const [storage, allMeta] = await Promise.all([
    getUserStorageSummary(user.id, user.plan),
    prisma.uploadedFile.findMany({
      where: { userId: user.id },
      select: { id: true, originalName: true, mimeType: true },
    }),
  ]);

  const categoryCounts: Record<FileCategoryFilter, number> = {
    all: allMeta.length,
    pdf: 0,
    images: 0,
    documents: 0,
    videos: 0,
    archives: 0,
    others: 0,
  };

  for (const row of allMeta) {
    const cat = classifyFileCategory(row.originalName, row.mimeType);
    categoryCounts[cat] += 1;
  }

  const baseWhere = {
    userId: user.id,
    ...(q ? { originalName: { contains: q, mode: 'insensitive' as const } } : {}),
  };

  const orderBy =
    sort === 'oldest'
      ? ({ createdAt: 'asc' } as const)
      : sort === 'name'
      ? ({ originalName: 'asc' } as const)
      : sort === 'size_desc'
      ? ({ sizeBytes: 'desc' } as const)
      : sort === 'size_asc'
      ? ({ sizeBytes: 'asc' } as const)
      : ({ createdAt: 'desc' } as const);

  let pageRows: MappedSourceRow[] = [];
  let totalFiltered = 0;

  if (category === 'all') {
    const [count, rows] = await Promise.all([
      prisma.uploadedFile.count({ where: baseWhere }),
      prisma.uploadedFile.findMany({
        where: baseWhere,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          pageCount: true,
          createdAt: true,
          conversationId: true,
          storagePath: true,
          extractedText: true,
          conversation: { select: { title: true } },
        },
      }),
    ]);
    totalFiltered = count;
    pageRows = rows;
  } else {
    const candidates = await prisma.uploadedFile.findMany({
      where: baseWhere,
      orderBy,
      select: { id: true, originalName: true, mimeType: true },
    });
    const matchedIds = candidates
      .filter((row) => classifyFileCategory(row.originalName, row.mimeType) === category)
      .map((row) => row.id);

    totalFiltered = matchedIds.length;
    const pagedIds = matchedIds.slice((page - 1) * pageSize, page * pageSize);

    if (pagedIds.length === 0) {
      pageRows = [];
    } else {
      const unordered = await prisma.uploadedFile.findMany({
        where: { id: { in: pagedIds }, userId: user.id },
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          pageCount: true,
          createdAt: true,
          conversationId: true,
          storagePath: true,
          extractedText: true,
          conversation: { select: { title: true } },
        },
      });
      const orderMap = new Map(pagedIds.map((id, idx) => [id, idx]));
      pageRows = unordered.sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));

  return NextResponse.json({
    files: pageRows.map(mapFileToLibraryItem),
    storage,
    categoryCounts,
    pagination: {
      page,
      pageSize,
      total: totalFiltered,
      totalPages,
      hasPrev: page > 1,
      hasNext: page < totalPages,
    },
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

  if (file.size <= 0) {
    return NextResponse.json({ error: 'Cannot upload an empty file.' }, { status: 400 });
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

    let saved;
    try {
      saved = await prisma.$transaction(async (tx) => {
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
    } catch {
      // Prevent orphaned storage file if DB write fails
      await deleteStoredFileStrict(storagePath).catch(() => {});
      return NextResponse.json({ error: 'Could not save uploaded file metadata.' }, { status: 500 });
    }

    const res = NextResponse.json(
      {
        file: mapFileToLibraryItem(saved),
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

  if (!ALLOWED_MIME_TYPES.has(mime) && !AUTH_UPLOAD_EXT_RE.test(file.name)) {
    return NextResponse.json(
      {
        error: `Unsupported file type (${mime}). Upload PDF, JPG, PNG, WEBP, DOC, DOCX, XLSX, CSV, PPT, TXT, ZIP, MP4, or code files.`,
      },
      { status: 400 }
    );
  }

  // Server-side storage quota enforcement from real DB byte sum
  const currentStorage = await getUserStorageSummary(user.id, user.plan);
  if (currentStorage.usedBytes + file.size > currentStorage.limitBytes) {
    return NextResponse.json(
      {
        error: `Not enough storage space. You have ${formatStorageSize(
          currentStorage.availableBytes
        )} left of ${formatStorageSize(currentStorage.limitBytes)} on the ${
          PLANS[user.plan].name
        } plan. Delete unused files in your Library or upgrade your plan.`,
        code: 'STORAGE_LIMIT_EXCEEDED',
        storage: currentStorage,
      },
      { status: 402 }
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
  const conversationIdRaw = formData.get('conversationId')
    ? String(formData.get('conversationId'))
    : null;

  let conversationId: string | null = null;
  if (conversationIdRaw) {
    const ownsConv = await prisma.conversation.findFirst({
      where: { id: conversationIdRaw, userId: user.id },
      select: { id: true },
    });
    if (ownsConv) conversationId = ownsConv.id;
  }

  let saved;
  try {
    saved = await prisma.uploadedFile.create({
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
      include: { conversation: { select: { title: true } } },
    });
  } catch {
    // Prevent orphaned storage file if DB record fails to persist
    await deleteStoredFileStrict(storagePath).catch(() => {});
    return NextResponse.json(
      { error: 'File upload failed while saving metadata. No space was consumed.' },
      { status: 500 }
    );
  }

  const updatedStorage = await getUserStorageSummary(user.id, user.plan);

  return NextResponse.json(
    {
      file: mapFileToLibraryItem(saved),
      storage: updatedStorage,
    },
    { status: 201 }
  );
}
