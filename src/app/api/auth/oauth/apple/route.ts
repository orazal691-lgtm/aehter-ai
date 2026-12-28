import { NextResponse } from 'next/server';
import { buildAppleAuthUrl, createOAuthState, getRequestOrigin } from '@/lib/oauth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const origin = getRequestOrigin(req);

  if (
    !process.env.APPLE_CLIENT_ID?.trim() ||
    !process.env.APPLE_TEAM_ID?.trim() ||
    !process.env.APPLE_KEY_ID?.trim() ||
    !process.env.APPLE_PRIVATE_KEY?.trim()
  ) {
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(
        'Apple Sign In is not configured yet. Add APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, and APPLE_PRIVATE_KEY to your server .env file.'
      )}`
    );
  }

  const state = await createOAuthState('apple', origin);
  const url = buildAppleAuthUrl(state, origin);
  const res = NextResponse.redirect(url);
  res.cookies.set('oauth_state_apple', state, {
    httpOnly: true,
    sameSite: origin.startsWith('https://') ? 'none' : 'lax',
    secure: origin.startsWith('https://'),
    maxAge: 600,
    path: '/',
  });
  return res;
}
