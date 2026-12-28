import { NextResponse } from 'next/server';
import { z } from 'zod';
import Stripe from 'stripe';
import { getCurrentUser } from '@/lib/auth';
import { getAppUrl } from '@/lib/utils';

const CheckoutSchema = z.object({
  plan: z.enum(['PLUS', 'PRO', 'BUSINESS']),
  billingCycle: z.enum(['MONTHLY', 'YEARLY']),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      {
        error:
          'Stripe payments are not configured on the server yet. Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, and STRIPE_PRICE_* IDs in .env.',
        code: 'PAYMENT_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CheckoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid plan selection.' }, { status: 400 });
  }

  const priceEnvKey = `STRIPE_PRICE_${parsed.data.plan}_${parsed.data.billingCycle}`;
  const priceId = process.env[priceEnvKey];
  if (!priceId) {
    return NextResponse.json(
      {
        error: `Missing ${priceEnvKey} environment variable. Configure your Stripe Price ID for ${parsed.data.plan} (${parsed.data.billingCycle}).`,
        code: 'PRICE_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const appUrl = getAppUrl();

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer_email: user.email,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${appUrl}/subscription?status=success`,
    cancel_url: `${appUrl}/subscription?status=canceled`,
    metadata: {
      userId: user.id,
      plan: parsed.data.plan,
      billingCycle: parsed.data.billingCycle,
    },
  });

  return NextResponse.json({ checkoutUrl: session.url, sessionId: session.id });
}

