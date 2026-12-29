import { prisma } from './prisma';
import { PLANS, type PlanId } from './plans';
import { getStorageBackend, getStorageBucketName } from './storage';
import type { StorageSummary } from './file-library';

export async function getUserStorageSummary(
  userId: string,
  plan: PlanId
): Promise<StorageSummary> {
  const agg = await prisma.uploadedFile.aggregate({
    where: { userId },
    _sum: { sizeBytes: true },
    _count: { _all: true },
  });

  const usedBytes = Number(agg._sum.sizeBytes || 0);
  const fileCount = Number(agg._count._all || 0);
  const limitBytes = PLANS[plan].limits.maxStorageMB * 1024 * 1024;
  const availableBytes = Math.max(0, limitBytes - usedBytes);
  const usagePercent =
    limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 1000) / 10) : 0;

  return {
    usedBytes,
    limitBytes,
    availableBytes,
    fileCount,
    usagePercent,
    backend: getStorageBackend(),
    bucket: getStorageBucketName(),
    planName: PLANS[plan].name,
  };
}
