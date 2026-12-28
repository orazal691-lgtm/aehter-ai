import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { attachSessionCookie, createSession } from '@/lib/auth';
import { describeGoogleOAuthError, getRequestOrigin } from '@/lib/oauth';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/auth')) {
    return '/chat';
  }
  return raw;
}

export async function GET(req: Request) {
  const origin = getRequestOrigin(req);
  const { searchParams } = new URL(req.url);

  const oauthError = searchParams.get('error');
  const oauthErrorDesc = searchParams.get('error_description');
  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(
        describeGoogleOAuthError(oauthError, oauthErrorDesc)
      )}`
    );
  }

  const code = searchParams.get('code');
  const nextPath = sanitizeNextPath(searchParams.get('next'));

  const { url, anonKey, configured } = getSupabaseConfig();
  if (!configured) {
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(
        'Supabase Auth is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to your .env file and restart the server.'
      )}`
    );
  }

  if (!code) {
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(
        'Google sign-in did not return an authorization code. Please try again.'
      )}`
    );
  }

  const cookieStore = cookies();
  const pendingCookies: Array<{ name: string; value: string; options?: Record<string, unknown> }> = [];

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          pendingCookies.push({ name, value, options: options as Record<string, unknown> });
        });
      },
    },
  });

  const redirectWithCookies = (target: string) => {
    const res = NextResponse.redirect(target);
    for (const c of pendingCookies) {
      res.cookies.set(c.name, c.value, c.options);
    }
    return res;
  };

  try {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) {
      return redirectWithCookies(
        `${origin}/auth?error=${encodeURIComponent(
          `Could not complete Google sign-in: ${exchangeError.message}`
        )}`
      );
    }

    // Always verify identity with getUser() on the server (never trust unverified session cookies)
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const sbUser = userData?.user;
    if (userError || !sbUser) {
      return redirectWithCookies(
        `${origin}/auth?error=${encodeURIComponent(
          'Your Google login session could not be verified. Please sign in again.'
        )}`
      );
    }

    const email = sbUser.email?.trim().toLowerCase();
    if (!email) {
      return redirectWithCookies(
        `${origin}/auth?error=${encodeURIComponent(
          'Your Google account did not share an email address.'
        )}`
      );
    }

    const metadata = (sbUser.user_metadata || {}) as {
      full_name?: string;
      name?: string;
      avatar_url?: string;
      picture?: string;
      sub?: string;
    };
    const googleSub = metadata.sub || sbUser.id;
    const displayName = metadata.full_name || metadata.name || email.split('@')[0];
    const avatarUrl = metadata.avatar_url || metadata.picture || null;

    // Bridge Supabase Google identity cleanly into EATHER AI Prisma DB without duplicates
    const existingOAuth = await prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: { provider: 'google', providerAccountId: googleSub },
      },
      include: { user: { include: { profile: true } } },
    });

    let appUser = existingOAuth?.user || null;

    if (!appUser) {
      const byEmail = await prisma.user.findUnique({
        where: { email },
        include: { profile: true },
      });

      if (byEmail) {
        appUser = byEmail;
        await prisma.oAuthAccount.create({
          data: {
            userId: appUser.id,
            provider: 'google',
            providerAccountId: googleSub,
            email,
          },
        });
        if (!appUser.emailVerifiedAt) {
          await prisma.user.update({
            where: { id: appUser.id },
            data: { emailVerifiedAt: new Date() },
          });
        }
        if (!appUser.profile?.avatarUrl && avatarUrl) {
          await prisma.userProfile.upsert({
            where: { userId: appUser.id },
            update: { avatarUrl },
            create: { userId: appUser.id, avatarUrl },
          });
        }
      } else {
        appUser = await prisma.user.create({
          data: {
            email,
            name: displayName,
            emailVerifiedAt: new Date(),
            profile: { create: { avatarUrl } },
            subscription: {
              create: { plan: 'FREE', billingCycle: 'MONTHLY', status: 'ACTIVE' },
            },
            oauthAccounts: {
              create: {
                provider: 'google',
                providerAccountId: googleSub,
                email,
              },
            },
            notifications: {
              create: {
                type: 'system',
                title: 'Welcome to EATHER AI',
                body: 'Signed in with Google via Supabase Auth. Your workspace is ready.',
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
      userId: appUser.id,
      rememberMe: true,
      userAgent: req.headers.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    const res = redirectWithCookies(`${origin}${nextPath}`);
    attachSessionCookie(res, rawToken, maxAgeSec, origin.startsWith('https://'));
    return res;
  } catch (err) {
    return redirectWithCookies(
      `${origin}/auth?error=${encodeURIComponent(
        err instanceof Error ? err.message : 'Unexpected error completing Google sign-in.'
      )}`
    );
  }
}
