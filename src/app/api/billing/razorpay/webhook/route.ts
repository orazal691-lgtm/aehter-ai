import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { normalizePlanId, type BillingCycle } from '@/lib/plans';
import { safeEqualHex } from '@/lib/security';

export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Razorpay webhook not configured.' }, { status: 503 });
  }

  const sig = req.headers.get('x-razorpay-signature') || '';
  const rawBody = await req.text();
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  if (!sig || !safeEqualHex(expected, sig)) {
    return NextResponse.json({ error: 'Invalid Razorpay webhook signature.' }, { status: 400 });
  }

  const payload = JSON.parse(rawBody) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          notes?: { userId?: string; plan?: string; billingCycle?: string };
        };
      };
    };
  };

  if (payload.event === 'payment.captured') {
    const entity = payload.payload?.payment?.entity;
    const userId = entity?.notes?.userId;
    const plan = normalizePlanId(entity?.notes?.plan);
    const billingCycle: BillingCycle =
      entity?.notes?.billingCycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY';

    if (entity?.id && userId && plan !== 'FREE') {
      const periodEnd = new Date(
        Date.now() + (billingCycle === 'YEARLY' ? 365 : 30) * 24 * 60 * 60 * 1000
      );
      await prisma.$transaction([
        prisma.subscription.upsert({
          where: { userId },
          update: {
            plan,
            billingCycle,
            status: 'ACTIVE',
            provider: 'RAZORPAY',
            currentPeriodStart: new Date(),
            currentPeriodEnd: periodEnd,
            cancelAtPeriodEnd: false,
          },
          create: {
            userId,
            plan,
            billingCycle,
            status: 'ACTIVE',
            provider: 'RAZORPAY',
            currentPeriodStart: new Date(),
            currentPeriodEnd: periodEnd,
          },
        }),
        prisma.payment.upsert({
          where: { providerPaymentId: entity.id },
          update: { status: 'SUCCEEDED' },
          create: {
            userId,
            plan,
            billingCycle,
            amountCents: entity.amount || 0,
            currency: (entity.currency || 'INR').toUpperCase(),
            status: 'SUCCEEDED',
            provider: 'RAZORPAY',
            providerPaymentId: entity.id,
            providerOrderId: entity.order_id,
            description: `EATHER AI ${plan} (${billingCycle})`,
          },
        }),
      ]);
    }
  }

  return NextResponse.json({ ok: true });
}

