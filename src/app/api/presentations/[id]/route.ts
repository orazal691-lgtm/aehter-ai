import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const pres = await prisma.presentation.findUnique({ where: { id: params.id } });
  if (!pres || pres.userId !== user.id) {
    return NextResponse.json({ error: 'Presentation not found.' }, { status: 404 });
  }
  return NextResponse.json({ presentation: pres });
}

const PatchSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  subtitle: z.string().trim().max(240).optional(),
  theme: z.enum(['nebula', 'aurora', 'obsidian', 'glacial', 'solar']).optional(),
  slides: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        subtitle: z.string().optional(),
        bullets: z.array(z.string()),
        notes: z.string().optional(),
      })
    )
    .optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.presentation.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Presentation not found.' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid presentation update.' }, { status: 400 });
  }

  const updated = await prisma.presentation.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
      ...(parsed.data.subtitle !== undefined ? { subtitle: parsed.data.subtitle } : {}),
      ...(parsed.data.theme !== undefined ? { theme: parsed.data.theme } : {}),
      ...(parsed.data.slides !== undefined ? { slidesJson: JSON.stringify(parsed.data.slides) } : {}),
    },
  });

  return NextResponse.json({ presentation: updated });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.presentation.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Presentation not found.' }, { status: 404 });
  }
  await prisma.presentation.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

