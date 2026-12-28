import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import {
  describeGoogleOAuthError,
  getRequestOrigin,
  verifyOAuthState,
} from '@/lib/oauth';
import { attachSessionCookie, createSession } from '@/lib/auth';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const fallbackOrigin = getRequestOrigin(req);
  const { searchParams } = new URL(req.url);
  const oauthError = searchParams.get('error');
  const oauthErrorDesc = searchParams.get('error_description');

  if (oauthError) {
    const res = NextResponse.redirect(
      `${fallbackOrigin}/auth?error=${encodeURIComponent(
        describeGoogleOAuthError(oauthError, oauthErrorDesc)
      )}`
    );
    res.cookies.delete('oauth_state_google');
    return res;
  }

  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const cookieState = cookies().get('oauth_state_google')?.value;

  if (!code || !state || !cookieState || state !== cookieState) {
    return NextResponse.redirect(
      `${fallbackOrigin}/auth?error=${encodeURIComponent(
        'Google sign-in state verification failed or expired. Please try signing in again.'
      )}`
    );
  }

  const stateCheck = await verifyOAuthState(state, 'google');
  if (!stateCheck.valid) {
    return NextResponse.redirect(
      `${fallbackOrigin}/auth?error=${encodeURIComponent(
        'Google sign-in session expired. Please try again.'
      )}`
    );
  }

  const origin = stateCheck.origin || fallbackOrigin;

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: `${origin}/api/auth/oauth/google/callback`,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      const errJson = (await tokenRes.json().catch(() => ({}))) as {
        error?: string;
        error_description?: string;
      };
      throw new Error(
        describeGoogleOAuthError(
          errJson.error || 'token_exchange_failed',
          errJson.error_description || 'Failed to exchange Google OAuth authorization code.'
        )
      );
    }

    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) {
      throw new Error('Google did not return an access token.');
    }

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!userRes.ok) {
      throw new Error('Failed to read Google account profile.');
    }

    const profile = (await userRes.json()) as {
      sub: string;
      email?: string;
      name?: string;
      picture?: string;
      email_verified?: boolean;
    };

    if (!profile.email || !profile.sub) {
      throw new Error('Google did not share a verified email address.');
    }

    if (profile.email_verified === false) {
      throw new Error('Please verify your Google account email address before signing in.');
    }

    const email = profile.email.toLowerCase();

    // 1. Check existing linked Google account by Google `sub` first
    const existingOAuth = await prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: { provider: 'google', providerAccountId: profile.sub },
      },
      include: { user: { include: { profile: true } } },
    });

    let user = existingOAuth?.user || null;

    // 2. Otherwise match by email (links Google sign-in cleanly without duplicate users)
    if (!user) {
      const byEmail = await prisma.user.findUnique({
        where: { email },
        include: { profile: true },
      });

      if (byEmail) {
        user = byEmail;
        await prisma.oAuthAccount.create({
          data: {
            userId: user.id,
            provider: 'google',
            providerAccountId: profile.sub,
            email,
          },
        });
        if (!user.emailVerifiedAt) {
          await prisma.user.update({
            where: { id: user.id },
            data: { emailVerifiedAt: new Date() },
          });
        }
        if (!user.profile?.avatarUrl && profile.picture) {
          await prisma.userProfile.upsert({
            where: { userId: user.id },
            update: { avatarUrl: profile.picture },
            create: { userId: user.id, avatarUrl: profile.picture },
          });
        }
      } else {
        user = await prisma.user.create({
          data: {
            email,
            name: profile.name || email.split('@')[0],
            emailVerifiedAt: new Date(),
            profile: { create: { avatarUrl: profile.picture || null } },
            subscription: {
              create: { plan: 'FREE', billingCycle: 'MONTHLY', status: 'ACTIVE' },
            },
            oauthAccounts: {
              create: {
                provider: 'google',
                providerAccountId: profile.sub,
                email,
              },
            },
            notifications: {
              create: {
                type: 'system',
                title: 'Welcome to EATHER AI',
                body: 'Signed in with Google successfully. Your workspace is ready.',
                link: '/chat',
              },
            },
          },
          include: { profile: true },
        });
      }
    } else if (existingOAuth && existingOAuth.email !== email) {
      await prisma.oAuthAccount.update({
        where: { id: existingOAuth.id },
        data: { email },
      });
    }

    const { rawToken, maxAgeSec } = await createSession({
      userId: user.id,
      rememberMe: true,
      userAgent: req.headers.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    const res = NextResponse.redirect(`${origin}/chat`);
    res.cookies.delete('oauth_state_google');
    attachSessionCookie(res, rawToken, maxAgeSec);
    return res;
  } catch (err) {
    const res = NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(
        err instanceof Error ? err.message : 'Google sign-in failed.'
      )}`
    );
    res.cookies.delete('oauth_state_google');
    return res;
  }
}
