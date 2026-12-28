import nodemailer from 'nodemailer';

export class EmailNotConfiguredError extends Error {
  code = 'EMAIL_NOT_CONFIGURED';
  constructor() {
    super(
      'Email delivery is not configured on the server. Set RESEND_API_KEY (or SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) and EMAIL_FROM in your server environment variables.'
    );
  }
}

export function isEmailConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  const hasSmtp = Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
  return hasResend || hasSmtp;
}

export function getEmailProviderName(): 'resend' | 'smtp' | null {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return 'smtp';
  }
  return null;
}

interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(input: SendEmailInput): Promise<void> {
  const from = process.env.EMAIL_FROM || 'EATHER AI <no-reply@eather.ai>';

  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Email provider rejected message (${res.status}): ${errText.slice(0, 200)}`);
    }
    return;
  }

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    return;
  }

  throw new EmailNotConfiguredError();
}

export function buildOtpEmailTemplate(params: {
  code: string;
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET' | 'TWO_FACTOR';
  recipientName?: string;
}): { subject: string; html: string; text: string } {
  const headingMap = {
    EMAIL_VERIFY: 'Verify your EATHER AI account',
    PASSWORD_RESET: 'Reset your EATHER AI password',
    TWO_FACTOR: 'Your two-step sign-in code',
  };
  const bodyMap = {
    EMAIL_VERIFY:
      'Use the 6-digit verification code below to verify your email address and activate your EATHER AI workspace.',
    PASSWORD_RESET:
      'Use the 6-digit code below to reset your password. If you did not request this, you can safely ignore this email.',
    TWO_FACTOR:
      'Use the 6-digit verification code below to complete signing into your EATHER AI account.',
  };

  const subject = 'EATHER AI – Your Verification Code';
  const greeting = params.recipientName ? `Hi ${params.recipientName},` : 'Hello,';
  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:32px;background:#050510;font-family:Inter,system-ui,-apple-system,sans-serif;color:#e2e8f0;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:linear-gradient(145deg,#10112a,#090a1a);border:1px solid rgba(139,92,246,0.35);border-radius:20px;padding:32px;">
      <tr>
        <td>
          <div style="font-size:20px;font-weight:700;letter-spacing:0.1em;color:#ffffff;margin-bottom:4px;">EATHER AI</div>
          <div style="font-size:12px;color:#22d3ee;margin-bottom:24px;">Intelligence Beyond Limits.</div>
          <h1 style="font-size:22px;color:#ffffff;margin:0 0 12px;">${headingMap[params.purpose]}</h1>
          <p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0 0 16px;">${greeting}</p>
          <p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0 0 24px;">${bodyMap[params.purpose]}</p>
          <div style="background:rgba(139,92,246,0.14);border:1px solid rgba(34,211,238,0.45);border-radius:14px;padding:18px;text-align:center;margin-bottom:24px;">
            <span style="font-family:monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:#ffffff;">${params.code}</span>
          </div>
          <p style="font-size:12px;color:#94a3b8;line-height:1.5;margin:0;">
            This code expires in <strong>5 minutes</strong> and can only be used once. Never share this code with anyone.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  const text = `${greeting}\n\n${bodyMap[params.purpose]}\n\nVerification Code: ${params.code}\n\nThis code expires in 5 minutes.\n\nEATHER AI – Intelligence Beyond Limits.`;
  return { subject, html, text };
}

export function buildInviteEmailTemplate(params: {
  teamName: string;
  inviterName: string;
  inviteUrl: string;
  role: string;
}) {
  const subject = `EATHER AI – You're invited to join ${params.teamName}`;
  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:32px;background:#050510;font-family:Inter,system-ui,-apple-system,sans-serif;color:#e2e8f0;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:linear-gradient(145deg,#10112a,#090a1a);border:1px solid rgba(139,92,246,0.35);border-radius:20px;padding:32px;">
      <tr>
        <td>
          <div style="font-size:20px;font-weight:700;letter-spacing:0.1em;color:#ffffff;margin-bottom:4px;">EATHER AI</div>
          <div style="font-size:12px;color:#22d3ee;margin-bottom:24px;">Intelligence Beyond Limits.</div>
          <h1 style="font-size:21px;color:#ffffff;margin:0 0 12px;">Join ${params.teamName}</h1>
          <p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0 0 24px;">
            <strong>${params.inviterName}</strong> invited you to collaborate in their EATHER AI workspace as <strong>${params.role}</strong>.
          </p>
          <a href="${params.inviteUrl}" style="display:inline-block;padding:12px 24px;background:linear-gradient(90deg,#8b5cf6,#3b82f6,#06b6d4);color:#ffffff;text-decoration:none;font-weight:600;border-radius:12px;">Accept Invitation</a>
          <p style="font-size:12px;color:#94a3b8;margin-top:24px;">Or copy this link: ${params.inviteUrl}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  const text = `${params.inviterName} invited you to join ${params.teamName} on EATHER AI as ${params.role}.\n\nAccept invitation: ${params.inviteUrl}`;
  return { subject, html, text };
}

