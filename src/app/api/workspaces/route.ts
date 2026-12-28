import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { PLANS } from '@/lib/plans';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const teams = await prisma.team.findMany({
    where: {
      OR: [
        { ownerId: user.id },
        { members: { some: { userId: user.id } } },
      ],
    },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      workspaces: {
        include: {
          _count: { select: { conversations: true, assistants: true, documents: true } },
        },
      },
      invitations: {
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({
    teams,
    canCreate: PLANS[user.plan].limits.allowWorkspaces,
    plan: user.plan,
  });
}

const CreateSchema = z.object({
  teamName: z.string().trim().min(2).max(80),
  workspaceName: z.string().trim().min(2).max(80).default('General'),
  description: z.string().trim().max(240).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!PLANS[user.plan].limits.allowWorkspaces) {
    return NextResponse.json(
      {
        error: 'Team workspaces require a Business subscription plan.',
        code: 'PLAN_REQUIRED',
      },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid workspace name.' }, { status: 400 });
  }

  const team = await prisma.team.create({
    data: {
      name: parsed.data.teamName,
      ownerId: user.id,
      members: {
        create: { userId: user.id, role: 'OWNER' },
      },
      workspaces: {
        create: {
          name: parsed.data.workspaceName,
          description: parsed.data.description || 'Shared team collaboration space',
        },
      },
    },
    include: {
      workspaces: true,
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });

  return NextResponse.json({ team }, { status: 201 });
}

