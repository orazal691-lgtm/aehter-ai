import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { prisma } from '@/lib/prisma';
import { getPlanPriceCents, normalizePlanId, type BillingCycle } from '@/lib/plans';

export async function POST(req: Request) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Stripe webhook not configured.' }, { status: 503 });
  }

  const sig = req.headers.get('stripe-signature');
  if (!sig) return NextResponse.json({ error: 'Missing signature.' }, { status: 400 });

  const rawBody = await req.text();
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return NextResponse.json(
      { error: `Webhook signature verification failed: ${(err as Error).message}` },
      { status: 400 }
    );
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.userId;
    const plan = normalizePlanId(session.metadata?.plan);
    const billingCycle: BillingCycle =
      session.metadata?.billingCycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY';

    if (userId && plan !== 'FREE') {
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
            provider: 'STRIPE',
            providerCustomerId: String(session.customer || ''),
            providerSubscriptionId: String(session.subscription || ''),
            currentPeriodStart: new Date(),
            currentPeriodEnd: periodEnd,
            cancelAtPeriodEnd: false,
          },
          create: {
            userId,
            plan,
            billingCycle,
            status: 'ACTIVE',
            provider: 'STRIPE',
            providerCustomerId: String(session.customer || ''),
            providerSubscriptionId: String(session.subscription || ''),
            currentPeriodStart: new Date(),
            currentPeriodEnd: periodEnd,
          },
        }),
        prisma.payment.upsert({
          where: { providerPaymentId: session.id },
          update: { status: 'SUCCEEDED' },
          create: {
            userId,
            plan,
            billingCycle,
            amountCents: session.amount_total ?? getPlanPriceCents(plan, billingCycle),
            currency: (session.currency || 'usd').toUpperCase(),
            status: 'SUCCEEDED',
            provider: 'STRIPE',
            providerPaymentId: session.id,
            description: `EATHER AI ${plan} (${billingCycle})`,
          },
        }),
        prisma.notification.create({
          data: {
            userId,
            type: 'billing',
            title: `${plan} Plan Activated`,
            body: `Your Stripe payment was verified and your ${plan} (${billingCycle.toLowerCase()}) subscription is now active.`,
            link: '/subscription',
          },
        }),
      ]);
    }
  }

  if (event.type === 'customer.subscription.deleted') {
    const sub = event.data.object as Stripe.Subscription;
    await prisma.subscription.updateMany({
      where: { providerSubscriptionId: sub.id },
      data: { plan: 'FREE', status: 'EXPIRED', cancelAtPeriodEnd: false },
    });
  }

  return NextResponse.json({ received: true });
}

