import { NextResponse } from 'next/server';
import { buildGoogleAuthUrl, createOAuthState, getRequestOrigin } from '@/lib/oauth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const origin = getRequestOrigin(req);

  if (!process.env.GOOGLE_CLIENT_ID?.trim() || !process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(
        'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your server .env file, configure Authorized redirect URI to ' +
          `${origin}/api/auth/oauth/google/callback, and publish your Google OAuth consent screen as External.`
      )}`
    );
  }

  try {
    const state = await createOAuthState('google', origin);
    const url = buildGoogleAuthUrl(state, origin);
    const isHttps = origin.startsWith('https://');
    const res = NextResponse.redirect(url);
    res.cookies.set('oauth_state_google', state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      maxAge: 600,
      path: '/',
    });
    return res;
  } catch (err) {
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(
        err instanceof Error ? err.message : 'Unable to start Google sign-in.'
      )}`
    );
  }
}
