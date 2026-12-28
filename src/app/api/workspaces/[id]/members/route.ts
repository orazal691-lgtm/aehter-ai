import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, userHasWorkspaceAccess } from '@/lib/auth';
import { generateOpaqueToken } from '@/lib/security';
import { buildInviteEmailTemplate, isEmailConfigured, sendEmail } from '@/lib/email';
import { getAppUrl } from '@/lib/utils';
import { PLANS } from '@/lib/plans';

const InviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(['EDITOR', 'MEMBER']).default('MEMBER'),
});

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await userHasWorkspaceAccess(user.id, params.id);
  if (!access.allowed || access.role !== 'OWNER' || !access.teamId) {
    return NextResponse.json({ error: 'Only the workspace owner can invite members.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = InviteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });

  const team = await prisma.team.findUnique({
    where: { id: access.teamId },
    include: { _count: { select: { members: true } } },
  });
  if (!team) return NextResponse.json({ error: 'Team not found.' }, { status: 404 });

  if (team._count.members >= PLANS.BUSINESS.limits.maxTeamMembers) {
    return NextResponse.json({ error: 'Team member limit reached.' }, { status: 400 });
  }

  const token = generateOpaqueToken(24);
  const invitation = await prisma.invitation.create({
    data: {
      teamId: team.id,
      email: parsed.data.email,
      role: parsed.data.role,
      token,
      invitedById: user.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  const inviteUrl = `${getAppUrl()}/workspaces/invite/${token}`;
  let emailSent = false;
  if (isEmailConfigured()) {
    try {
      const tmpl = buildInviteEmailTemplate({
        teamName: team.name,
        inviterName: user.name,
        inviteUrl,
        role: parsed.data.role,
      });
      await sendEmail({ to: parsed.data.email, ...tmpl });
      emailSent = true;
    } catch {
      emailSent = false;
    }
  }

  return NextResponse.json({ invitation, inviteUrl, emailSent }, { status: 201 });
}

const RoleSchema = z.object({
  memberId: z.string().min(1),
  role: z.enum(['EDITOR', 'MEMBER']),
});

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await userHasWorkspaceAccess(user.id, params.id);
  if (!access.allowed || access.role !== 'OWNER' || !access.teamId) {
    return NextResponse.json({ error: 'Only workspace owners can assign roles.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = RoleSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid role update.' }, { status: 400 });

  const member = await prisma.teamMember.findFirst({
    where: { id: parsed.data.memberId, teamId: access.teamId },
  });
  if (!member || member.role === 'OWNER') {
    return NextResponse.json({ error: 'Cannot change this member role.' }, { status: 400 });
  }

  const updated = await prisma.teamMember.update({
    where: { id: member.id },
    data: { role: parsed.data.role },
  });
  return NextResponse.json({ member: updated });
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await userHasWorkspaceAccess(user.id, params.id);
  if (!access.allowed || access.role !== 'OWNER' || !access.teamId) {
    return NextResponse.json({ error: 'Only workspace owners can remove members.' }, { status: 403 });
  }

  const memberId = new URL(req.url).searchParams.get('memberId');
  if (!memberId) return NextResponse.json({ error: 'Missing memberId.' }, { status: 400 });

  const member = await prisma.teamMember.findFirst({
    where: { id: memberId, teamId: access.teamId },
  });
  if (!member || member.role === 'OWNER') {
    return NextResponse.json({ error: 'Cannot remove workspace owner.' }, { status: 400 });
  }

  await prisma.teamMember.delete({ where: { id: member.id } });
  return NextResponse.json({ ok: true });
}

