import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getPlanPriceInr } from '@/lib/plans';

const OrderSchema = z.object({
  plan: z.enum(['PLUS', 'PRO', 'BUSINESS']),
  billingCycle: z.enum(['MONTHLY', 'YEARLY']),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || !process.env.RAZORPAY_WEBHOOK_SECRET) {
    return NextResponse.json(
      {
        error:
          'Razorpay is not configured on the server yet. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in .env.',
        code: 'PAYMENT_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = OrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid plan selection.' }, { status: 400 });
  }

  const amountPaise = getPlanPriceInr(parsed.data.plan, parsed.data.billingCycle) * 100;
  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: `eather_${user.id.slice(0, 8)}_${Date.now()}`,
      notes: {
        userId: user.id,
        plan: parsed.data.plan,
        billingCycle: parsed.data.billingCycle,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return NextResponse.json(
      { error: `Razorpay order creation failed: ${errText.slice(0, 200)}` },
      { status: 502 }
    );
  }

  const order = await res.json();
  await prisma.payment.create({
    data: {
      userId: user.id,
      plan: parsed.data.plan,
      billingCycle: parsed.data.billingCycle,
      amountCents: amountPaise,
      currency: 'INR',
      status: 'PENDING',
      provider: 'RAZORPAY',
      providerOrderId: order.id,
      description: `EATHER AI ${parsed.data.plan} (${parsed.data.billingCycle})`,
    },
  });

  return NextResponse.json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId,
  });
}

