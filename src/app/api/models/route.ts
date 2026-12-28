import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getConfiguredLlmProviders, isLlmConfigured, resolveModel } from '@/lib/ai-providers';
import { normalizePlanId, planMeetsMinimum } from '@/lib/plans';
import { safeJsonParse } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  const userPlan = user?.plan || 'FREE';
  const configs = await prisma.aiModelConfig.findMany({
    where: { enabled: true },
    orderBy: { sortOrder: 'asc' },
  });

  const configuredProviders = getConfiguredLlmProviders();
  const llmOnline = isLlmConfigured();

  const models = configs.map((c) => {
    const resolved = llmOnline ? resolveModel(c.id) : null;
    const minPlan = normalizePlanId(c.minPlan);
    return {
      id: c.id,
      name: c.name,
      tagline: c.tagline,
      description: c.description,
      capabilities: safeJsonParse<string[]>(c.capabilities, []),
      speedRating: c.speedRating,
      features: safeJsonParse<string[]>(c.features, []),
      minPlan,
      unlocked: planMeetsMinimum(userPlan, minPlan),
      connected: Boolean(resolved),
      provider: resolved?.provider || null,
      fallbackProviders: configuredProviders,
    };
  });

  return NextResponse.json({
    models,
    llmConfigured: llmOnline,
    configuredProviders,
  });
}
