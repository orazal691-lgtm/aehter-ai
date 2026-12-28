import { NextResponse } from 'next/server';
import { z } from 'zod';
import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { generateFullText, isLlmConfigured, LlmNotConfiguredError } from '@/lib/ai-providers';
import { checkQuota, recordUsage } from '@/lib/usage';
import type { SlideData } from '@/lib/exporters';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const presentations = await prisma.presentation.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: 60,
  });

  return NextResponse.json({
    presentations,
    llmConfigured: isLlmConfigured(),
  });
}

const CreateSchema = z.object({
  prompt: z.string().trim().min(1).max(4000).optional(),
  title: z.string().trim().max(160).optional(),
  subtitle: z.string().trim().max(240).optional(),
  theme: z.enum(['nebula', 'aurora', 'obsidian', 'glacial', 'solar']).default('nebula'),
  template: z.string().default('modern'),
  slideCount: z.number().int().min(3).max(15).default(6),
  sourceFileId: z.string().optional().nullable(),
  manual: z.boolean().optional(),
  slides: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        subtitle: z.string().optional(),
        bullets: z.array(z.string()),
        notes: z.string().optional(),
      })
    )
    .optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const quota = await checkQuota(user.id, user.plan, 'presentation');
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 402 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid presentation input.' }, { status: 400 });
  }

  const data = parsed.data;
  if (data.manual) {
    const slides: SlideData[] =
      data.slides && data.slides.length > 0
        ? data.slides
        : [
            {
              id: crypto.randomUUID(),
              title: 'Overview',
              subtitle: 'Key context',
              bullets: ['Add your first talking point', 'Add supporting insight', 'Highlight the desired outcome'],
              notes: '',
            },
          ];
    const pres = await prisma.presentation.create({
      data: {
        userId: user.id,
        title: data.title || 'Untitled Presentation',
        subtitle: data.subtitle || 'Created in EATHER AI Presentation Maker',
        theme: data.theme,
        template: data.template,
        slidesJson: JSON.stringify(slides),
      },
    });
    return NextResponse.json({ presentation: pres }, { status: 201 });
  }

  let sourceText = '';
  if (data.sourceFileId) {
    const f = await prisma.uploadedFile.findFirst({
      where: { id: data.sourceFileId, userId: user.id },
    });
    if (f?.extractedText) sourceText = f.extractedText.slice(0, 16_000);
  }

  const userPrompt = [
    `Create a ${data.slideCount}-slide presentation deck.`,
    `Topic / instructions: ${data.prompt || data.title || 'Overview'}`,
    `Template style: ${data.template}`,
    sourceText ? `Source document content:\n${sourceText}` : '',
    'Return ONLY strict valid JSON with this exact schema (no markdown fences):',
    '{"title":"Deck Title","subtitle":"Deck Subtitle","slides":[{"title":"Slide Title","subtitle":"Optional eyebrow","bullets":["Point 1","Point 2","Point 3","Point 4"],"notes":"Speaker notes"}]}',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const result = await generateFullText({
      eatherId: 'eather-smart',
      systemPrompt:
        'You are an executive presentation designer. Output strictly valid JSON matching the requested schema.',
      userPrompt,
    });

    const jsonMatch = result.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Model did not return valid presentation JSON.');
    const deck = JSON.parse(jsonMatch[0]) as {
      title?: string;
      subtitle?: string;
      slides?: Array<{ title: string; subtitle?: string; bullets: string[]; notes?: string }>;
    };

    const slides: SlideData[] = (deck.slides || []).map((s) => ({
      id: crypto.randomUUID(),
      title: s.title || 'Slide',
      subtitle: s.subtitle || '',
      bullets: Array.isArray(s.bullets) ? s.bullets.map(String) : [],
      notes: s.notes || '',
    }));
    if (slides.length === 0) throw new Error('No slides generated.');

    const pres = await prisma.presentation.create({
      data: {
        userId: user.id,
        title: deck.title || data.title || 'AI Presentation',
        subtitle: deck.subtitle || '',
        theme: data.theme,
        template: data.template,
        slidesJson: JSON.stringify(slides),
        sourceText: sourceText || null,
      },
    });

    await recordUsage({
      userId: user.id,
      feature: 'presentation',
      modelId: result.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    });

    return NextResponse.json({ presentation: pres }, { status: 201 });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return NextResponse.json(
        { error: err.message, code: 'LLM_NOT_CONFIGURED' },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to generate presentation.' },
      { status: 502 }
    );
  }
}

