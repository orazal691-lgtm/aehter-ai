import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

let browserClient: SupabaseClient | null = null;

/**
 * Creates a browser Supabase client using ONLY the public anon/publishable key.
 * Never exposes any Google Client Secret or Supabase service-role key.
 * Returns null gracefully when Supabase env vars are not configured.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const { url, anonKey, configured } = getSupabaseConfig();
  if (!configured) return null;

  if (!browserClient) {
    browserClient = createBrowserClient(url, anonKey);
  }
  return browserClient;
}
