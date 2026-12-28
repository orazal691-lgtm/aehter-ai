import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { safeEqualHex } from '@/lib/security';
import { normalizePlanId, type BillingCycle } from '@/lib/plans';

const VerifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Razorpay secret not configured.' }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const parsed = VerifySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid payment payload.' }, { status: 400 });

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (!safeEqualHex(expected, razorpay_signature)) {
    return NextResponse.json({ error: 'Payment signature verification failed.' }, { status: 400 });
  }

  const pendingPayment = await prisma.payment.findFirst({
    where: { providerOrderId: razorpay_order_id, userId: user.id },
  });
  if (!pendingPayment) {
    return NextResponse.json({ error: 'Order record not found.' }, { status: 404 });
  }

  const plan = normalizePlanId(pendingPayment.plan);
  const billingCycle: BillingCycle =
    pendingPayment.billingCycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
  const periodEnd = new Date(
    Date.now() + (billingCycle === 'YEARLY' ? 365 : 30) * 24 * 60 * 60 * 1000
  );

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: pendingPayment.id },
      data: { status: 'SUCCEEDED', providerPaymentId: razorpay_payment_id },
    }),
    prisma.subscription.upsert({
      where: { userId: user.id },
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
        userId: user.id,
        plan,
        billingCycle,
        status: 'ACTIVE',
        provider: 'RAZORPAY',
        currentPeriodStart: new Date(),
        currentPeriodEnd: periodEnd,
      },
    }),
    prisma.notification.create({
      data: {
        userId: user.id,
        type: 'billing',
        title: `${plan} Plan Activated`,
        body: `Your Razorpay payment was verified and ${plan} is now active.`,
        link: '/subscription',
      },
    }),
  ]);

  return NextResponse.json({ ok: true, plan });
}

