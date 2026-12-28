import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { clearSessionCookie, getCurrentUser } from '@/lib/auth';
import { verifyPassword } from '@/lib/security';
import { deleteUserStorage } from '@/lib/storage';

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as {
    confirmation?: string;
    password?: string;
  };
  if (body.confirmation !== 'DELETE') {
    return NextResponse.json({ error: 'Type DELETE to confirm account deletion.' }, { status: 400 });
  }

  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  if (dbUser?.passwordHash) {
    if (!body.password || !(await verifyPassword(body.password, dbUser.passwordHash))) {
      return NextResponse.json({ error: 'Incorrect password.' }, { status: 400 });
    }
  }

  await deleteUserStorage(user.id);
  await prisma.user.delete({ where: { id: user.id } });

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}

