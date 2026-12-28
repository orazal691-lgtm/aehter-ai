import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { decodeJwt } from 'jose';
import { prisma } from '@/lib/prisma';
import { createAppleClientSecret, verifyOAuthState } from '@/lib/oauth';
import { attachSessionCookie, createSession } from '@/lib/auth';
import { getAppUrl } from '@/lib/utils';
import { getClientIp } from '@/lib/rate-limit';

export async function POST(req: Request) {
  const appUrl = getAppUrl();
  const form = await req.formData();
  const code = String(form.get('code') || '');
  const state = String(form.get('state') || '');
  const userJson = form.get('user') ? String(form.get('user')) : null;
  const cookieState = cookies().get('oauth_state_apple')?.value;

  if (!code || !state || !cookieState || state !== cookieState || !(await verifyOAuthState(state, 'apple'))) {
    return NextResponse.redirect(`${appUrl}/auth?error=${encodeURIComponent('Apple sign-in state verification failed.')}`);
  }

  try {
    const clientSecret = await createAppleClientSecret();
    const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.APPLE_CLIENT_ID!,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: `${appUrl}/api/auth/oauth/apple/callback`,
      }),
    });
    if (!tokenRes.ok) throw new Error('Failed to exchange Apple authorization code.');
    const tokens = await tokenRes.json();
    const claims = decodeJwt(tokens.id_token) as { sub?: string; email?: string; email_verified?: boolean | string };

    if (!claims.sub) throw new Error('Invalid Apple identity token.');

    const existingLink = await prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider: 'apple', providerAccountId: claims.sub } },
      include: { user: true },
    });

    let user = existingLink?.user || null;
    if (!user) {
      const email = claims.email?.toLowerCase();
      if (!email) throw new Error('Apple did not share an email address.');
      let parsedName = email.split('@')[0];
      if (userJson) {
        try {
          const u = JSON.parse(userJson);
          const fn = u?.name?.firstName || '';
          const ln = u?.name?.lastName || '';
          if (fn || ln) parsedName = `${fn} ${ln}`.trim();
        } catch {
          // ignore
        }
      }

      user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            email,
            name: parsedName,
            emailVerifiedAt: new Date(),
            profile: { create: {} },
            subscription: { create: { plan: 'FREE', billingCycle: 'MONTHLY', status: 'ACTIVE' } },
          },
        });
      }
      await prisma.oAuthAccount.create({
        data: {
          userId: user.id,
          provider: 'apple',
          providerAccountId: claims.sub,
          email,
        },
      });
    }

    const { rawToken, maxAgeSec } = await createSession({
      userId: user.id,
      rememberMe: true,
      userAgent: req.headers.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    const res = NextResponse.redirect(`${appUrl}/chat`);
    res.cookies.delete('oauth_state_apple');
    attachSessionCookie(res, rawToken, maxAgeSec);
    return res;
  } catch (err) {
    return NextResponse.redirect(
      `${appUrl}/auth?error=${encodeURIComponent(err instanceof Error ? err.message : 'Apple sign-in failed.')}`
    );
  }
}

