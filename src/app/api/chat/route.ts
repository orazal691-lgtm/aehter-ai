import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, userHasWorkspaceAccess } from '@/lib/auth';
import {
  attachGuestCookie,
  buildGuestCookieHeader,
  getOrCreateGuestSession,
} from '@/lib/guest';
import {
  GUEST_FREE_CONVERSATION_LIMIT,
  GUEST_LIMIT_INVITE,
  GUEST_LIMIT_MESSAGE,
  GUEST_MAX_MESSAGES_PER_CONVERSATION,
  validateGuestFileUpload,
} from '@/lib/guest-file-rules';
import {
  AllProvidersFailedError,
  buildFallbackCandidates,
  LlmNotConfiguredError,
  streamLlmWithFallback,
  type ChatTurn,
  type LlmProvider,
} from '@/lib/ai-providers';
import { runWebSearch, type SearchCitation } from '@/lib/web-search';
import { checkQuota, recordUsage } from '@/lib/usage';
import { normalizePlanId, planMeetsMinimum } from '@/lib/plans';
import { readStoredFile } from '@/lib/storage';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { sha256Hex } from '@/lib/security';
import { EATHER_BRAND_SYSTEM_INSTRUCTIONS } from '@/lib/brand-instructions';

export const maxDuration = 60;

// Guard against duplicate accidental double-submissions (same actor + same message in flight)
const inFlightRequests = new Map<string, number>();

function acquireInFlightLock(actorKey: string, message: string): string | null {
  const now = Date.now();
  for (const [k, ts] of inFlightRequests.entries()) {
    if (now - ts > 60_000) inFlightRequests.delete(k);
  }
  const lockKey = `${actorKey}:${sha256Hex(message.trim().slice(0, 500))}`;
  const existing = inFlightRequests.get(lockKey);
  if (existing && now - existing < 4_000) {
    return null;
  }
  inFlightRequests.set(lockKey, now);
  return lockKey;
}

function releaseInFlightLock(lockKey: string | null) {
  if (lockKey) inFlightRequests.delete(lockKey);
}

const GuestTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().max(16_000),
});

