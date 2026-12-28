import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { prisma } from './prisma';
import { generateOpaqueToken, sha256Hex } from './security';
import { GUEST_FREE_CONVERSATION_LIMIT } from './guest-file-rules';
import { getAppUrl } from './utils';

export const GUEST_COOKIE_NAME = 'eather_guest';
const GUEST_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface GuestSessionInfo {
  id: string;
  conversationCount: number;
  conversationLimit: number;
  conversationsRemaining: number;
  messageCount: number;
  uploadCount: number;
  // Aliases kept for backwards compatibility
  remaining: number;
  limit: number;
  newRawToken?: string;
}

export async function getGuestSession(): Promise<GuestSessionInfo | null> {
  const rawToken = cookies().get(GUEST_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const tokenHash = sha256Hex(rawToken);
  const existing = await prisma.guestSession.findUnique({ where: { tokenHash } });
  if (!existing || existing.expiresAt < new Date()) return null;

  const remaining = Math.max(0, GUEST_FREE_CONVERSATION_LIMIT - existing.conversationCount);
  return {
    id: existing.id,
    conversationCount: existing.conversationCount,
    conversationLimit: GUEST_FREE_CONVERSATION_LIMIT,
    conversationsRemaining: remaining,
    messageCount: existing.messageCount,
    uploadCount: existing.uploadCount,
    remaining,
    limit: GUEST_FREE_CONVERSATION_LIMIT,
  };
}

export async function getOrCreateGuestSession(ipAddress?: string | null): Promise<GuestSessionInfo> {
  const existing = await getGuestSession();
  if (existing) return existing;

  const newRawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(newRawToken);
  const expiresAt = new Date(Date.now() + GUEST_SESSION_MS);

  const created = await prisma.guestSession.create({
    data: {
      tokenHash,
      ipAddress: ipAddress?.slice(0, 80) || null,
      conversationCount: 0,
      messageCount: 0,
      uploadCount: 0,
      expiresAt,
    },
  });

  return {
    id: created.id,
    conversationCount: created.conversationCount,
    conversationLimit: GUEST_FREE_CONVERSATION_LIMIT,
    conversationsRemaining: GUEST_FREE_CONVERSATION_LIMIT,
    messageCount: created.messageCount,
    uploadCount: created.uploadCount,
    remaining: GUEST_FREE_CONVERSATION_LIMIT,
    limit: GUEST_FREE_CONVERSATION_LIMIT,
    newRawToken,
  };
}

function shouldUseSecureGuestCookie(): boolean {
  return process.env.NODE_ENV === 'production' && getAppUrl().startsWith('https://');
}

export function attachGuestCookie(res: NextResponse, rawToken: string) {
  res.cookies.set(GUEST_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureGuestCookie(),
    path: '/',
    maxAge: Math.floor(GUEST_SESSION_MS / 1000),
  });
}

export function buildGuestCookieHeader(rawToken: string): string {
  const parts = [
    `${GUEST_COOKIE_NAME}=${rawToken}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(GUEST_SESSION_MS / 1000)}`,
  ];
  if (shouldUseSecureGuestCookie()) parts.push('Secure');
  return parts.join('; ');
}
