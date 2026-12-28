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

  const doc = await prisma.document.findUnique({ where: { id: params.id } });
  if (!doc || doc.userId !== user.id) {
    return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  }
  return NextResponse.json({ document: doc });
}

const PatchSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  docType: z.string().optional(),
  content: z.string().optional(),
  language: z.string().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.document.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid document update.' }, { status: 400 });
  }

  const doc = await prisma.document.update({
    where: { id: existing.id },
    data: parsed.data,
  });
  return NextResponse.json({ document: doc });
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.document.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  }
  await prisma.document.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}

