import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { generateFullText, LlmNotConfiguredError } from '@/lib/ai-providers';
import { checkQuota, recordUsage } from '@/lib/usage';

const CodeSchema = z.object({
  action: z.enum(['generate', 'explain', 'debug', 'fix', 'format']),
  language: z.string().min(1).max(40).default('typescript'),
  prompt: z.string().max(4000).optional(),
  code: z.string().max(32_000).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const quota = await checkQuota(user.id, user.plan, 'chat');
  if (!quota.allowed) return NextResponse.json({ error: quota.reason }, { status: 402 });

  const body = await req.json().catch(() => null);
  const parsed = CodeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid code request.' }, { status: 400 });

  const { action, language, prompt, code } = parsed.data;
  const instructions: Record<string, string> = {
    generate: `Generate clean, production-ready ${language} code for:\n${prompt || ''}\nReturn a concise explanation followed by the code in a fenced \`\`\`${language} block.`,
    explain: `Explain the following ${language} code clearly: architecture, step-by-step behavior, edge cases, and complexity.\n\n\`\`\`${language}\n${code || ''}\n\`\`\``,
    debug: `Debug this ${language} code. Identify bugs, runtime issues, and security pitfalls, then provide a corrected version in a fenced \`\`\`${language} block.\nIssue/context: ${prompt || 'Find all issues'}\n\n\`\`\`${language}\n${code || ''}\n\`\`\``,
    fix: `Fix all errors in this ${language} code and output the clean working code in a fenced \`\`\`${language} block, plus a brief summary of what changed.\nError message / context: ${prompt || ''}\n\n\`\`\`${language}\n${code || ''}\n\`\`\``,
    format: `Format, clean up, and add concise type annotations/comments where helpful to this ${language} code. Return the result in a fenced \`\`\`${language} block.\n\n\`\`\`${language}\n${code || ''}\n\`\`\``,
  };

  try {
    const result = await generateFullText({
      eatherId: user.plan === 'PRO' || user.plan === 'BUSINESS' ? 'eather-pro' : 'eather-smart',
      systemPrompt: 'You are EATHER AI Coding Assistant, a senior staff software engineer.',
      userPrompt: instructions[action],
    });
    await recordUsage({
      userId: user.id,
      feature: 'code',
      modelId: result.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    });
    return NextResponse.json({ output: result.text });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: 'LLM_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Coding request failed.' },
      { status: 502 }
    );
  }
}

