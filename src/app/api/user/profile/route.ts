import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { saveUserBuffer, StorageNotConfiguredError } from '@/lib/storage';

const ProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().max(300).optional(),
  theme: z.enum(['dark', 'light']).optional(),
  language: z.enum(['en', 'es', 'fr', 'hi', 'ja']).optional(),
  customInstructions: z.string().max(4000).optional(),
  animatedBackground: z.boolean().optional(),
  notifyEmail: z.boolean().optional(),
  notifyUsageAlerts: z.boolean().optional(),
  notifyWorkspaces: z.boolean().optional(),
  defaultModelId: z.string().optional(),
  temporaryDefault: z.boolean().optional(),
  voicePreference: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ user });
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = ProfileSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid profile update.' }, { status: 400 });

  const { name, ...profileFields } = parsed.data;
  if (name) {
    await prisma.user.update({ where: { id: user.id }, data: { name } });
  }
  const profile = await prisma.userProfile.upsert({
    where: { userId: user.id },
    update: profileFields,
    create: { userId: user.id, ...profileFields },
  });

  return NextResponse.json({ ok: true, profile });
}

// Avatar upload
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get('avatar');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No avatar image provided.' }, { status: 400 });
  }
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    return NextResponse.json({ error: 'Upload a PNG, JPG, or WebP image.' }, { status: 400 });
  }
  if (file.size > 3 * 1024 * 1024) {
    return NextResponse.json({ error: 'Avatar image must be under 3 MB.' }, { status: 413 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  let relPath: string;
  try {
    relPath = await saveUserBuffer(user.id, 'avatars', file.name, buf, file.type);
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Avatar upload failed.' },
      { status: 500 }
    );
  }
  const dataUrl = `data:${file.type};base64,${buf.toString('base64')}`;

  await prisma.userProfile.upsert({
    where: { userId: user.id },
    update: { avatarUrl: dataUrl },
    create: { userId: user.id, avatarUrl: dataUrl },
  });

  return NextResponse.json({ ok: true, avatarUrl: dataUrl, stored: relPath });
}

