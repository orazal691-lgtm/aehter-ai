import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { generateFullText, LlmNotConfiguredError } from '@/lib/ai-providers';
import { checkQuota, recordUsage } from '@/lib/usage';

const PdfActionSchema = z.object({
  fileId: z.string().min(1),
  action: z.enum(['summarize', 'extract', 'explain', 'notes', 'translate', 'ask']),
  question: z.string().max(2000).optional(),
  targetLanguage: z.string().max(60).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const quota = await checkQuota(user.id, user.plan, 'chat');
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 402 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PdfActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid PDF analysis request.' }, { status: 400 });
  }

  const file = await prisma.uploadedFile.findFirst({
    where: { id: parsed.data.fileId, userId: user.id },
  });
  if (!file) {
    return NextResponse.json({ error: 'PDF file not found.' }, { status: 404 });
  }
  if (!file.extractedText || !file.extractedText.trim()) {
    return NextResponse.json(
      {
        error:
          'No selectable text could be extracted from this file (it may be a scanned image PDF). Try uploading a text-based PDF, DOCX, or screenshot in chat with Vision.',
      },
      { status: 400 }
    );
  }

  const docText = file.extractedText.slice(0, 60_000);
  const promptMap: Record<string, string> = {
    summarize: `Provide a thorough, structured summary of the document "${file.originalName}" with Executive Summary, Main Points, and Conclusion.`,
    extract: `Extract all key facts, dates, figures, named entities, definitions, action items, and requirements from "${file.originalName}" in clean Markdown tables and bullet lists.`,
    explain: `Identify the most technical or difficult sections in "${file.originalName}" and explain them clearly in plain language with analogies where useful.`,
    notes: `Create clean, exam-ready study notes with headings, key definitions, and takeaways from "${file.originalName}".`,
    translate: `Translate the key contents of "${file.originalName}" faithfully into ${parsed.data.targetLanguage || 'Spanish'}, preserving structure.`,
    ask: `Answer the user's question based strictly on "${file.originalName}". Cite exact sections or quotes where possible. Question: ${parsed.data.question || ''}`,
  };

  try {
    const result = await generateFullText({
      eatherId: 'eather-smart',
      systemPrompt:
        'You are EATHER AI PDF Analyzer. Rely strictly on the provided extracted document text and clearly say when information is absent.',
      userPrompt: `${promptMap[parsed.data.action]}\n\nDocument Content:\n${docText}`,
    });

    await recordUsage({
      userId: user.id,
      feature: 'pdf',
      modelId: result.model,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
    });

    return NextResponse.json({
      result: result.text,
      fileName: file.originalName,
      pageCount: file.pageCount,
    });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: 'LLM_NOT_CONFIGURED' }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'PDF analysis failed.' },
      { status: 502 }
    );
  }
}

