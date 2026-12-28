import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET(
  _req: Request,
  { params }: { params: { token: string } }
) {
  const invitation = await prisma.invitation.findUnique({
    where: { token: params.token },
    include: {
      team: { select: { name: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });
  if (!invitation) return NextResponse.json({ error: 'Invitation not found.' }, { status: 404 });
  return NextResponse.json({
    invitation: {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      teamName: invitation.team.name,
      inviterName: invitation.invitedBy.name,
    },
  });
}

export async function POST(
  req: Request,
  { params }: { params: { token: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Please sign in first to respond to this invitation.' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { decision?: 'accept' | 'decline' };
  const invitation = await prisma.invitation.findUnique({ where: { token: params.token } });
  if (!invitation || invitation.status !== 'PENDING' || invitation.expiresAt < new Date()) {
    return NextResponse.json({ error: 'Invitation is no longer valid.' }, { status: 400 });
  }

  if (body.decision === 'decline') {
    await prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: 'DECLINED', respondedAt: new Date() },
    });
    return NextResponse.json({ ok: true, status: 'DECLINED' });
  }

  await prisma.$transaction([
    prisma.teamMember.upsert({
      where: { teamId_userId: { teamId: invitation.teamId, userId: user.id } },
      update: {},
      create: { teamId: invitation.teamId, userId: user.id, role: invitation.role },
    }),
    prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: 'ACCEPTED', respondedAt: new Date() },
    }),
    prisma.notification.create({
      data: {
        userId: user.id,
        type: 'workspace',
        title: 'Joined team workspace',
        body: `You are now a ${invitation.role.toLowerCase()} in your new workspace.`,
        link: '/workspaces',
      },
    }),
  ]);

  return NextResponse.json({ ok: true, status: 'ACCEPTED' });
}

