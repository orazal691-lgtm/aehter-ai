import { prisma } from './prisma';
import { PLANS, type PlanId } from './plans';
import { getDateKey, getMonthKey } from './utils';

export type UsageFeature =
  | 'chat'
  | 'image'
  | 'video'
  | 'presentation'
  | 'document'
  | 'research'
  | 'pdf'
  | 'voice'
  | 'code'
  | 'learning';

export async function recordUsage(params: {
  userId: string;
  workspaceId?: string | null;
  feature: UsageFeature;
  modelId?: string | null;
  tokensIn?: number;
  tokensOut?: number;
  units?: number;
}) {
  const now = new Date();
  await prisma.usageRecord.create({
    data: {
      userId: params.userId,
      workspaceId: params.workspaceId || null,
      feature: params.feature,
      modelId: params.modelId || null,
      tokensIn: params.tokensIn || 0,
      tokensOut: params.tokensOut || 0,
      units: params.units ?? 1,
      dateKey: getDateKey(now),
      monthKey: getMonthKey(now),
    },
  });
}

export async function checkQuota(
  userId: string,
  plan: PlanId,
  feature: 'chat' | 'upload' | 'image' | 'video' | 'presentation'
): Promise<{ allowed: boolean; used: number; limit: number; reason?: string }> {
  const limits = PLANS[plan].limits;
  const dateKey = getDateKey();
  const monthKey = getMonthKey();

  if (feature === 'chat') {
    const agg = await prisma.usageRecord.aggregate({
      where: { userId, dateKey, feature: { in: ['chat', 'code', 'research', 'pdf', 'learning', 'voice'] } },
      _sum: { units: true },
    });
    const used = agg._sum.units || 0;
    if (used >= limits.dailyMessages) {
      return {
        allowed: false,
        used,
        limit: limits.dailyMessages,
        reason: `Daily message limit reached (${used}/${limits.dailyMessages} on ${PLANS[plan].name} plan). Upgrade your plan to continue.`,
      };
    }
    return { allowed: true, used, limit: limits.dailyMessages };
  }

  if (feature === 'upload') {
    const todayStart = new Date(`${dateKey}T00:00:00.000Z`);
    const used = await prisma.uploadedFile.count({
      where: { userId, createdAt: { gte: todayStart } },
    });
    if (used >= limits.dailyUploads) {
      return {
        allowed: false,
        used,
        limit: limits.dailyUploads,
        reason: `Daily file upload limit reached (${used}/${limits.dailyUploads} on ${PLANS[plan].name} plan).`,
      };
    }
    return { allowed: true, used, limit: limits.dailyUploads };
  }

  if (feature === 'image') {
    if (limits.dailyImages === 0) {
      return {
        allowed: false,
        used: 0,
        limit: 0,
        reason: `AI image generation requires Plus, Pro, or Business plan.`,
      };
    }
    const agg = await prisma.usageRecord.aggregate({
      where: { userId, dateKey, feature: 'image' },
      _sum: { units: true },
    });
    const used = agg._sum.units || 0;
    if (used >= limits.dailyImages) {
      return {
        allowed: false,
        used,
        limit: limits.dailyImages,
        reason: `Daily image generation limit reached (${used}/${limits.dailyImages}).`,
      };
    }
    return { allowed: true, used, limit: limits.dailyImages };
  }

  if (feature === 'video') {
    if (!limits.allowVideo || limits.dailyVideos === 0) {
      return {
        allowed: false,
        used: 0,
        limit: 0,
        reason: `AI video generation requires Pro or Business plan.`,
      };
    }
    const agg = await prisma.usageRecord.aggregate({
      where: { userId, dateKey, feature: 'video' },
      _sum: { units: true },
    });
    const used = agg._sum.units || 0;
    if (used >= limits.dailyVideos) {
      return {
        allowed: false,
        used,
        limit: limits.dailyVideos,
        reason: `Daily video generation limit reached (${used}/${limits.dailyVideos}).`,
      };
    }
    return { allowed: true, used, limit: limits.dailyVideos };
  }

  // presentation
  const agg = await prisma.usageRecord.aggregate({
    where: { userId, monthKey, feature: 'presentation' },
    _sum: { units: true },
  });
  const used = agg._sum.units || 0;
  if (used >= limits.maxPresentationsPerMonth) {
    return {
      allowed: false,
      used,
      limit: limits.maxPresentationsPerMonth,
      reason: `Monthly presentation limit reached (${used}/${limits.maxPresentationsPerMonth}).`,
    };
  }
  return { allowed: true, used, limit: limits.maxPresentationsPerMonth };
}

