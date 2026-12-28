import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { exportDocumentToDocx, exportDocumentToPdf } from '@/lib/exporters';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const doc = await prisma.document.findUnique({ where: { id: params.id } });
  if (!doc || doc.userId !== user.id) {
    return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const format = searchParams.get('format') || 'pdf';
  const slug = doc.title.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase().slice(0, 60) || 'document';

  if (format === 'docx') {
    const buffer = await exportDocumentToDocx(doc.title, doc.content);
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${slug}.docx"`,
      },
    });
  }

  if (format === 'md' || format === 'txt') {
    return new Response(doc.content, {
      headers: {
        'Content-Type': format === 'md' ? 'text/markdown; charset=utf-8' : 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${slug}.${format}"`,
      },
    });
  }

  const buffer = await exportDocumentToPdf(doc.title, doc.content);
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${slug}.pdf"`,
    },
  });
}

