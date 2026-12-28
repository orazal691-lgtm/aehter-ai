import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { safeJsonParse } from '@/lib/utils';
import {
  exportPresentationToPdf,
  exportPresentationToPptx,
  type SlideData,
} from '@/lib/exporters';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const pres = await prisma.presentation.findUnique({ where: { id: params.id } });
  if (!pres || pres.userId !== user.id) {
    return NextResponse.json({ error: 'Presentation not found.' }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const format = searchParams.get('format') === 'pdf' ? 'pdf' : 'pptx';
  const slides = safeJsonParse<SlideData[]>(pres.slidesJson, []);
  const slug = pres.title.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase().slice(0, 60) || 'presentation';

  if (format === 'pdf') {
    const buffer = await exportPresentationToPdf({
      title: pres.title,
      subtitle: pres.subtitle,
      theme: pres.theme,
      slides,
    });
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${slug}.pdf"`,
      },
    });
  }

  const buffer = await exportPresentationToPptx({
    title: pres.title,
    subtitle: pres.subtitle,
    theme: pres.theme,
    slides,
  });
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'Content-Disposition': `attachment; filename="${slug}.pptx"`,
    },
  });
}

