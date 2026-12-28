export const GUEST_FREE_CONVERSATION_LIMIT = 15;
export const GUEST_MAX_MESSAGES_PER_CONVERSATION = 40;
export const GUEST_MAX_FILE_SIZE_MB = 5;
export const GUEST_MAX_UPLOADS = 10;
export const GUEST_LIMIT_MESSAGE = 'Your free limit is reached';
export const GUEST_LIMIT_INVITE =
  'You have used all 15 free guest conversations. Sign in or create a free account to continue chatting, sync your conversations, and upload images or PPT files.';

export const GUEST_ALLOWED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.xlsx',
  '.xls',
  '.csv',
  '.txt',
  '.md',
  '.json',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.py',
  '.html',
  '.css',
  '.sql',
  '.xml',
  '.yaml',
  '.yml',
  '.rtf',
] as const;

export const GUEST_ACCEPT_ATTR = GUEST_ALLOWED_EXTENSIONS.join(',');

const BLOCKED_GUEST_EXTENSIONS = [
  // Images
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp', '.ico', '.tiff', '.tif', '.heic', '.heif', '.avif',
  // Presentations / PPT
  '.ppt', '.pptx', '.pptm', '.pps', '.ppsx', '.pot', '.potx', '.odp', '.key',
  // Video & audio
  '.mp4', '.mov', '.webm', '.avi', '.mkv', '.wmv', '.flv', '.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac',
];

export function validateGuestFileUpload(
  filename: string,
  mimeType: string
): { allowed: boolean; reason?: string } {
  const lowerName = (filename || '').toLowerCase().trim();
  const lowerMime = (mimeType || '').toLowerCase().trim();

  if (
    lowerMime.startsWith('image/') ||
    BLOCKED_GUEST_EXTENSIONS.slice(0, 13).some((ext) => lowerName.endsWith(ext))
  ) {
    return {
      allowed: false,
      reason:
        'Images are not permitted without logging in. Please sign in to upload images, or attach a document/text file instead.',
    };
  }

  if (
    lowerMime.includes('powerpoint') ||
    lowerMime.includes('presentation') ||
    lowerMime.includes('opendocument.presentation') ||
    BLOCKED_GUEST_EXTENSIONS.slice(13, 22).some((ext) => lowerName.endsWith(ext))
  ) {
    return {
      allowed: false,
      reason:
        'PPT / presentation files are not permitted without logging in. Please sign in to upload presentations, or attach a document/text file instead.',
    };
  }

  if (lowerMime.startsWith('video/') || lowerMime.startsWith('audio/')) {
    return {
      allowed: false,
      reason:
        'Media files (audio/video) are not permitted without logging in. Only regular document and text files are allowed.',
    };
  }

  const extAllowed = GUEST_ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!extAllowed) {
    return {
      allowed: false,
      reason:
        'Without logging in, only document and text files are allowed (PDF, DOCX, XLSX, CSV, TXT, MD, code). Sign in for images, PPT files, and other media.',
    };
  }

  return { allowed: true };
}

