import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { generateFullText, isLlmConfigured, LlmNotConfiguredError } from '@/lib/ai-providers';
import { checkQuota, recordUsage } from '@/lib/usage';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const documents = await prisma.document.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: 80,
  });

  return NextResponse.json({ documents, llmConfigured: isLlmConfigured() });
}

const CreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  docType: z
    .enum(['essay', 'article', 'report', 'letter', 'email', 'blog', 'summary', 'notes', 'research'])
    .default('essay'),
  language: z.string().default('en'),
  content: z.string().optional(),
  prompt: z.string().optional(),
  action: z.enum(['save', 'generate', 'grammar', 'rewrite', 'translate']).default('save'),
  targetLanguage: z.string().optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid document request.' }, { status: 400 });
  }

  const data = parsed.data;
  if (data.action === 'save') {
    const doc = await prisma.document.create({
      data: {
        userId: user.id,
        title: data.title,
        docType: data.docType,
        language: data.language,
        content: data.content || '',
      },
    });
    return NextResponse.json({ document: doc }, { status: 201 });
  }

  const quota = await checkQuota(user.id, user.plan, 'chat');
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 402 });
  }

  let promptText = '';
  if (data.action === 'generate') {
    promptText = `Write a polished, well-structured ${data.docType} titled "${data.title}".\nInstructions:\n${data.prompt || data.title}\nUse clear Markdown headings and paragraphs.`;
  } else if (data.action === 'grammar') {
    promptText = `Fix all grammar, spelling, punctuation, and clarity issues in the text below while preserving the author's meaning and structure. Return only the improved document:\n\n${data.content || ''}`;
  } else if (data.action === 'rewrite') {
    promptText = `Rewrite the text below to be sharper, clearer, and more engaging (${data.prompt || 'professional tone'}). Return only the rewritten document:\n\n${data.content || ''}`;
  } else {
    promptText = `Translate the following text accurately into ${data.targetLanguage || 'Spanish'}. Preserve formatting and headings:\n\n${data.content || ''}`;
  }

  try {
    const result = await generateFullText({
      eatherId: 'eather-smart',
      systemPrompt: 'You are an expert editor and professional writer for EATHER AI Document Studio.',
      userPrompt: promptText,
    });
    await recordUsage({
      userId: user.id,
      feature: 'document',
      modelId: result.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    });
    return NextResponse.json({ content: result.text });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: 'LLM_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Document generation failed.' },
      { status: 502 }
    );
  }
}

