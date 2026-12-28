'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CreditCard,
  Check,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  Receipt,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useApp } from '@/components/AppProvider';
import { PLANS, PLAN_ORDER, type BillingCycle, type PlanId } from '@/lib/plans';
import { formatCurrency } from '@/lib/utils';

interface SubState {
  plan: PlanId;
  billingCycle: BillingCycle;
  status: string;
  provider: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

interface PaymentRow {
  id: string;
  plan: string;
  billingCycle: string;
  amountCents: number;
  currency: string;
  status: string;
  provider: string;
  description: string | null;
  createdAt: string;
}

function SubscriptionContent() {
  const params = useSearchParams();
  const { user, refreshUser, toast } = useApp();
  const [cycle, setCycle] = useState<BillingCycle>('MONTHLY');
  const [subscription, setSubscription] = useState<SubState | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [usage, setUsage] = useState<{
    dailyMessages: number;
    monthlyMessages: number;
    dailyUploads: number;
    dailyImages: number;
    dailyVideos: number;
  } | null>(null);
  const [providers, setProviders] = useState({ stripe: false, razorpay: false });
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const loadBilling = useCallback(async () => {
    if (!user) return;
    const res = await fetch('/api/billing/subscription');
    if (res.ok) {
      const d = await res.json();
      setSubscription(d.subscription);
      setPayments(d.payments || []);
      setUsage(d.usage);
      setProviders(d.providers || { stripe: false, razorpay: false });
    }
  }, [user]);

  useEffect(() => {
    loadBilling();
    if (params.get('status') === 'success') {
      toast('Checkout completed! Plan activates once webhook verifies payment.', 'info');
    } else if (params.get('status') === 'canceled') {
      toast('Checkout canceled.', 'info');
    }
  }, [loadBilling, params, toast]);

  const startStripe = async (plan: PlanId) => {
    setBusyPlan(`stripe-${plan}`);
    try {
      const res = await fetch('/api/billing/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, billingCycle: cycle }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Stripe checkout unavailable', 'error');
        return;
      }
      if (d.checkoutUrl) window.location.href = d.checkoutUrl;
    } finally {
      setBusyPlan(null);
    }
  };

  const startRazorpay = async (plan: PlanId) => {
    setBusyPlan(`rzp-${plan}`);
    try {
      const res = await fetch('/api/billing/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, billingCycle: cycle }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast(d.error || 'Razorpay checkout unavailable', 'error');
        return;
      }
      toast(
        `Razorpay Order ${d.orderId} created (${d.currency} ${d.amount / 100}). Complete payment via Razorpay Checkout JS or webhook to activate.`,
        'info'
      );
      loadBilling();
    } finally {
      setBusyPlan(null);
    }
  };

