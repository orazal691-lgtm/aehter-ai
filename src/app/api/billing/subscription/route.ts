import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { PLANS } from '@/lib/plans';
import { getDateKey, getMonthKey } from '@/lib/utils';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const dateKey = getDateKey();
  const monthKey = getMonthKey();
  const todayStart = new Date(`${dateKey}T00:00:00.000Z`);

  const [subscription, payments, dailyMsgs, monthlyMsgs, dailyUploads, dailyImages, dailyVideos, monthlyPpts, assistantsCount] =
    await Promise.all([
      prisma.subscription.findUnique({ where: { userId: user.id } }),
      prisma.payment.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.usageRecord.aggregate({
        where: { userId: user.id, dateKey, feature: { in: ['chat', 'code', 'research', 'pdf', 'learning', 'voice'] } },
        _sum: { units: true },
      }),
      prisma.usageRecord.aggregate({
        where: { userId: user.id, monthKey, feature: { in: ['chat', 'code', 'research', 'pdf', 'learning', 'voice'] } },
        _sum: { units: true, tokensIn: true, tokensOut: true },
      }),
      prisma.uploadedFile.count({ where: { userId: user.id, createdAt: { gte: todayStart } } }),
      prisma.usageRecord.aggregate({
        where: { userId: user.id, dateKey, feature: 'image' },
        _sum: { units: true },
      }),
      prisma.usageRecord.aggregate({
        where: { userId: user.id, dateKey, feature: 'video' },
        _sum: { units: true },
      }),
      prisma.usageRecord.aggregate({
        where: { userId: user.id, monthKey, feature: 'presentation' },
        _sum: { units: true },
      }),
      prisma.customAssistant.count({ where: { userId: user.id } }),
    ]);

  return NextResponse.json({
    subscription,
    planDefinition: PLANS[user.plan],
    payments,
    usage: {
      dailyMessages: dailyMsgs._sum.units || 0,
      monthlyMessages: monthlyMsgs._sum.units || 0,
      monthlyTokens: (monthlyMsgs._sum.tokensIn || 0) + (monthlyMsgs._sum.tokensOut || 0),
      dailyUploads,
      dailyImages: dailyImages._sum.units || 0,
      dailyVideos: dailyVideos._sum.units || 0,
      monthlyPresentations: monthlyPpts._sum.units || 0,
      assistantsCount,
    },
    providers: {
      stripe: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
      razorpay: Boolean(
        process.env.RAZORPAY_KEY_ID &&
          process.env.RAZORPAY_KEY_SECRET &&
          process.env.RAZORPAY_WEBHOOK_SECRET
      ),
    },
  });
}

// Cancel paid subscription or downgrade to FREE only.
// Paid plan activation NEVER happens here — only through verified Stripe/Razorpay webhooks.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === 'cancel') {
    const sub = await prisma.subscription.findUnique({ where: { userId: user.id } });
    if (!sub || sub.plan === 'FREE') {
      return NextResponse.json({ error: 'You are currently on the Free plan.' }, { status: 400 });
    }
    const updated = await prisma.subscription.update({
      where: { userId: user.id },
      data: { cancelAtPeriodEnd: true, status: 'CANCELED' },
    });
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: 'billing',
        title: 'Subscription cancellation scheduled',
        body: 'Your plan will revert to Free at the end of the current billing period.',
        link: '/subscription',
      },
    });
    return NextResponse.json({ subscription: updated });
  }

  if (body.action === 'downgrade_free') {
    const updated = await prisma.subscription.upsert({
      where: { userId: user.id },
      update: { plan: 'FREE', status: 'ACTIVE', cancelAtPeriodEnd: false, currentPeriodEnd: null },
      create: { userId: user.id, plan: 'FREE', status: 'ACTIVE' },
    });
    return NextResponse.json({ subscription: updated });
  }

  return NextResponse.json(
    { error: 'Paid plans can only be activated through verified Stripe or Razorpay payment checkout.' },
    { status: 400 }
  );
}

