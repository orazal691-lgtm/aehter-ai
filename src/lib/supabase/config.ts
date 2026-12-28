export interface SupabaseConfigStatus {
  configured: boolean;
  urlSet: boolean;
  anonKeySet: boolean;
}

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    '';

  return {
    url,
    anonKey,
    configured: Boolean(url && anonKey && /^https?:\/\//.test(url)),
  };
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const cfg = getSupabaseConfig();
  return {
    configured: cfg.configured,
    urlSet: Boolean(cfg.url),
    anonKeySet: Boolean(cfg.anonKey),
  };
}

export function isSupabaseAuthConfigured(): boolean {
  return getSupabaseConfig().configured;
}
