import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  generateNumericOtp,
  hashOtpCode,
  verifyOtpHash,
} from '@/lib/security';
import { attachSessionCookie, createSession } from '@/lib/auth';
import {
  buildOtpEmailTemplate,
  EmailNotConfiguredError,
  sendEmail,
} from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const VerifySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
  purpose: z.enum(['EMAIL_VERIFY', 'TWO_FACTOR']).default('EMAIL_VERIFY'),
  rememberMe: z.boolean().optional(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`verify-otp:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = VerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid verification input.' },
      { status: 400 }
    );
  }

  const { email, code, purpose, rememberMe } = parsed.data;
  const otp = await prisma.otpCode.findFirst({
    where: {
      email,
      purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!otp) {
    return NextResponse.json(
      { error: 'No active verification code found. Please request a new code.' },
      { status: 400 }
    );
  }

  if (otp.expiresAt < new Date()) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    });
    return NextResponse.json(
      { error: 'Verification code has expired. Please request a new 6-digit code.' },
      { status: 400 }
    );
  }

  if (otp.attempts >= otp.maxAttempts) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    });
    return NextResponse.json(
      { error: 'Maximum verification attempts exceeded. Please request a new code.' },
      { status: 429 }
    );
  }

  const valid = verifyOtpHash(email, purpose, code, otp.codeHash);
  if (!valid) {
    const updated = await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    const remaining = Math.max(0, updated.maxAttempts - updated.attempts);
    return NextResponse.json(
      {
        error:
          remaining > 0
            ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Maximum verification attempts reached. Please request a new code.',
      },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.otpCode.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    }),
    ...(purpose === 'EMAIL_VERIFY'
      ? [
          prisma.user.update({
            where: { id: user.id },
            data: { emailVerifiedAt: new Date() },
          }),
          prisma.notification.create({
            data: {
              userId: user.id,
              type: 'system',
              title: 'Welcome to EATHER AI',
              body: 'Your email has been verified. Explore chat, studios, and custom assistants.',
              link: '/explore',
            },
          }),
        ]
      : []),
  ]);

  const { rawToken, maxAgeSec } = await createSession({
    userId: user.id,
    rememberMe: Boolean(rememberMe),
    userAgent: req.headers.get('user-agent'),
    ipAddress: ip,
  });

  const res = NextResponse.json({
    ok: true,
    user: { id: user.id, email: user.email, name: user.name },
  });
  attachSessionCookie(res, rawToken, maxAgeSec);
  return res;
}

const ResendSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  purpose: z.enum(['EMAIL_VERIFY', 'PASSWORD_RESET', 'TWO_FACTOR']).default('EMAIL_VERIFY'),
});

export async function PUT(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`resend-otp:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Please wait ${rl.retryAfterSeconds}s before trying again.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const parsed = ResendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid email is required.' }, { status: 400 });
  }

  const { email, purpose } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    // Avoid user enumeration for password resets
    return NextResponse.json({
      ok: true,
      resendInSeconds: 60,
      message: 'If an account exists for that email, a new verification code has been sent.',
    });
  }

  const latest = await prisma.otpCode.findFirst({
    where: { email, purpose, consumedAt: null, resendAvailableAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  if (latest) {
    const wait = Math.ceil((latest.resendAvailableAt.getTime() - Date.now()) / 1000);
    return NextResponse.json(
      { error: `Please wait ${wait}s before resending.`, resendInSeconds: wait },
      { status: 429 }
    );
  }

  await prisma.otpCode.updateMany({
    where: { email, purpose, consumedAt: null },
    data: { consumedAt: new Date() },
  });

  const code = generateNumericOtp(6);
  const codeHash = hashOtpCode(email, purpose, code);
  const now = Date.now();
  const otp = await prisma.otpCode.create({
    data: {
      userId: user.id,
      email,
      purpose,
      codeHash,
      expiresAt: new Date(now + 5 * 60 * 1000),
      resendAvailableAt: new Date(now + 60 * 1000),
      maxAttempts: 5,
    },
  });

  try {
    const tmpl = buildOtpEmailTemplate({ code, purpose, recipientName: user.name });
    await sendEmail({ to: email, ...tmpl });
  } catch (err) {
    await prisma.otpCode.delete({ where: { id: otp.id } }).catch(() => {});
    if (err instanceof EmailNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: 'EMAIL_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to deliver verification code.' },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    expiresInSeconds: 300,
    resendInSeconds: 60,
    message: 'A fresh 6-digit verification code has been sent.',
  });
}

