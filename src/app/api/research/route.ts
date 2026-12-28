import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getSearchProvider, runWebSearch } from '@/lib/web-search';
import { generateFullText, isLlmConfigured, LlmNotConfiguredError } from '@/lib/ai-providers';
import { checkQuota, recordUsage } from '@/lib/usage';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const notes = await prisma.researchNote.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });

  return NextResponse.json({
    notes,
    searchConfigured: Boolean(getSearchProvider()),
    searchProvider: getSearchProvider(),
    llmConfigured: isLlmConfigured(),
  });
}

const ResearchSchema = z.object({
  query: z.string().trim().min(3, 'Enter a research topic or question').max(1500),
  mode: z.enum(['research', 'compare', 'report']).default('research'),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const quota = await checkQuota(user.id, user.plan, 'chat');
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 402 });
  }

  const body = await req.json().catch(() => null);
  const parsed = ResearchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid research query.' },
      { status: 400 }
    );
  }

  const searchProvider = getSearchProvider();
  if (!searchProvider) {
    return NextResponse.json(
      {
        error:
          'Web search integration is not configured yet. Add TAVILY_API_KEY, BRAVE_SEARCH_API_KEY, or SERPER_API_KEY to your server .env file so EATHER AI can gather real verified citations.',
        code: 'SEARCH_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }

  try {
    const citations = await runWebSearch(parsed.data.query, parsed.data.mode === 'report' ? 8 : 6);

    if (!isLlmConfigured()) {
      const note = await prisma.researchNote.create({
        data: {
          userId: user.id,
          title: parsed.data.query.slice(0, 100),
          query: parsed.data.query,
          mode: parsed.data.mode,
          summary:
            'Real web sources were retrieved below. Configure GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY to synthesize an AI research report from these verified sources.',
          citationsJson: JSON.stringify(citations),
        },
      });
      return NextResponse.json({ note, citations });
    }

    const sourcesText = citations
      .map((c, i) => `[${i + 1}] ${c.title}\nURL: ${c.url}\nSnippet: ${c.snippet}`)
      .join('\n\n');

    const modeInstructions = {
      research: 'Produce a concise, structured research brief with key takeaways and inline [n] citations.',
      compare: 'Produce a balanced side-by-side comparison table and analytical synthesis citing only the verified sources [n].',
      report: 'Produce an executive research report with Overview, Key Findings, Evidence & Analysis, Implications, and Limitations, citing only verified sources [n].',
    }[parsed.data.mode];

    const result = await generateFullText({
      eatherId: user.plan === 'PRO' || user.plan === 'BUSINESS' ? 'eather-pro' : 'eather-smart',
      systemPrompt:
        'You are EATHER AI Research Assistant. Base every factual claim strictly on the provided verified web sources. Never fabricate URLs or citations.',
      userPrompt: `Research topic: ${parsed.data.query}\n\n${modeInstructions}\n\nVerified Sources:\n${sourcesText}`,
    });

    const note = await prisma.researchNote.create({
      data: {
        userId: user.id,
        title: parsed.data.query.slice(0, 100),
        query: parsed.data.query,
        mode: parsed.data.mode,
        summary: result.text,
        citationsJson: JSON.stringify(citations),
      },
    });

    await recordUsage({
      userId: user.id,
      feature: 'research',
      modelId: result.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    });

    return NextResponse.json({ note, citations }, { status: 201 });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: 'LLM_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Research request failed.' },
      { status: 502 }
    );
  }
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing note id' }, { status: 400 });
  const existing = await prisma.researchNote.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  await prisma.researchNote.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}

