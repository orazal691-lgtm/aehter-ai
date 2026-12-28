import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, userHasWorkspaceAccess } from '@/lib/auth';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const archived = searchParams.get('archived') === 'true';
  const q = searchParams.get('q')?.trim();
  const workspaceId = searchParams.get('workspaceId')?.trim();

  if (workspaceId) {
    const access = await userHasWorkspaceAccess(user.id, workspaceId);
    if (!access.allowed) {
      return NextResponse.json({ error: 'Workspace access denied.' }, { status: 403 });
    }
    const items = await prisma.conversation.findMany({
      where: {
        workspaceId,
        archived,
        temporary: false,
        ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}),
      },
      orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
      select: {
        id: true,
        title: true,
        modelId: true,
        pinned: true,
        archived: true,
        assistantId: true,
        workspaceId: true,
        sharePermission: true,
        shareToken: true,
        updatedAt: true,
        createdAt: true,
        _count: { select: { messages: true } },
      },
    });
    return NextResponse.json({ conversations: items });
  }

  const items = await prisma.conversation.findMany({
    where: {
      userId: user.id,
      workspaceId: null,
      archived,
      temporary: false,
      ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}),
    },
    orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
    take: 150,
    select: {
      id: true,
      title: true,
      modelId: true,
      pinned: true,
      archived: true,
      assistantId: true,
      workspaceId: true,
      sharePermission: true,
      shareToken: true,
      updatedAt: true,
      createdAt: true,
      _count: { select: { messages: true } },
    },
  });

  return NextResponse.json({ conversations: items });
}

const CreateSchema = z.object({
  title: z.string().trim().max(120).optional(),
  modelId: z.string().trim().optional(),
  assistantId: z.string().trim().nullable().optional(),
  workspaceId: z.string().trim().nullable().optional(),
  temporary: z.boolean().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid conversation data.' }, { status: 400 });
  }

  if (parsed.data.workspaceId) {
    const access = await userHasWorkspaceAccess(user.id, parsed.data.workspaceId);
    if (!access.allowed) {
      return NextResponse.json({ error: 'Workspace access denied.' }, { status: 403 });
    }
  }

  const conversation = await prisma.conversation.create({
    data: {
      userId: user.id,
      title: parsed.data.title || 'New Chat',
      modelId: parsed.data.modelId || user.profile?.defaultModelId || 'eather-smart',
      assistantId: parsed.data.assistantId || null,
      workspaceId: parsed.data.workspaceId || null,
      temporary: Boolean(parsed.data.temporary),
    },
  });

  return NextResponse.json({ conversation }, { status: 201 });
}

