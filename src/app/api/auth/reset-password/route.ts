import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  generateNumericOtp,
  hashOtpCode,
  hashPassword,
  verifyOtpHash,
} from '@/lib/security';
import {
  buildOtpEmailTemplate,
  EmailNotConfiguredError,
  sendEmail,
} from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const RequestSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

// Request a password reset 6-digit OTP
export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`reset-req:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const { email } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return NextResponse.json({
      ok: true,
      email,
      resendInSeconds: 60,
      message: 'If an account matches that email, a 6-digit reset code has been sent.',
    });
  }

  await prisma.otpCode.updateMany({
    where: { email, purpose: 'PASSWORD_RESET', consumedAt: null },
    data: { consumedAt: new Date() },
  });

  const code = generateNumericOtp(6);
  const codeHash = hashOtpCode(email, 'PASSWORD_RESET', code);
  const now = Date.now();
  const otp = await prisma.otpCode.create({
    data: {
      userId: user.id,
      email,
      purpose: 'PASSWORD_RESET',
      codeHash,
      expiresAt: new Date(now + 5 * 60 * 1000),
      resendAvailableAt: new Date(now + 60 * 1000),
    },
  });

  try {
    const tmpl = buildOtpEmailTemplate({
      code,
      purpose: 'PASSWORD_RESET',
      recipientName: user.name,
    });
    await sendEmail({ to: email, ...tmpl });
  } catch (err) {
    await prisma.otpCode.delete({ where: { id: otp.id } }).catch(() => {});
    if (err instanceof EmailNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: 'EMAIL_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Failed to send reset email.' }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    email,
    expiresInSeconds: 300,
    resendInSeconds: 60,
    message: 'A 6-digit password reset code has been sent to your email.',
  });
}

const ConfirmSchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must include a letter')
      .regex(/\d/, 'Password must include a number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

// Confirm OTP and set new password, revoking all existing sessions
export async function PUT(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`reset-confirm:${ip}`, 12, 60_000);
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
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const parsed = ConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid reset request.' },
      { status: 400 }
    );
  }

  const { email, code, password } = parsed.data;
  const otp = await prisma.otpCode.findFirst({
    where: { email, purpose: 'PASSWORD_RESET', consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  if (!otp || otp.expiresAt < new Date() || otp.attempts >= otp.maxAttempts) {
    return NextResponse.json(
      { error: 'Reset code is invalid or expired. Request a new code.' },
      { status: 400 }
    );
  }

  if (!verifyOtpHash(email, 'PASSWORD_RESET', code, otp.codeHash)) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return NextResponse.json({ error: 'Incorrect reset code.' }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
  }

  const passwordHash = await hashPassword(password);
  await prisma.$transaction([
    prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } }),
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt || new Date() },
    }),
    prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.notification.create({
      data: {
        userId: user.id,
        type: 'security',
        title: 'Password changed',
        body: 'Your password was reset and previous active sessions were signed out.',
        link: '/settings',
      },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    message: 'Password updated successfully. You can now sign in with your new password.',
  });
}

