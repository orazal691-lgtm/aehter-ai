import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, userHasWorkspaceAccess } from '@/lib/auth';
import { generateOpaqueToken } from '@/lib/security';

async function loadAuthorized(userId: string, id: string) {
  const conv = await prisma.conversation.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { createdAt: 'asc' } },
      assistant: { select: { id: true, name: true, icon: true, accentColor: true, description: true } },
    },
  });
  if (!conv) return null;
  if (conv.userId === userId) return conv;
  if (conv.workspaceId) {
    const access = await userHasWorkspaceAccess(userId, conv.workspaceId);
    if (access.allowed) return conv;
  }
  return null;
}

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const conv = await loadAuthorized(user.id, params.id);
  if (!conv) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  return NextResponse.json({ conversation: conv });
}

const PatchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  modelId: z.string().trim().optional(),
  sharePermission: z.enum(['NONE', 'VIEW', 'CONTINUE']).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await loadAuthorized(user.id, params.id);
  if (!existing) return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update data.' }, { status: 400 });
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) updateData.title = parsed.data.title;
  if (parsed.data.pinned !== undefined) updateData.pinned = parsed.data.pinned;
  if (parsed.data.archived !== undefined) updateData.archived = parsed.data.archived;
  if (parsed.data.modelId !== undefined) updateData.modelId = parsed.data.modelId;

  if (parsed.data.sharePermission !== undefined) {
    updateData.sharePermission = parsed.data.sharePermission;
    if (parsed.data.sharePermission === 'NONE') {
      updateData.shareToken = null;
    } else if (!existing.shareToken) {
      updateData.shareToken = generateOpaqueToken(18);
    }
  }

  const conversation = await prisma.conversation.update({
    where: { id: existing.id },
    data: updateData,
  });

  return NextResponse.json({ conversation });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.conversation.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
  }

  await prisma.conversation.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

