import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { generateFullText, isLlmConfigured, LlmNotConfiguredError } from '@/lib/ai-providers';
import { checkQuota, recordUsage } from '@/lib/usage';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const items = await prisma.learningItem.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return NextResponse.json({ items, llmConfigured: isLlmConfigured() });
}

const LearningSchema = z.object({
  kind: z.enum(['quiz', 'flashcards', 'notes', 'vocab', 'explain']),
  subject: z.string().trim().min(1).max(60),
  topic: z.string().trim().min(2).max(1500),
  level: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
  count: z.number().int().min(3).max(12).default(5),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const quota = await checkQuota(user.id, user.plan, 'chat');
  if (!quota.allowed) return NextResponse.json({ error: quota.reason }, { status: 402 });

  const body = await req.json().catch(() => null);
  const parsed = LearningSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid learning request.' }, { status: 400 });
  }

  const { kind, subject, topic, level, count } = parsed.data;
  let prompt = '';
  if (kind === 'quiz') {
    prompt = `Create a ${count}-question multiple-choice quiz for ${subject} (${level}) on: ${topic}. Return ONLY strict JSON: {"questions":[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}]}`;
  } else if (kind === 'flashcards') {
    prompt = `Create ${count} study flashcards for ${subject} (${level}) on: ${topic}. Return ONLY strict JSON: {"cards":[{"front":"...","back":"...","hint":"..."}]}`;
  } else if (kind === 'vocab') {
    prompt = `Build a ${count}-item vocabulary deck for ${subject} (${level}) on: ${topic}. Return ONLY strict JSON: {"cards":[{"front":"Word/Term","back":"Definition & example sentence","hint":"Pronunciation or root"}]}`;
  } else if (kind === 'notes') {
    prompt = `Write clear, comprehensive study notes for ${subject} (${level}) on: ${topic}. Include key concepts, formulas (in LaTeX if math/science), examples, and quick revision checklist.`;
  } else {
    prompt = `Provide a clear step-by-step tutoring explanation for ${subject} (${level}) on: ${topic}. Break down each step simply, include examples, and verify calculations using LaTeX math if needed.`;
  }

  try {
    const result = await generateFullText({
      eatherId: 'eather-smart',
      systemPrompt:
        'You are EATHER AI Learning Assistant, a patient, accurate tutor. For JSON tasks output only valid JSON without markdown fences.',
      userPrompt: prompt,
    });

    let payload: unknown = { markdown: result.text };
    if (kind === 'quiz' || kind === 'flashcards' || kind === 'vocab') {
      const m = result.text.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('Model did not return valid interactive JSON.');
      payload = JSON.parse(m[0]);
    }

    const item = await prisma.learningItem.create({
      data: {
        userId: user.id,
        kind,
        subject,
        title: topic.slice(0, 120),
        payloadJson: JSON.stringify(payload),
      },
    });

    await recordUsage({
      userId: user.id,
      feature: 'learning',
      modelId: result.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    });

    return NextResponse.json({ item, payload }, { status: 201 });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: 'LLM_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Learning generation failed.' },
      { status: 502 }
    );
  }
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
  const existing = await prisma.learningItem.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  await prisma.learningItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

