import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, userHasWorkspaceAccess } from '@/lib/auth';
import { getMonthKey } from '@/lib/utils';

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await userHasWorkspaceAccess(user.id, params.id);
  if (!access.allowed) {
    return NextResponse.json({ error: 'Workspace access denied.' }, { status: 403 });
  }

  const monthKey = getMonthKey();
  const [workspace, conversations, assistants, usageRows] = await Promise.all([
    prisma.workspace.findUnique({
      where: { id: params.id },
      include: {
        team: {
          include: {
            members: {
              include: { user: { select: { id: true, name: true, email: true } } },
            },
            invitations: {
              where: { status: 'PENDING' },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
      },
    }),
    prisma.conversation.findMany({
      where: { workspaceId: params.id, archived: false },
      orderBy: { updatedAt: 'desc' },
      take: 30,
      include: { user: { select: { name: true } } },
    }),
    prisma.customAssistant.findMany({
      where: { workspaceId: params.id },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.usageRecord.groupBy({
      by: ['feature'],
      where: { workspaceId: params.id, monthKey },
      _sum: { units: true, tokensIn: true, tokensOut: true },
    }),
  ]);

  if (!workspace) return NextResponse.json({ error: 'Workspace not found.' }, { status: 404 });

  return NextResponse.json({
    workspace,
    myRole: access.role,
    conversations,
    assistants,
    analytics: usageRows.map((r) => ({
      feature: r.feature,
      units: r._sum.units || 0,
      tokens: (r._sum.tokensIn || 0) + (r._sum.tokensOut || 0),
    })),
  });
}

const PatchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(240).optional(),
  monthlyCap: z.number().int().min(100).max(500_000).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await userHasWorkspaceAccess(user.id, params.id);
  if (!access.allowed || access.role !== 'OWNER') {
    return NextResponse.json(
      { error: 'Only the workspace owner can modify workspace settings.' },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid update.' }, { status: 400 });

  const updated = await prisma.workspace.update({
    where: { id: params.id },
    data: parsed.data,
  });
  return NextResponse.json({ workspace: updated });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await userHasWorkspaceAccess(user.id, params.id);
  if (!access.allowed || access.role !== 'OWNER' || !access.teamId) {
    return NextResponse.json({ error: 'Only the workspace owner can delete it.' }, { status: 403 });
  }
  await prisma.team.delete({ where: { id: access.teamId } });
  return NextResponse.json({ ok: true });
}

