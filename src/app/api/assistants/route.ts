import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, userHasWorkspaceAccess } from '@/lib/auth';
import { PLANS } from '@/lib/plans';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const memberships = await prisma.teamMember.findMany({
    where: { userId: user.id },
    select: { teamId: true },
  });
  const ownedTeams = await prisma.team.findMany({
    where: { ownerId: user.id },
    select: { id: true },
  });
  const teamIds = [...new Set([...memberships.map((m) => m.teamId), ...ownedTeams.map((t) => t.id)])];
  const workspaces = teamIds.length
    ? await prisma.workspace.findMany({ where: { teamId: { in: teamIds } }, select: { id: true } })
    : [];
  const wsIds = workspaces.map((w) => w.id);

  const assistants = await prisma.customAssistant.findMany({
    where: {
      OR: [{ userId: user.id }, ...(wsIds.length ? [{ workspaceId: { in: wsIds } }] : [])],
    },
    orderBy: { updatedAt: 'desc' },
  });

  return NextResponse.json({ assistants });
}

const CreateSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().min(2).max(240),
  instructions: z.string().trim().min(5).max(8000),
  icon: z.string().default('Sparkles'),
  accentColor: z.enum(['purple', 'blue', 'cyan', 'emerald', 'rose']).default('purple'),
  modelId: z.string().default('eather-smart'),
  temperature: z.number().min(0).max(1.5).default(0.7),
  starterPrompts: z.array(z.string().max(160)).max(4).optional(),
  workspaceId: z.string().nullable().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const count = await prisma.customAssistant.count({ where: { userId: user.id } });
  const max = PLANS[user.plan].limits.maxAssistants;
  if (count >= max) {
    return NextResponse.json(
      { error: `Custom assistant limit reached (${count}/${max} on ${PLANS[user.plan].name} plan).` },
      { status: 402 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid assistant details.' },
      { status: 400 }
    );
  }

  if (parsed.data.workspaceId) {
    const access = await userHasWorkspaceAccess(user.id, parsed.data.workspaceId);
    if (!access.allowed) return NextResponse.json({ error: 'Workspace denied.' }, { status: 403 });
  }

  const assistant = await prisma.customAssistant.create({
    data: {
      userId: user.id,
      workspaceId: parsed.data.workspaceId || null,
      name: parsed.data.name,
      description: parsed.data.description,
      instructions: parsed.data.instructions,
      icon: parsed.data.icon,
      accentColor: parsed.data.accentColor,
      modelId: parsed.data.modelId,
      temperature: parsed.data.temperature,
      starterPrompts: JSON.stringify(parsed.data.starterPrompts || []),
    },
  });

  return NextResponse.json({ assistant }, { status: 201 });
}

