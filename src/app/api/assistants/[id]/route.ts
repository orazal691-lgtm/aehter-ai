import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { generateOpaqueToken } from '@/lib/security';

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const assistant = await prisma.customAssistant.findUnique({ where: { id: params.id } });
  if (!assistant || assistant.userId !== user.id) {
    return NextResponse.json({ error: 'Assistant not found.' }, { status: 404 });
  }
  return NextResponse.json({ assistant });
}

const PatchSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().min(2).max(240).optional(),
  instructions: z.string().trim().min(5).max(8000).optional(),
  icon: z.string().optional(),
  accentColor: z.enum(['purple', 'blue', 'cyan', 'emerald', 'rose']).optional(),
  modelId: z.string().optional(),
  temperature: z.number().min(0).max(1.5).optional(),
  starterPrompts: z.array(z.string().max(160)).max(4).optional(),
  shareEnabled: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.customAssistant.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Assistant not found.' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid assistant update.' }, { status: 400 });
  }

  const data: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.starterPrompts) {
    data.starterPrompts = JSON.stringify(parsed.data.starterPrompts);
  }
  if (parsed.data.shareEnabled === true && !existing.shareToken) {
    data.shareToken = generateOpaqueToken(16);
  }
  if (parsed.data.shareEnabled === false) {
    data.shareToken = null;
  }

  const assistant = await prisma.customAssistant.update({
    where: { id: existing.id },
    data,
  });

  return NextResponse.json({ assistant });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.customAssistant.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Assistant not found.' }, { status: 404 });
  }

  await prisma.customAssistant.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

