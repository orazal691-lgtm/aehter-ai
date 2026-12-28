// SERVER-ONLY: Never import this module into any Client Component or browser bundle.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export const DEFAULT_STORAGE_BUCKET = 'eather-uploads';

export function getStorageBucketName(): string {
  return process.env.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_STORAGE_BUCKET;
}

export function isSupabaseStorageConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  return Boolean(url && serviceKey && /^https?:\/\//.test(url));
}

export function getSupabaseAdminStorageClient(): SupabaseClient | null {
  if (typeof window !== 'undefined') {
    throw new Error('Supabase admin storage client must only be used on the server.');
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !serviceKey || !/^https?:\/\//.test(url)) {
    return null;
  }

  const cacheSignature = `${url}::${serviceKey.slice(0, 12)}::${serviceKey.length}`;
  if (cachedClient && cachedKey === cacheSignature) {
    return cachedClient;
  }

  cachedClient = createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  cachedKey = cacheSignature;
  return cachedClient;
}
