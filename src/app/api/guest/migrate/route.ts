import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getGuestSession } from '@/lib/guest';
import { GUEST_FREE_CONVERSATION_LIMIT } from '@/lib/guest-file-rules';

const MigrateMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(32_000),
  modelId: z.string().nullable().optional(),
  createdAt: z.string().optional(),
  attachments: z
    .array(
      z.object({
        id: z.string(),
        originalName: z.string(),
        mimeType: z.string(),
        sizeBytes: z.number(),
      })
    )
    .optional(),
});

const SingleConversationSchema = z.object({
  key: z.string().trim().min(4).max(120).optional(),
  batchId: z.string().trim().min(4).max(120).optional(),
  title: z.string().trim().max(120).optional(),
  modelId: z.string().default('eather-smart'),
  messages: z.array(MigrateMessageSchema).min(1).max(80),
});

const BatchMigrateSchema = z.object({
  conversations: z.array(SingleConversationSchema).min(1).max(GUEST_FREE_CONVERSATION_LIMIT),
});

type SingleConversationInput = z.infer<typeof SingleConversationSchema>;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);

  let items: SingleConversationInput[] = [];
  const batchParsed = BatchMigrateSchema.safeParse(body);
  if (batchParsed.success) {
    items = batchParsed.data.conversations;
  } else {
    const singleParsed = SingleConversationSchema.safeParse(body);
    if (!singleParsed.success) {
      return NextResponse.json(
        { error: 'Invalid guest chat payload for migration.' },
        { status: 400 }
      );
    }
    items = [singleParsed.data];
  }

  // Load recent non-temporary conversations for duplicate prevention
  const recentWindow = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const existingConversations = await prisma.conversation.findMany({
    where: {
      userId: user.id,
      createdAt: { gte: recentWindow },
      temporary: false,
    },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
        select: { role: true, content: true },
      },
    },
    take: 40,
  });

  const guest = await getGuestSession();
  const createdConversationIds: string[] = [];
  let firstConversationId: string | null = null;
  let totalMessagesMigrated = 0;
  let skippedDuplicates = 0;

  const result = await prisma.$transaction(async (tx) => {
    for (const item of items) {
      const firstUserMsg = item.messages.find((m) => m.role === 'user')?.content || item.messages[0].content;
      const derivedTitle =
        (item.title || firstUserMsg).replace(/\s+/g, ' ').slice(0, 60) || 'Migrated Guest Chat';

      const duplicate = existingConversations.find(
        (c) =>
          c.title === derivedTitle &&
          c.messages.length === item.messages.length &&
          c.messages.every(
            (m, i) => m.role === item.messages[i].role && m.content === item.messages[i].content
          )
      );

      if (duplicate) {
        skippedDuplicates += 1;
        if (!firstConversationId) firstConversationId = duplicate.id;
        continue;
      }

      const baseTime = Date.now() - item.messages.length * 1000;
      const conversation = await tx.conversation.create({
        data: {
          userId: user.id,
          title: derivedTitle,
          modelId: item.modelId || 'eather-smart',
          temporary: false,
        },
      });

      await tx.message.createMany({
        data: item.messages.map((m, i) => ({
          conversationId: conversation.id,
          userId: user.id,
          role: m.role,
          content: m.content,
          modelId: m.modelId || (m.role === 'assistant' ? item.modelId : null),
          attachmentsJson: m.attachments?.length ? JSON.stringify(m.attachments) : null,
          createdAt:
            m.createdAt && !Number.isNaN(Date.parse(m.createdAt))
              ? new Date(m.createdAt)
              : new Date(baseTime + i * 1000),
        })),
      });

      existingConversations.push({
        ...conversation,
        messages: item.messages.map((m) => ({ role: m.role, content: m.content })),
      });

      createdConversationIds.push(conversation.id);
      if (!firstConversationId) firstConversationId = conversation.id;
      totalMessagesMigrated += item.messages.length;
    }

    let filesMigrated = 0;
    if (guest) {
      const moved = await tx.uploadedFile.updateMany({
        where: { guestSessionId: guest.id, userId: null },
        data: {
          userId: user.id,
          ...(createdConversationIds.length === 1 && firstConversationId
            ? { conversationId: firstConversationId }
            : {}),
        },
      });
      filesMigrated = moved.count;
    }

    if (createdConversationIds.length > 0) {
      await tx.notification.create({
        data: {
          userId: user.id,
          type: 'system',
          title:
            createdConversationIds.length === 1
              ? 'Guest chat saved to your account'
              : `${createdConversationIds.length} guest chats saved to your account`,
          body: `Imported ${totalMessagesMigrated} message${totalMessagesMigrated === 1 ? '' : 's'} across ${createdConversationIds.length} conversation${createdConversationIds.length === 1 ? '' : 's'}.`,
          link: firstConversationId ? `/chat?c=${firstConversationId}` : '/chat',
        },
      });
    }

    return { filesMigrated };
  });

  return NextResponse.json(
    {
      ok: true,
      alreadyMigrated: createdConversationIds.length === 0 && skippedDuplicates > 0,
      conversationId: firstConversationId,
      conversationIds: createdConversationIds,
      conversationsMigrated: createdConversationIds.length,
      migratedCount: totalMessagesMigrated,
      filesMigrated: result.filesMigrated,
    },
    { status: createdConversationIds.length > 0 ? 201 : 200 }
  );
}
