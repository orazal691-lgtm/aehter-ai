export type FileCategory =
  | 'pdf'
  | 'images'
  | 'documents'
  | 'videos'
  | 'archives'
  | 'others';

export type FileCategoryFilter = 'all' | FileCategory;

export type FilePreviewKind = 'image' | 'pdf' | 'video' | 'text' | 'none';

export type FileSortOption = 'newest' | 'oldest' | 'name' | 'size_desc' | 'size_asc';

export interface LibraryFileItem {
  id: string;
  originalName: string;
  extension: string;
  mimeType: string;
  category: FileCategory;
  previewKind: FilePreviewKind;
  sizeBytes: number;
  pageCount: number | null;
  createdAt: string;
  conversationId: string | null;
  conversationTitle: string | null;
  hasExtractedText: boolean;
  textPreview: string | null;
  storageBackend: 'supabase' | 'local';
}

export interface StorageSummary {
  usedBytes: number;
  limitBytes: number;
  availableBytes: number;
  fileCount: number;
  usagePercent: number;
  backend: 'supabase' | 'local' | 'unconfigured';
  bucket: string;
  planName: string;
}

export const LIBRARY_CATEGORY_LABELS: Record<FileCategoryFilter, string> = {
  all: 'All',
  pdf: 'PDF',
  images: 'Images',
  documents: 'Documents',
  videos: 'Videos',
  archives: 'Archives',
  others: 'Others',
};

const IMAGE_EXTS = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'ico', 'tiff', 'tif', 'heic', 'heif', 'avif',
]);

const DOCUMENT_EXTS = new Set([
  'doc', 'docx', 'txt', 'md', 'rtf', 'odt',
  'xls', 'xlsx', 'csv', 'ods',
  'ppt', 'pptx', 'odp',
  'json', 'js', 'ts', 'tsx', 'jsx', 'py', 'html', 'css', 'sql', 'xml', 'yaml', 'yml', 'log',
]);

const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v', 'wmv', 'flv']);

const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz']);

const TEXT_PREVIEW_EXTS = new Set([
  'txt', 'md', 'csv', 'json', 'js', 'ts', 'tsx', 'jsx', 'py', 'html', 'css', 'sql', 'xml', 'yaml', 'yml', 'log',
]);

export function getFileExtension(filename: string): string {
  const clean = (filename || '').trim();
  const idx = clean.lastIndexOf('.');
  if (idx <= 0 || idx === clean.length - 1) return '';
  return clean.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function classifyFileCategory(filename: string, mimeType: string): FileCategory {
  const ext = getFileExtension(filename);
  const mime = (mimeType || '').toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('image/') || IMAGE_EXTS.has(ext)) return 'images';
  if (mime.startsWith('video/') || VIDEO_EXTS.has(ext)) return 'videos';
  if (
    ARCHIVE_EXTS.has(ext) ||
    mime.includes('zip') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    mime.includes('tar') ||
    mime.includes('gzip')
  ) {
    return 'archives';
  }
  if (
    mime.startsWith('text/') ||
    mime.includes('wordprocessingml') ||
    mime.includes('msword') ||
    mime.includes('spreadsheetml') ||
    mime.includes('ms-excel') ||
    mime.includes('presentationml') ||
    mime.includes('powerpoint') ||
    mime === 'application/json' ||
    mime === 'application/javascript' ||
    DOCUMENT_EXTS.has(ext)
  ) {
    return 'documents';
  }
  return 'others';
}

export function getPreviewKind(filename: string, mimeType: string): FilePreviewKind {
  const ext = getFileExtension(filename);
  const mime = (mimeType || '').toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (
    ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'].includes(ext) ||
    (mime.startsWith('image/') && !mime.includes('svg') && !mime.includes('heic'))
  ) {
    return 'image';
  }
  if (['mp4', 'webm', 'mov', 'm4v'].includes(ext) || ['video/mp4', 'video/webm', 'video/quicktime'].includes(mime)) {
    return 'video';
  }
  if (TEXT_PREVIEW_EXTS.has(ext) || mime.startsWith('text/') || mime === 'application/json') {
    return 'text';
  }
  return 'none';
}

export function formatStorageSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb < 10 ? mb.toFixed(1) : mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export const LIBRARY_UPLOAD_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.md,.rtf,.json,.js,.ts,.tsx,.jsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.jpg,.jpeg,.png,.webp,.gif,.bmp,.mp4,.webm,.mov,.zip,.rar,.7z,.tar,.gz';
