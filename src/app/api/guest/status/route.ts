import { NextResponse } from 'next/server';
import { getGuestSession } from '@/lib/guest';
import {
  GUEST_FREE_CONVERSATION_LIMIT,
  GUEST_LIMIT_INVITE,
  GUEST_LIMIT_MESSAGE,
  GUEST_MAX_MESSAGES_PER_CONVERSATION,
} from '@/lib/guest-file-rules';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guest = await getGuestSession();
  const conversationsUsed = guest?.conversationCount || 0;
  const conversationsRemaining = Math.max(0, GUEST_FREE_CONVERSATION_LIMIT - conversationsUsed);
  const limitReached = conversationsUsed >= GUEST_FREE_CONVERSATION_LIMIT;

  return NextResponse.json({
    conversationsUsed,
    conversationLimit: GUEST_FREE_CONVERSATION_LIMIT,
    conversationsRemaining,
    totalMessagesUsed: guest?.messageCount || 0,
    maxMessagesPerConversation: GUEST_MAX_MESSAGES_PER_CONVERSATION,
    limitReached,
    uploadsUsed: guest?.uploadCount || 0,
    // Compatibility aliases
    used: conversationsUsed,
    limit: GUEST_FREE_CONVERSATION_LIMIT,
    remaining: conversationsRemaining,
    ...(limitReached ? { message: GUEST_LIMIT_MESSAGE, invite: GUEST_LIMIT_INVITE } : {}),
  });
}
