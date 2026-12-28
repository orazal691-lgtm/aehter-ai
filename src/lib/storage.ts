import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { sanitizeFilename } from './security';
import {
  getStorageBucketName,
  getSupabaseAdminStorageClient,
  isSupabaseStorageConfigured,
} from './supabase/admin-storage';

const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
const SUPABASE_PREFIX = 'sb:';

export class StorageNotConfiguredError extends Error {
  code = 'STORAGE_NOT_CONFIGURED';
  constructor(message?: string) {
    super(
      message ||
        'Persistent file storage is not configured on this deployment. Add SUPABASE_SERVICE_ROLE_KEY and create a private Supabase Storage bucket (default: "eather-uploads").'
    );
    this.name = 'StorageNotConfiguredError';
  }
}

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'text/plain',
  'text/markdown',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/javascript',
  'application/javascript',
  'text/typescript',
  'text/html',
  'text/css',
  'text/x-python',
]);

function guessContentType(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.pdf':
      return 'application/pdf';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.txt':
      return 'text/plain; charset=utf-8';
    case '.md':
      return 'text/markdown; charset=utf-8';
    case '.json':
      return 'application/json';
    case '.csv':
      return 'text/csv; charset=utf-8';
    case '.docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case '.xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case '.xls':
      return 'application/vnd.ms-excel';
    default:
      return 'application/octet-stream';
  }
}

function isVercelRuntime(): boolean {
  return process.env.VERCEL === '1';
}

export function getStorageBackend(): 'supabase' | 'local' | 'unconfigured' {
  if (isSupabaseStorageConfigured()) return 'supabase';
  if (isVercelRuntime()) return 'unconfigured';
  return 'local';
}

export async function saveUserBuffer(
  userId: string,
  subdir: 'uploads' | 'images' | 'avatars',
  originalName: string,
  buffer: Buffer,
  contentType?: string
): Promise<string> {
  const safeUser = sanitizeFilename(userId);
  const ext = path.extname(sanitizeFilename(originalName)) || '';
  const storedName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const objectPath = `${safeUser}/${subdir}/${storedName}`;

  const supabase = getSupabaseAdminStorageClient();
  if (supabase) {
    const bucket = getStorageBucketName();
    const { error } = await supabase.storage.from(bucket).upload(objectPath, buffer, {
      contentType: contentType || guessContentType(ext),
      upsert: false,
    });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    return `${SUPABASE_PREFIX}${objectPath}`;
  }

  // Never silently write persistent user uploads to Vercel's ephemeral filesystem.
  if (isVercelRuntime()) {
    throw new StorageNotConfiguredError();
  }

  // Local non-Vercel development fallback
  const dir = path.join(STORAGE_ROOT, safeUser, subdir);
  await fs.mkdir(dir, { recursive: true });
  const fullPath = path.resolve(dir, storedName);
  if (!fullPath.startsWith(STORAGE_ROOT)) {
    throw new Error('Invalid storage path');
  }
  await fs.writeFile(fullPath, buffer);
  return path.relative(STORAGE_ROOT, fullPath).replace(/\\/g, '/');
}

export async function readStoredFile(relativePath: string): Promise<Buffer> {
  if (relativePath.startsWith(SUPABASE_PREFIX)) {
    const supabase = getSupabaseAdminStorageClient();
    if (!supabase) {
      throw new StorageNotConfiguredError(
        'Cannot read file from Supabase Storage because SUPABASE_SERVICE_ROLE_KEY is not configured.'
      );
    }
    const bucket = getStorageBucketName();
    const objectPath = relativePath.slice(SUPABASE_PREFIX.length);
    const { data, error } = await supabase.storage.from(bucket).download(objectPath);
    if (error || !data) {
      throw new Error(`Supabase Storage download failed: ${error?.message || 'File not found'}`);
    }
    const arr = await data.arrayBuffer();
    return Buffer.from(arr);
  }

  const resolved = path.resolve(STORAGE_ROOT, relativePath);
  if (!resolved.startsWith(STORAGE_ROOT)) {
    throw new Error('Invalid storage path');
  }
  return fs.readFile(resolved);
}

export async function deleteStoredFile(relativePath: string): Promise<void> {
  if (relativePath.startsWith(SUPABASE_PREFIX)) {
    try {
      const supabase = getSupabaseAdminStorageClient();
      if (!supabase) return;
      const bucket = getStorageBucketName();
      const objectPath = relativePath.slice(SUPABASE_PREFIX.length);
      await supabase.storage.from(bucket).remove([objectPath]);
    } catch {
      // ignore missing object
    }
    return;
  }

  try {
    const resolved = path.resolve(STORAGE_ROOT, relativePath);
    if (!resolved.startsWith(STORAGE_ROOT)) return;
    await fs.unlink(resolved);
  } catch {
    // ignore missing file
  }
}

export async function deleteUserStorage(userId: string): Promise<void> {
  const safeUser = sanitizeFilename(userId);
  const supabase = getSupabaseAdminStorageClient();
  if (supabase) {
    const bucket = getStorageBucketName();
    for (const subdir of ['uploads', 'images', 'avatars'] as const) {
      try {
        const prefix = `${safeUser}/${subdir}`;
        let offset = 0;
        while (true) {
          const { data, error } = await supabase.storage
            .from(bucket)
            .list(prefix, { limit: 100, offset });
          if (error || !data || data.length === 0) break;
          const paths = data
            .filter((item) => item.name)
            .map((item) => `${prefix}/${item.name}`);
          if (paths.length > 0) {
            await supabase.storage.from(bucket).remove(paths);
          }
          if (data.length < 100) break;
          offset += 100;
        }
      } catch {
        // ignore missing prefix
      }
    }
  }

  try {
    const dir = path.resolve(STORAGE_ROOT, safeUser);
    if (!dir.startsWith(STORAGE_ROOT)) return;
    await fs.rm(dir, { recursive: true, force: true });
  } catch {
    // ignore missing folder or read-only filesystem on serverless
  }
}

export async function extractTextFromFile(
  buffer: Buffer,
  mimeType: string,
  filename: string
): Promise<{ text: string | null; pageCount: number | null }> {
  const lower = filename.toLowerCase();

  try {
    if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
      const pdfParse = (await import('pdf-parse')).default;
      const parsed = await pdfParse(buffer);
      return {
        text: (parsed.text || '').trim().slice(0, 120_000),
        pageCount: parsed.numpages || null,
      };
    }

    if (
      mimeType ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      lower.endsWith('.docx')
    ) {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer });
      return { text: (result.value || '').trim().slice(0, 120_000), pageCount: null };
    }

    if (
      mimeType ===
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      mimeType === 'application/vnd.ms-excel' ||
      mimeType === 'text/csv' ||
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      lower.endsWith('.csv')
    ) {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(buffer, { type: 'buffer' });
      const parts: string[] = [];
      for (const sheetName of wb.SheetNames.slice(0, 8)) {
        const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sheetName]);
        parts.push(`--- Sheet: ${sheetName} ---\n${csv}`);
      }
      return { text: parts.join('\n\n').slice(0, 120_000), pageCount: wb.SheetNames.length };
    }

    if (
      mimeType.startsWith('text/') ||
      mimeType === 'application/json' ||
      mimeType === 'application/javascript' ||
      /\.(txt|md|json|js|ts|tsx|jsx|py|html|css|sql|yaml|yml|xml|log)$/i.test(lower)
    ) {
      return { text: buffer.toString('utf8').slice(0, 120_000), pageCount: null };
    }
  } catch (err) {
    console.error('Text extraction failed:', err);
  }

  return { text: null, pageCount: null };
}
