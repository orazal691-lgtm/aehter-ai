import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  generateNumericOtp,
  hashOtpCode,
  verifyPassword,
} from '@/lib/security';
import { attachSessionCookie, createSession } from '@/lib/auth';
import {
  buildOtpEmailTemplate,
  EmailNotConfiguredError,
  sendEmail,
} from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many sign-in attempts. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid credentials.' },
      { status: 400 }
    );
  }

  const { email, password, rememberMe } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) {
    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 401 }
    );
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 401 }
    );
  }

  if (!user.emailVerifiedAt) {
    return NextResponse.json(
      {
        error: 'Please verify your email address before signing in.',
        requiresOtp: true,
        purpose: 'EMAIL_VERIFY',
        email,
      },
      { status: 403 }
    );
  }

  // Optional 2-step email OTP verification
  if (user.twoFactorEnabled) {
    await prisma.otpCode.updateMany({
      where: { email, purpose: 'TWO_FACTOR', consumedAt: null },
      data: { consumedAt: new Date() },
    });
    const code = generateNumericOtp(6);
    const codeHash = hashOtpCode(email, 'TWO_FACTOR', code);
    const now = Date.now();
    const otp = await prisma.otpCode.create({
      data: {
        userId: user.id,
        email,
        purpose: 'TWO_FACTOR',
        codeHash,
        expiresAt: new Date(now + 5 * 60 * 1000),
        resendAvailableAt: new Date(now + 60 * 1000),
      },
    });
    try {
      const tmpl = buildOtpEmailTemplate({
        code,
        purpose: 'TWO_FACTOR',
        recipientName: user.name,
      });
      await sendEmail({ to: email, ...tmpl });
    } catch (err) {
      await prisma.otpCode.delete({ where: { id: otp.id } }).catch(() => {});
      if (err instanceof EmailNotConfiguredError) {
        return NextResponse.json(
          { error: err.message, code: 'EMAIL_NOT_CONFIGURED' },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: 'Could not send two-step verification code.' },
        { status: 502 }
      );
    }
    return NextResponse.json({
      ok: true,
      requiresOtp: true,
      purpose: 'TWO_FACTOR',
      email,
      rememberMe: Boolean(rememberMe),
      expiresInSeconds: 300,
      resendInSeconds: 60,
      message: 'A two-step verification code has been sent to your email.',
    });
  }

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

