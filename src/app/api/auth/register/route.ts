import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  generateNumericOtp,
  hashOtpCode,
  hashPassword,
} from '@/lib/security';
import {
  buildOtpEmailTemplate,
  EmailNotConfiguredError,
  sendEmail,
} from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const RegisterSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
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

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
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
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid registration data.' },
      { status: 400 }
    );
  }

  const { name, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.emailVerifiedAt) {
    return NextResponse.json(
      { error: 'An account with this email already exists. Please sign in.' },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(password);
  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: { name, passwordHash },
      })
    : await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          profile: { create: {} },
          subscription: { create: { plan: 'FREE', billingCycle: 'MONTHLY', status: 'ACTIVE' } },
        },
      });

  // Check resend cooldown on any active EMAIL_VERIFY code
  const activeOtp = await prisma.otpCode.findFirst({
    where: {
      email,
      purpose: 'EMAIL_VERIFY',
      consumedAt: null,
      resendAvailableAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });
  if (activeOtp) {
    const waitSec = Math.ceil((activeOtp.resendAvailableAt.getTime() - Date.now()) / 1000);
    return NextResponse.json(
      {
        error: `A verification code was just sent. Please wait ${waitSec}s before requesting another.`,
        resendInSeconds: waitSec,
      },
      { status: 429 }
    );
  }

  // Invalidate prior unused OTPs for this email & purpose
  await prisma.otpCode.updateMany({
    where: { email, purpose: 'EMAIL_VERIFY', consumedAt: null },
    data: { consumedAt: new Date() },
  });

  const code = generateNumericOtp(6);
  const codeHash = hashOtpCode(email, 'EMAIL_VERIFY', code);
  const now = Date.now();
  const expiresAt = new Date(now + 5 * 60 * 1000); // 5 minutes
  const resendAvailableAt = new Date(now + 60 * 1000); // 60 seconds

  const otpRecord = await prisma.otpCode.create({
    data: {
      userId: user.id,
      email,
      purpose: 'EMAIL_VERIFY',
      codeHash,
      expiresAt,
      resendAvailableAt,
      maxAttempts: 5,
    },
  });

  try {
    const tmpl = buildOtpEmailTemplate({
      code,
      purpose: 'EMAIL_VERIFY',
      recipientName: name,
    });
    await sendEmail({ to: email, ...tmpl });
  } catch (err) {
    // Delete unusable OTP if delivery failed so the user is never stuck
    await prisma.otpCode.delete({ where: { id: otpRecord.id } }).catch(() => {});
    if (err instanceof EmailNotConfiguredError) {
      return NextResponse.json(
        {
          error:
            'Your account was saved, but real email delivery is not configured yet. Configure RESEND_API_KEY (or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) and EMAIL_FROM in your server .env file, then click Resend Code.',
          code: 'EMAIL_NOT_CONFIGURED',
          requiresOtp: true,
          email,
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Failed to send verification email.',
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    requiresOtp: true,
    email,
    purpose: 'EMAIL_VERIFY',
    expiresInSeconds: 300,
    resendInSeconds: 60,
    message: 'A 6-digit verification code has been sent to your email address.',
  });
}

