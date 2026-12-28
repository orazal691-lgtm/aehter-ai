import { NextResponse } from 'next/server';
import { clearSessionCookie, revokeCurrentSession } from '@/lib/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST() {
  await revokeCurrentSession();
  try {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  } catch {
    // Ignore Supabase sign-out errors if no Supabase session exists
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
