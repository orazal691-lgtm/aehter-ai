import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  _req: Request,
  { params }: { params: { token: string } }
) {
  const conv = await prisma.conversation.findUnique({
    where: { shareToken: params.token },
    select: {
      id: true,
      title: true,
      modelId: true,
      sharePermission: true,
      updatedAt: true,
      user: { select: { name: true } },
      messages: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          role: true,
          content: true,
          modelId: true,
          citationsJson: true,
          createdAt: true,
        },
      },
    },
  });

  if (!conv || conv.sharePermission === 'NONE') {
    return NextResponse.json(
      { error: 'Shared conversation not found or link was revoked.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ conversation: conv });
}