  const cancelSub = async () => {
    const res = await fetch('/api/billing/subscription', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel' }),
    });
    const d = await res.json();
    if (res.ok) {
      toast('Cancellation scheduled at period end.', 'info');
      loadBilling();
      refreshUser();
    } else {
      toast(d.error || 'Unable to cancel', 'error');
    }
  };

  const currentPlan = user?.plan || 'FREE';
  const limits = PLANS[currentPlan].limits;

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-emerald-400 font-semibold">
              <CreditCard className="h-4 w-4" /> Subscriptions &amp; Billing
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1">
              Choose Your <span className="text-gradient-eather">EATHER AI</span> Plan
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Server-enforced limits. Paid plans activate strictly after verified Stripe or Razorpay webhook confirmation.
            </p>
          </div>

          <div className="liquid-glass rounded-2xl p-1 inline-flex items-center gap-1">
            {(['MONTHLY', 'YEARLY'] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCycle(c)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                  cycle === c
                    ? 'btn-eather'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {c === 'MONTHLY' ? 'Monthly' : 'Yearly (Save 20%)'}
              </button>
            ))}
          </div>
        </div>

        {!providers.stripe && !providers.razorpay && (
          <div className="rounded-2xl p-4 bg-amber-500/10 border border-amber-400/35 text-xs flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-amber-300">Payment provider setup required</div>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Configure <code className="font-mono text-amber-200">STRIPE_SECRET_KEY</code> + <code className="font-mono text-amber-200">STRIPE_WEBHOOK_SECRET</code> (and <code className="font-mono text-amber-200">STRIPE_PRICE_*</code>) or <code className="font-mono text-amber-200">RAZORPAY_KEY_ID</code> + <code className="font-mono text-amber-200">RAZORPAY_KEY_SECRET</code> in your server <code className="font-mono">.env</code>. Clicking a plan never unlocks paid features without verified payment.
              </p>
            </div>
          </div>
        )}

        {/* Current Plan & Usage Summary */}
        {user && usage && (
          <div className="liquid-glass rounded-3xl p-5 grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-center">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-cyan-400 font-semibold">Current Plan</div>
              <div className="font-display text-2xl font-bold">{PLANS[currentPlan].name}</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {subscription?.cancelAtPeriodEnd
                  ? 'Cancels at period end'
                  : subscription?.currentPeriodEnd
                  ? `Renews ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`
                  : 'Active'}
              </div>
            </div>
            {[
              { label: 'Daily Messages', val: usage.dailyMessages, max: limits.dailyMessages },
              { label: 'Monthly Messages', val: usage.monthlyMessages, max: limits.monthlyMessages },
              { label: 'Daily Uploads', val: usage.dailyUploads, max: limits.dailyUploads },
              { label: 'Daily Images', val: usage.dailyImages, max: limits.dailyImages },
            ].map((m) => (
              <div key={m.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--text-muted)]">{m.label}</span>
                  <span className="font-mono font-semibold">
                    {m.val}/{m.max}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 to-cyan-400"
                    style={{ width: `${m.max > 0 ? Math.min(100, (m.val / m.max) * 100) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Plan Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PLAN_ORDER.map((id) => {
            const p = PLANS[id];
            const isCurrent = currentPlan === id;
            const priceCents = cycle === 'YEARLY' ? Math.round(p.yearlyPriceCents / 12) : p.monthlyPriceCents;
            const priceInr = cycle === 'YEARLY' ? Math.round(p.yearlyPriceInr / 12) : p.monthlyPriceInr;

            return (
              <div
                key={id}
                className={`rounded-3xl p-6 flex flex-col gap-5 ${
                  p.popular ? 'liquid-glow-border' : 'liquid-glass'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-xl">{p.name}</h2>
                    {p.popular && (
                      <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-600 to-cyan-500 text-white">
                        Most Popular
                      </span>
                    )}
                    {isCurrent && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">{p.tagline}</p>
                  <div className="mt-4">
                    <div className="flex items-baseline gap-1">
                      <span className="font-display text-3xl font-bold">{formatCurrency(priceCents)}</span>
                      <span className="text-xs text-[var(--text-muted)]">/ mo</span>
                    </div>
                    {id !== 'FREE' && (
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        or ₹{priceInr.toLocaleString('en-IN')}/mo via Razorpay
                        {cycle === 'YEARLY' && ` • billed yearly`}
                      </div>
                    )}
                  </div>
                </div>

                <ul className="space-y-2 text-xs text-[var(--text-secondary)] flex-1">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {id === 'FREE' ? (
                  <button disabled className="btn-glass rounded-xl py-2.5 text-xs font-semibold opacity-70">
                    {isCurrent ? 'Current Free Plan' : 'Included Base Plan'}
                  </button>
                ) : isCurrent ? (
                  <button
                    onClick={cancelSub}
                    disabled={subscription?.cancelAtPeriodEnd}
                    className="btn-glass rounded-xl py-2.5 text-xs font-semibold text-rose-300"
                  >
                    {subscription?.cancelAtPeriodEnd ? 'Cancellation Scheduled' : 'Cancel Subscription'}
                  </button>
                ) : (
                  <div className="space-y-2">
                    <button
                      disabled={Boolean(busyPlan) || !user}
                      onClick={() => startStripe(id)}
                      className="btn-eather w-full rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {busyPlan === `stripe-${id}` && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Upgrade with Stripe
                    </button>
                    <button
                      disabled={Boolean(busyPlan) || !user}
                      onClick={() => startRazorpay(id)}
                      className="btn-glass w-full rounded-xl py-2 text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {busyPlan === `rzp-${id}` && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Pay with Razorpay (INR)
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Billing History */}
        <div className="liquid-glass rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Receipt className="h-5 w-5 text-cyan-400" /> Billing History
            </h2>
            <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Webhook Verified
            </span>
          </div>
          {payments.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">No billing records yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[var(--border-glass)] text-[var(--text-muted)]">
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Plan</th>
                    <th className="py-2.5 pr-4">Provider</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((pay) => (
                    <tr key={pay.id} className="border-b border-[var(--border-glass)]/50">
                      <td className="py-3 pr-4">{new Date(pay.createdAt).toLocaleDateString()}</td>
                      <td className="py-3 pr-4 font-semibold">{pay.plan} ({pay.billingCycle})</td>
                      <td className="py-3 pr-4">{pay.provider}</td>
                      <td className="py-3 pr-4 font-mono">{formatCurrency(pay.amountCents, pay.currency)}</td>
                      <td className="py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            pay.status === 'SUCCEEDED'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : pay.status === 'PENDING'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {pay.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default function SubscriptionPage() {
  return (
    <Suspense fallback={<div className="p-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-cyan-400" /></div>}>
      <SubscriptionContent />
    </Suspense>
  );
}

