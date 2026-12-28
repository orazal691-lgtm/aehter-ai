import { cookies } from 'next/headers';
import { prisma } from './prisma';
import { generateOpaqueToken, sha256Hex } from './security';
import { normalizePlanId, type PlanId } from './plans';
import type { NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'eather_session';
const SHORT_SESSION_MS = 24 * 60 * 60 * 1000; // 1 day
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerifiedAt: Date | null;
  twoFactorEnabled: boolean;
  sessionId: string;
  plan: PlanId;
  subscriptionStatus: string;
  billingCycle: string;
  profile: {
    avatarUrl: string | null;
    bio: string | null;
    theme: string;
    language: string;
    customInstructions: string | null;
    animatedBackground: boolean;
    notifyEmail: boolean;
    notifyUsageAlerts: boolean;
    notifyWorkspaces: boolean;
    defaultModelId: string;
    temporaryDefault: boolean;
    voicePreference: string;
  } | null;
}

export async function createSession(opts: {
  userId: string;
  rememberMe?: boolean;
  userAgent?: string | null;
  ipAddress?: string | null;
}) {
  const rawToken = generateOpaqueToken(36);
  const tokenHash = sha256Hex(rawToken);
  const durationMs = opts.rememberMe ? REMEMBER_SESSION_MS : SHORT_SESSION_MS;
  const expiresAt = new Date(Date.now() + durationMs);

  const session = await prisma.session.create({
    data: {
      userId: opts.userId,
      tokenHash,
      rememberMe: Boolean(opts.rememberMe),
      userAgent: opts.userAgent?.slice(0, 300) || null,
      ipAddress: opts.ipAddress?.slice(0, 80) || null,
      expiresAt,
    },
  });

  return { rawToken, session, expiresAt, maxAgeSec: Math.floor(durationMs / 1000) };
}

import { getAppUrl } from './utils';

function shouldUseSecureCookie(): boolean {
  return process.env.NODE_ENV === 'production' && getAppUrl().startsWith('https://');
}

export function attachSessionCookie(
  res: NextResponse,
  rawToken: string,
  maxAgeSec: number,
  forceSecure?: boolean
) {
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: forceSecure !== undefined ? forceSecure : shouldUseSecureCookie(),
    path: '/',
    maxAge: maxAgeSec,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(),
    path: '/',
    maxAge: 0,
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = sha256Hex(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          profile: true,
          subscription: true,
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    return null;
  }

  // Update lastSeen lazily (max once every 5 minutes)
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    prisma.session
      .update({
        where: { id: session.id },
        data: { lastSeenAt: new Date() },
      })
      .catch(() => {});
  }

  // Handle expired paid subscriptions cleanly
  let plan = normalizePlanId(session.user.subscription?.plan);
  let status = session.user.subscription?.status || 'ACTIVE';
  if (
    plan !== 'FREE' &&
    session.user.subscription?.currentPeriodEnd &&
    session.user.subscription.currentPeriodEnd < new Date() &&
    status !== 'ACTIVE'
  ) {
    plan = 'FREE';
    status = 'EXPIRED';
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    emailVerifiedAt: session.user.emailVerifiedAt,
    twoFactorEnabled: session.user.twoFactorEnabled,
    sessionId: session.id,
    plan,
    subscriptionStatus: status,
    billingCycle: session.user.subscription?.billingCycle || 'MONTHLY',
    profile: session.user.profile
      ? {
          avatarUrl: session.user.profile.avatarUrl,
          bio: session.user.profile.bio,
          theme: session.user.profile.theme,
          language: session.user.profile.language,
          customInstructions: session.user.profile.customInstructions,
          animatedBackground: session.user.profile.animatedBackground,
          notifyEmail: session.user.profile.notifyEmail,
          notifyUsageAlerts: session.user.profile.notifyUsageAlerts,
          notifyWorkspaces: session.user.profile.notifyWorkspaces,
          defaultModelId: session.user.profile.defaultModelId,
          temporaryDefault: session.user.profile.temporaryDefault,
          voicePreference: session.user.profile.voicePreference,
        }
      : null,
  };
}

export async function revokeCurrentSession(): Promise<void> {
  const cookieStore = cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  await prisma.session.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function userHasWorkspaceAccess(
  userId: string,
  workspaceId: string
): Promise<{ allowed: boolean; role: string | null; teamId: string | null }> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: {
      teamId: true,
      team: {
        select: {
          ownerId: true,
          members: {
            where: { userId },
            select: { role: true },
          },
        },
      },
    },
  });
  if (!workspace) return { allowed: false, role: null, teamId: null };
  if (workspace.team.ownerId === userId) {
    return { allowed: true, role: 'OWNER', teamId: workspace.teamId };
  }
  const member = workspace.team.members[0];
  if (member) {
    return { allowed: true, role: member.role, teamId: workspace.teamId };
  }
  return { allowed: false, role: null, teamId: workspace.teamId };
}

