import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export interface SearchHit {
  id: string;
  type: 'conversation' | 'message' | 'document' | 'assistant' | 'image' | 'video' | 'presentation';
  title: string;
  snippet: string;
  href: string;
  createdAt: string;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const type = searchParams.get('type') || 'all';
  const sort = searchParams.get('sort') || 'newest';

  const hits: SearchHit[] = [];

  if (type === 'all' || type === 'conversation') {
    const convs = await prisma.conversation.findMany({
      where: {
        userId: user.id,
        temporary: false,
        ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 25,
    });
    for (const c of convs) {
      hits.push({
        id: c.id,
        type: 'conversation',
        title: c.title,
        snippet: `Model: ${c.modelId}${c.pinned ? ' • Pinned' : ''}${c.archived ? ' • Archived' : ''}`,
        href: `/chat?c=${c.id}`,
        createdAt: c.updatedAt.toISOString(),
      });
    }
  }

  if ((type === 'all' || type === 'message') && q) {
    const msgs = await prisma.message.findMany({
      where: {
        userId: user.id,
        content: { contains: q, mode: 'insensitive' as const },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: { conversation: { select: { title: true } } },
    });
    for (const m of msgs) {
      hits.push({
        id: m.id,
        type: 'message',
        title: m.conversation.title,
        snippet: m.content.slice(0, 180),
        href: `/chat?c=${m.conversationId}`,
        createdAt: m.createdAt.toISOString(),
      });
    }
  }

  if (type === 'all' || type === 'document') {
    const docs = await prisma.document.findMany({
      where: {
        userId: user.id,
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' as const } },
                { content: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });
    for (const d of docs) {
      hits.push({
        id: d.id,
        type: 'document',
        title: d.title,
        snippet: `${d.docType} • ${d.content.slice(0, 120)}`,
        href: `/studio/documents?id=${d.id}`,
        createdAt: d.updatedAt.toISOString(),
      });
    }
  }

  if (type === 'all' || type === 'assistant') {
    const list = await prisma.customAssistant.findMany({
      where: {
        userId: user.id,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' as const } },
                { description: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });
    for (const a of list) {
      hits.push({
        id: a.id,
        type: 'assistant',
        title: a.name,
        snippet: a.description,
        href: `/chat?assistantId=${a.id}`,
        createdAt: a.updatedAt.toISOString(),
      });
    }
  }

  if (type === 'all' || type === 'image') {
    const imgs = await prisma.generatedImage.findMany({
      where: {
        userId: user.id,
        ...(q ? { prompt: { contains: q, mode: 'insensitive' as const } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    for (const img of imgs) {
      hits.push({
        id: img.id,
        type: 'image',
        title: img.prompt.slice(0, 80),
        snippet: `${img.style} • ${img.aspectRatio} • ${img.status}`,
        href: `/studio/image`,
        createdAt: img.createdAt.toISOString(),
      });
    }
  }

  if (type === 'all' || type === 'video') {
    const vids = await prisma.generatedVideo.findMany({
      where: {
        userId: user.id,
        ...(q ? { prompt: { contains: q, mode: 'insensitive' as const } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    for (const v of vids) {
      hits.push({
        id: v.id,
        type: 'video',
        title: v.prompt.slice(0, 80),
        snippet: `${v.style} • ${v.durationSec}s • ${v.status}`,
        href: `/studio/video`,
        createdAt: v.createdAt.toISOString(),
      });
    }
  }

  if (type === 'all' || type === 'presentation') {
    const decks = await prisma.presentation.findMany({
      where: {
        userId: user.id,
        ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });
    for (const p of decks) {
      hits.push({
        id: p.id,
        type: 'presentation',
        title: p.title,
        snippet: p.subtitle || `Theme: ${p.theme}`,
        href: `/studio/presentations?id=${p.id}`,
        createdAt: p.updatedAt.toISOString(),
      });
    }
  }

  hits.sort((a, b) => {
    if (sort === 'oldest') return a.createdAt.localeCompare(b.createdAt);
    if (sort === 'title') return a.title.localeCompare(b.title);
    return b.createdAt.localeCompare(a.createdAt);
  });

  return NextResponse.json({ results: hits.slice(0, 80) });
}

