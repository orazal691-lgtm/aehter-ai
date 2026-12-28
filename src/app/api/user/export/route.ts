import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [profile, subscription, conversations, documents, presentations, assistants, researchNotes, learningItems] =
    await Promise.all([
      prisma.userProfile.findUnique({ where: { userId: user.id } }),
      prisma.subscription.findUnique({ where: { userId: user.id } }),
      prisma.conversation.findMany({
        where: { userId: user.id, temporary: false },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      }),
      prisma.document.findMany({ where: { userId: user.id } }),
      prisma.presentation.findMany({ where: { userId: user.id } }),
      prisma.customAssistant.findMany({ where: { userId: user.id } }),
      prisma.researchNote.findMany({ where: { userId: user.id } }),
      prisma.learningItem.findMany({ where: { userId: user.id } }),
    ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    platform: 'EATHER AI',
    account: { id: user.id, name: user.name, email: user.email, emailVerifiedAt: user.emailVerifiedAt },
    profile,
    subscription,
    conversations,
    documents,
    presentations,
    assistants,
    researchNotes,
    learningItems,
  };

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="eather-ai-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}

