import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { hashPassword, verifyPassword } from '@/lib/security';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const sessions = await prisma.session.findMany({
    where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: 'desc' },
    select: {
      id: true,
      userAgent: true,
      ipAddress: true,
      rememberMe: true,
      lastSeenAt: true,
      createdAt: true,
      expiresAt: true,
    },
  });

  return NextResponse.json({
    twoFactorEnabled: user.twoFactorEnabled,
    currentSessionId: user.sessionId,
    sessions,
  });
}

const SecuritySchema = z.object({
  twoFactorEnabled: z.boolean().optional(),
  currentPassword: z.string().optional(),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Include a letter')
    .regex(/\d/, 'Include a number')
    .optional(),
});

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = SecuritySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid security update.' },
      { status: 400 }
    );
  }

  if (parsed.data.twoFactorEnabled !== undefined) {
    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: parsed.data.twoFactorEnabled },
    });
  }

  if (parsed.data.newPassword) {
    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    if (dbUser?.passwordHash) {
      if (!parsed.data.currentPassword) {
        return NextResponse.json({ error: 'Enter your current password.' }, { status: 400 });
      }
      const match = await verifyPassword(parsed.data.currentPassword, dbUser.passwordHash);
      if (!match) {
        return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
      }
    }
    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: 'security',
        title: 'Password updated',
        body: 'Your EATHER AI account password was changed.',
        link: '/settings',
      },
    });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const sessionId = new URL(req.url).searchParams.get('sessionId');
  if (sessionId === 'others') {
    await prisma.session.updateMany({
      where: { userId: user.id, id: { not: user.sessionId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }

  if (!sessionId) return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });
  await prisma.session.updateMany({
    where: { id: sessionId, userId: user.id },
    data: { revokedAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}