const ChatSchema = z.object({
  conversationId: z.string().optional().nullable(),
  message: z.string().trim().min(1, 'Message cannot be empty').max(32_000),
  modelId: z.string().default('eather-smart'),
  assistantId: z.string().optional().nullable(),
  workspaceId: z.string().optional().nullable(),
  temporary: z.boolean().optional(),
  webSearch: z.boolean().optional(),
  deepResearch: z.boolean().optional(),
  fileIds: z.array(z.string()).max(6).optional(),
  regenerate: z.boolean().optional(),
  editMessageId: z.string().optional().nullable(),
  guestConversationKey: z.string().trim().min(4).max(120).optional().nullable(),
  guestHistory: z.array(GuestTurnSchema).max(40).optional(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const user = await getCurrentUser();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = ChatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid chat input.' },
      { status: 400 }
    );
  }

  const input = parsed.data;

  // =========================================================================
  // GUEST MODE (15 free separate conversations, multiple messages per chat)
  // =========================================================================
  if (!user) {
    const rl = checkRateLimit(`guest-chat:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many messages. Please wait ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const guest = await getOrCreateGuestSession(ip);
    const attachIfNew = (res: NextResponse) => {
      if (guest.newRawToken) attachGuestCookie(res, guest.newRawToken);
      return res;
    };

    const guestConversationKey =
      input.guestConversationKey?.trim() ||
      `legacy-${sha256Hex(input.message.slice(0, 120)).slice(0, 16)}`;

    const existingGuestConv = await prisma.guestConversation.findUnique({
      where: {
        guestSessionId_clientKey: {
          guestSessionId: guest.id,
          clientKey: guestConversationKey,
        },
      },
    });

    if (
      existingGuestConv &&
      existingGuestConv.messageCount >= GUEST_MAX_MESSAGES_PER_CONVERSATION
    ) {
      return attachIfNew(
        NextResponse.json(
          {
            error: `This guest conversation reached ${GUEST_MAX_MESSAGES_PER_CONVERSATION} messages. Start a new free conversation or sign in to continue without limits.`,
            code: 'GUEST_CONVERSATION_MESSAGE_LIMIT',
            guestConversationKey,
            used: guest.conversationCount,
            limit: GUEST_FREE_CONVERSATION_LIMIT,
            remaining: Math.max(0, GUEST_FREE_CONVERSATION_LIMIT - guest.conversationCount),
          },
          { status: 402 }
        )
      );
    }

    if (!existingGuestConv && guest.conversationCount >= GUEST_FREE_CONVERSATION_LIMIT) {
      return attachIfNew(
        NextResponse.json(
          {
            error: `${GUEST_LIMIT_MESSAGE}. ${GUEST_LIMIT_INVITE}`,
            code: 'GUEST_LIMIT_REACHED',
            guestConversationKey,
            conversationsUsed: guest.conversationCount,
            conversationLimit: GUEST_FREE_CONVERSATION_LIMIT,
            conversationsRemaining: 0,
            used: guest.conversationCount,
            limit: GUEST_FREE_CONVERSATION_LIMIT,
            remaining: 0,
          },
          { status: 402 }
        )
      );
    }

    const lockKey = acquireInFlightLock(`guest:${guest.id}:${guestConversationKey}`, input.message);
    if (!lockKey) {
      return attachIfNew(
        NextResponse.json(
          { error: 'Your message is already being processed. Please wait a moment.', code: 'DUPLICATE_REQUEST' },
          { status: 409 }
        )
      );
    }

    const modelConfig = await prisma.aiModelConfig.findUnique({ where: { id: input.modelId } });
    const effectiveModelId =
      modelConfig && normalizePlanId(modelConfig.minPlan) === 'FREE'
        ? input.modelId
        : 'eather-smart';

    const candidates = buildFallbackCandidates(effectiveModelId);
    if (candidates.length === 0) {
      releaseInFlightLock(lockKey);
      return attachIfNew(
        NextResponse.json(
          {
            error: new LlmNotConfiguredError().message,
            code: 'LLM_NOT_CONFIGURED',
          },
          { status: 503 }
        )
      );
    }

    const docContextParts: string[] = [];
    if (input.fileIds?.length) {
      const files = await prisma.uploadedFile.findMany({
        where: { id: { in: input.fileIds }, guestSessionId: guest.id, userId: null },
      });
      for (const f of files) {
        const check = validateGuestFileUpload(f.originalName, f.mimeType);
        if (!check.allowed) {
          releaseInFlightLock(lockKey);
          return attachIfNew(
            NextResponse.json({ error: check.reason, code: 'GUEST_FILE_NOT_ALLOWED' }, { status: 403 })
          );
        }
        if (f.extractedText) {
          docContextParts.push(
            `[Attached File: ${f.originalName}]\n${f.extractedText.slice(0, 28_000)}`
          );
        }
      }
    }

    const turns: ChatTurn[] = (input.guestHistory || []).map((h) => ({
      role: h.role,
      content: h.content,
    }));
    const finalUserContent =
      docContextParts.length > 0
        ? `${docContextParts.join('\n\n')}\n\nUser Question:\n${input.message}`
        : input.message;
    turns.push({ role: 'user', content: finalUserContent });

    const systemPrompt = [
      'You are EATHER AI, an advanced AI assistant with the tagline "Intelligence Beyond Limits."',
      'Respond clearly, warmly, and concisely using rich Markdown when helpful (tables, code blocks, KaTeX math).',
      'Never fabricate citations, URLs, or facts.',
      EATHER_BRAND_SYSTEM_INSTRUCTIONS,
    ].join('\n\n');

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (data: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        };

        sendEvent({
          type: 'meta',
          guest: true,
          guestConversationKey,
          modelId: effectiveModelId,
          guestConversationsUsed: guest.conversationCount,
          guestConversationLimit: GUEST_FREE_CONVERSATION_LIMIT,
          guestConversationsRemaining: Math.max(
            0,
            GUEST_FREE_CONVERSATION_LIMIT - guest.conversationCount
          ),
          guestUsed: guest.conversationCount,
          guestLimit: GUEST_FREE_CONVERSATION_LIMIT,
          guestRemaining: Math.max(0, GUEST_FREE_CONVERSATION_LIMIT - guest.conversationCount),
        });

        let counted = false;
        let usedProvider: LlmProvider = candidates[0].provider;
        let usedModel = candidates[0].providerModel;

        try {
          for await (const chunk of streamLlmWithFallback({
            eatherId: effectiveModelId,
            systemPrompt,
            messages: turns,
            signal: req.signal,
          })) {
            if (chunk.provider && !chunk.text && !chunk.done) {
              usedProvider = chunk.provider;
              usedModel = chunk.providerModel || usedModel;
              sendEvent({
                type: 'provider',
                provider: usedProvider,
                providerModel: usedModel,
                fallbackUsed: Boolean(chunk.fallbackUsed),
                fallbackFrom: chunk.fallbackFrom || [],
              });
              continue;
            }

            if (chunk.text) {
              if (!counted) {
                // Consume a conversation slot (only for NEW chats) & message count ONLY once real AI output begins
                const recordResult = await prisma.$transaction(async (tx) => {
                  const currentConv = await tx.guestConversation.findUnique({
                    where: {
                      guestSessionId_clientKey: {
                        guestSessionId: guest.id,
                        clientKey: guestConversationKey,
                      },
                    },
                  });

                  if (currentConv) {
                    if (currentConv.messageCount >= GUEST_MAX_MESSAGES_PER_CONVERSATION) {
                      return { blocked: 'GUEST_CONVERSATION_MESSAGE_LIMIT' as const };
                    }
                    await tx.guestConversation.update({
                      where: { id: currentConv.id },
                      data: { messageCount: { increment: 1 }, modelId: effectiveModelId },
                    });
                    await tx.guestSession.update({
                      where: { id: guest.id },
                      data: { messageCount: { increment: 1 } },
                    });
                    return { blocked: null };
                  }

                  const updatedSession = await tx.guestSession.updateMany({
                    where: {
                      id: guest.id,
                      conversationCount: { lt: GUEST_FREE_CONVERSATION_LIMIT },
                    },
                    data: {
                      conversationCount: { increment: 1 },
                      messageCount: { increment: 1 },
                    },
                  });
                  if (updatedSession.count === 0) {
                    return { blocked: 'GUEST_LIMIT_REACHED' as const };
                  }

                  await tx.guestConversation.create({
                    data: {
                      guestSessionId: guest.id,
                      clientKey: guestConversationKey,
                      title: input.message.replace(/\s+/g, ' ').slice(0, 60) || 'Guest Chat',
                      modelId: effectiveModelId,
                      messageCount: 1,
                    },
                  });
                  return { blocked: null };
                });

                if (recordResult.blocked === 'GUEST_LIMIT_REACHED') {
                  sendEvent({
                    type: 'error',
                    code: 'GUEST_LIMIT_REACHED',
                    error: `${GUEST_LIMIT_MESSAGE}. ${GUEST_LIMIT_INVITE}`,
                  });
                  return;
                }
                if (recordResult.blocked === 'GUEST_CONVERSATION_MESSAGE_LIMIT') {
                  sendEvent({
                    type: 'error',
                    code: 'GUEST_CONVERSATION_MESSAGE_LIMIT',
                    error: `This guest conversation reached ${GUEST_MAX_MESSAGES_PER_CONVERSATION} messages. Start a new free chat or sign in to continue.`,
                  });
                  return;
                }
                counted = true;
              }
              sendEvent({ type: 'delta', text: chunk.text });
            }
          }

          const latest = await prisma.guestSession.findUnique({ where: { id: guest.id } });
          const used =
            latest?.conversationCount ??
            guest.conversationCount + (counted && !existingGuestConv ? 1 : 0);
          const remaining = Math.max(0, GUEST_FREE_CONVERSATION_LIMIT - used);

          sendEvent({
            type: 'done',
            guest: true,
            guestConversationKey,
            provider: usedProvider,
            providerModel: usedModel,
            guestConversationsUsed: used,
            guestConversationLimit: GUEST_FREE_CONVERSATION_LIMIT,
            guestConversationsRemaining: remaining,
            guestUsed: used,
            guestLimit: GUEST_FREE_CONVERSATION_LIMIT,
            guestRemaining: remaining,
            limitReached: used >= GUEST_FREE_CONVERSATION_LIMIT,
          });
        } catch (err) {
          if ((err as Error).name !== 'AbortError') {
            if (err instanceof AllProvidersFailedError) {
              sendEvent({
                type: 'error',
                code: err.code,
                error: err.message,
                attempts: err.attempts,
              });
            } else {
              sendEvent({
                type: 'error',
                error:
                  err instanceof Error
                    ? err.message
                    : 'Something went wrong while generating a reply. Please try again.',
              });
            }
          }
        } finally {
          releaseInFlightLock(lockKey);
          controller.close();
        }
      },
    });

    const headers: Record<string, string> = {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    };
    if (guest.newRawToken) {
      headers['Set-Cookie'] = buildGuestCookieHeader(guest.newRawToken);
    }

    return new Response(stream, { headers });
  }

  // =========================================================================
  // AUTHENTICATED USER MODE
  // =========================================================================
  const rl = checkRateLimit(`chat:${user.id}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Please wait ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const quota = await checkQuota(user.id, user.plan, 'chat');
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason, code: 'QUOTA_EXCEEDED' }, { status: 402 });
  }

  const modelConfig = await prisma.aiModelConfig.findUnique({ where: { id: input.modelId } });
  const minPlan = normalizePlanId(modelConfig?.minPlan || 'FREE');
  if (!planMeetsMinimum(user.plan, minPlan)) {
    return NextResponse.json(
      {
        error: `${modelConfig?.name || input.modelId} requires the ${minPlan} plan or higher.`,
        code: 'PLAN_REQUIRED',
      },
      { status: 403 }
    );
  }

  const lockKey = acquireInFlightLock(`user:${user.id}`, input.message);
  if (!lockKey) {
    return NextResponse.json(
      { error: 'Your message is already being processed. Please wait a moment.', code: 'DUPLICATE_REQUEST' },
      { status: 409 }
    );
  }

  const assistant = input.assistantId
    ? await prisma.customAssistant.findUnique({ where: { id: input.assistantId } })
    : null;
  if (assistant && assistant.userId !== user.id) {
    if (!assistant.workspaceId) {
      releaseInFlightLock(lockKey);
      return NextResponse.json({ error: 'Assistant access denied.' }, { status: 403 });
    }
    const wsAccess = await userHasWorkspaceAccess(user.id, assistant.workspaceId);
    if (!wsAccess.allowed) {
      releaseInFlightLock(lockKey);
      return NextResponse.json({ error: 'Assistant access denied.' }, { status: 403 });
    }
  }

  const candidates = buildFallbackCandidates(input.modelId, assistant?.temperature);
  if (candidates.length === 0) {
    releaseInFlightLock(lockKey);
    return NextResponse.json(
      { error: new LlmNotConfiguredError().message, code: 'LLM_NOT_CONFIGURED' },
      { status: 503 }
    );
  }

  let conversationId = input.conversationId || null;
  let workspaceId = input.workspaceId || null;
  const isTemporary = Boolean(input.temporary);

  if (workspaceId) {
    const access = await userHasWorkspaceAccess(user.id, workspaceId);
    if (!access.allowed) {
      releaseInFlightLock(lockKey);
      return NextResponse.json({ error: 'Workspace access denied.' }, { status: 403 });
    }
  }

  if (!isTemporary) {
    if (conversationId) {
      const existing = await prisma.conversation.findUnique({ where: { id: conversationId } });
      if (!existing) {
        releaseInFlightLock(lockKey);
        return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 });
      }
      if (existing.userId !== user.id) {
        if (!existing.workspaceId) {
          releaseInFlightLock(lockKey);
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
        const access = await userHasWorkspaceAccess(user.id, existing.workspaceId);
        if (!access.allowed) {
          releaseInFlightLock(lockKey);
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
      }
      workspaceId = existing.workspaceId;
    } else {
      const title = input.message.replace(/\s+/g, ' ').slice(0, 60);
      const conv = await prisma.conversation.create({
        data: {
          userId: user.id,
          workspaceId,
          assistantId: assistant?.id || null,
          title,
          modelId: input.modelId,
          temporary: false,
        },
      });
      conversationId = conv.id;
    }
  }

  const attachmentsMeta: { id: string; originalName: string; mimeType: string; sizeBytes: number }[] = [];
  const docContextParts: string[] = [];
  const imageAttachments: { mimeType: string; base64: string }[] = [];

  if (input.fileIds?.length) {
    const files = await prisma.uploadedFile.findMany({
      where: { id: { in: input.fileIds }, userId: user.id },
    });
    for (const f of files) {
      attachmentsMeta.push({
        id: f.id,
        originalName: f.originalName,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
      });
      if (f.mimeType.startsWith('image/')) {
        try {
          const buf = await readStoredFile(f.storagePath);
          imageAttachments.push({ mimeType: f.mimeType, base64: buf.toString('base64') });
        } catch {
          // ignore unreadable image
        }
      } else if (f.extractedText) {
        docContextParts.push(
          `[Attached File: ${f.originalName}]\n${f.extractedText.slice(0, 28_000)}`
        );
      }
    }
  }

  if (!isTemporary && conversationId) {
    if (input.editMessageId) {
      const target = await prisma.message.findFirst({
        where: { id: input.editMessageId, conversationId, userId: user.id },
      });
      if (target) {
        await prisma.message.deleteMany({
          where: { conversationId, createdAt: { gte: target.createdAt } },
        });
      }
    } else if (input.regenerate) {
      const lastMsg = await prisma.message.findFirst({
        where: { conversationId },
        orderBy: { createdAt: 'desc' },
      });
      if (lastMsg && lastMsg.role === 'assistant') {
        await prisma.message.delete({ where: { id: lastMsg.id } });
      }
    }
  }

  let userMessageId: string | null = null;
  if (!isTemporary && conversationId && !input.regenerate) {
    const saved = await prisma.message.create({
      data: {
        conversationId,
        userId: user.id,
        role: 'user',
        content: input.message,
        attachmentsJson: attachmentsMeta.length ? JSON.stringify(attachmentsMeta) : null,
      },
    });
    userMessageId = saved.id;
  }

  let turns: ChatTurn[] = [];
  if (!isTemporary && conversationId) {
    const history = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      take: 30,
    });
    turns = history.map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));
  } else {
    turns = [{ role: 'user', content: input.message }];
  }

  if (turns.length > 0) {
    const last = turns[turns.length - 1];
    if (docContextParts.length > 0) {
      last.content = `${docContextParts.join('\n\n')}\n\nUser Question:\n${last.content}`;
    }
    if (imageAttachments.length > 0) {
      last.images = imageAttachments;
    }
  }

  let citations: SearchCitation[] = [];
  let searchWarning: string | null = null;
  if (input.webSearch || input.deepResearch) {
    try {
      citations = await runWebSearch(input.message, input.deepResearch ? 8 : 5);
    } catch (err) {
      searchWarning = err instanceof Error ? err.message : 'Web search unavailable.';
    }
  }

  const systemParts = [
    `You are ${assistant?.name || 'EATHER AI'}, an advanced AI assistant with the tagline "Intelligence Beyond Limits."`,
    'Respond clearly using rich Markdown when helpful (tables, code blocks with language tags, KaTeX math using $...$ or $$...$$).',
    'Never fabricate citations, URLs, or facts.',
  ];
  if (user.profile?.customInstructions) {
    systemParts.push(`User Custom Instructions:\n${user.profile.customInstructions}`);
  }
  if (assistant?.instructions) {
    systemParts.push(`Assistant Instructions:\n${assistant.instructions}`);
  }
  if (input.modelId === 'eather-reasoning') {
    systemParts.push(
      'Think systematically step-by-step. Verify edge cases, assumptions, and calculations before presenting your final answer.'
    );
  }
  if (input.deepResearch) {
    systemParts.push(
      'Structure your answer as a thorough research brief with Executive Summary, Key Findings, Analysis, and clearly cited sources referencing only the provided search results.'
    );
  }
  systemParts.push(EATHER_BRAND_SYSTEM_INSTRUCTIONS);
  if (citations.length > 0) {
    const formatted = citations
      .map((c, i) => `[${i + 1}] ${c.title}\nURL: ${c.url}\nSnippet: ${c.snippet}`)
      .join('\n\n');
    systemParts.push(
      `Real-time verified web search results (cite with [1], [2], etc. and never invent URLs):\n\n${formatted}`
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      sendEvent({
        type: 'meta',
        conversationId,
        userMessageId,
        modelId: input.modelId,
        citations,
        searchWarning,
      });

      let fullText = '';
      let tokensIn = 0;
      let tokensOut = 0;
      let usedProvider: LlmProvider = candidates[0].provider;
      let usedModel = candidates[0].providerModel;

      try {
        for await (const chunk of streamLlmWithFallback({
          eatherId: input.modelId,
          systemPrompt: systemParts.join('\n\n'),
          messages: turns,
          temperature: assistant?.temperature,
          signal: req.signal,
        })) {
          if (chunk.provider && !chunk.text && !chunk.done) {
            usedProvider = chunk.provider;
            usedModel = chunk.providerModel || usedModel;
            sendEvent({
              type: 'provider',
              provider: usedProvider,
              providerModel: usedModel,
              fallbackUsed: Boolean(chunk.fallbackUsed),
              fallbackFrom: chunk.fallbackFrom || [],
            });
            continue;
          }
          if (chunk.text) {
            fullText += chunk.text;
            sendEvent({ type: 'delta', text: chunk.text });
          }
          if (chunk.tokensIn) tokensIn = chunk.tokensIn;
          if (chunk.tokensOut) tokensOut = chunk.tokensOut;
        }

        let assistantMessageId: string | null = null;
        if (!isTemporary && conversationId && fullText.trim()) {
          const saved = await prisma.message.create({
            data: {
              conversationId,
              userId: user.id,
              role: 'assistant',
              content: fullText,
              modelId: input.modelId,
              citationsJson: citations.length ? JSON.stringify(citations) : null,
              tokensUsed: tokensIn + tokensOut,
            },
          });
          assistantMessageId = saved.id;
          await prisma.conversation.update({
            where: { id: conversationId },
            data: { updatedAt: new Date(), modelId: input.modelId },
          });
        }

        if (fullText.trim()) {
          await recordUsage({
            userId: user.id,
            workspaceId,
            feature: input.deepResearch ? 'research' : 'chat',
            modelId: input.modelId,
            tokensIn,
            tokensOut,
            units: 1,
          });
        }

        sendEvent({
          type: 'done',
          conversationId,
          assistantMessageId,
          provider: usedProvider,
          providerModel: usedModel,
          tokensUsed: tokensIn + tokensOut,
        });
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          if (err instanceof AllProvidersFailedError) {
            sendEvent({
              type: 'error',
              code: err.code,
              error: err.message,
              attempts: err.attempts,
            });
          } else {
            sendEvent({
              type: 'error',
              error:
                err instanceof Error
                  ? err.message
                  : 'Something went wrong while generating a reply. Please try again.',
            });
          }
        }
      } finally {
        releaseInFlightLock(lockKey);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
