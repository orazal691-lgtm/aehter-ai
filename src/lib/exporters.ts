import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { SLIDE_THEMES, type SlideData } from './slide-themes';

export { SLIDE_THEMES, type SlideData };

export async function exportPresentationToPptx(params: {
  title: string;
  subtitle?: string | null;
  theme: string;
  slides: SlideData[];
}): Promise<Buffer> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'EATHER AI';
  pptx.title = params.title;

  const t = SLIDE_THEMES[params.theme] || SLIDE_THEMES.nebula;

  // Title slide
  const cover = pptx.addSlide();
  cover.background = { color: t.bg };
  cover.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: '100%',
    h: 0.12,
    fill: { color: t.accent },
  });
  cover.addText('EATHER AI PRESENTATION', {
    x: 0.8,
    y: 1.4,
    w: 8.4,
    fontSize: 12,
    bold: true,
    color: t.accent,
    charSpacing: 3,
  });
  cover.addText(params.title, {
    x: 0.8,
    y: 1.9,
    w: 8.4,
    fontSize: 36,
    bold: true,
    color: t.text,
  });
  if (params.subtitle) {
    cover.addText(params.subtitle, {
      x: 0.8,
      y: 3.3,
      w: 8.4,
      fontSize: 18,
      color: t.muted,
    });
  }

  for (const s of params.slides) {
    const slide = pptx.addSlide();
    slide.background = { color: t.bg };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: '100%',
      h: 0.08,
      fill: { color: t.accent },
    });
    slide.addText(s.title, {
      x: 0.7,
      y: 0.55,
      w: 8.6,
      fontSize: 26,
      bold: true,
      color: t.text,
    });
    if (s.subtitle) {
      slide.addText(s.subtitle, {
        x: 0.7,
        y: 1.15,
        w: 8.6,
        fontSize: 14,
        color: t.accent,
      });
    }
    const bullets = s.bullets.filter(Boolean);
    if (bullets.length > 0) {
      slide.addText(
        bullets.map((b) => ({
          text: b,
          options: { bullet: { code: '25CF', color: t.accent }, breakLine: true },
        })),
        {
          x: 0.85,
          y: 1.75,
          w: 8.3,
          h: 3.2,
          fontSize: 17,
          color: t.muted,
          lineSpacingMultiple: 1.35,
          valign: 'top',
        }
      );
    }
    if (s.notes) slide.addNotes(s.notes);
    slide.addText('EATHER AI – Intelligence Beyond Limits', {
      x: 0.7,
      y: 5.15,
      w: 8.6,
      fontSize: 9,
      color: t.muted,
    });
  }

  const out = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
  return out;
}

export async function exportPresentationToPdf(params: {
  title: string;
  subtitle?: string | null;
  theme: string;
  slides: SlideData[];
}): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);

  const t = SLIDE_THEMES[params.theme] || SLIDE_THEMES.nebula;
  const bg = hexToRgb(t.bg);
  const accent = hexToRgb(t.accent);
  const textColor = hexToRgb(t.text);
  const mutedColor = hexToRgb(t.muted);

  const W = 842;
  const H = 474; // 16:9 landscape

  const cover = pdf.addPage([W, H]);
  cover.drawRectangle({ x: 0, y: 0, width: W, height: H, color: bg });
  cover.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: accent });
  cover.drawText('EATHER AI PRESENTATION', {
    x: 60,
    y: H - 120,
    size: 11,
    font: fontBold,
    color: accent,
  });
  drawWrappedText(cover, sanitizePdfText(params.title), 60, H - 175, W - 120, 34, fontBold, textColor, 42);
  if (params.subtitle) {
    drawWrappedText(cover, sanitizePdfText(params.subtitle), 60, H - 285, W - 120, 16, fontRegular, mutedColor, 22);
  }

  for (const s of params.slides) {
    const page = pdf.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: bg });
    page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: accent });
    drawWrappedText(page, sanitizePdfText(s.title), 54, H - 68, W - 108, 24, fontBold, textColor, 30);
    let y = H - 115;
    if (s.subtitle) {
      drawWrappedText(page, sanitizePdfText(s.subtitle), 54, y, W - 108, 13, fontRegular, accent, 18);
      y -= 32;
    }
    for (const b of s.bullets.filter(Boolean)) {
      const consumed = drawWrappedText(
        page,
        `•  ${sanitizePdfText(b)}`,
        62,
        y,
        W - 124,
        15,
        fontRegular,
        mutedColor,
        22
      );
      y -= consumed + 10;
      if (y < 48) break;
    }
    page.drawText('EATHER AI – Intelligence Beyond Limits', {
      x: 54,
      y: 22,
      size: 9,
      font: fontRegular,
      color: mutedColor,
    });
  }

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

export async function exportDocumentToPdf(title: string, content: string): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);

  const W = 595.28;
  const H = 841.89;
  const margin = 52;
  const maxWidth = W - margin * 2;
  const ink = rgb(0.08, 0.1, 0.18);
  const muted = rgb(0.35, 0.4, 0.5);
  const accent = rgb(0.55, 0.36, 0.96);

  let page = pdf.addPage([W, H]);
  let y = H - margin;

  page.drawText('EATHER AI', { x: margin, y, size: 10, font: fontBold, color: accent });
  y -= 28;
  y -= drawWrappedText(page, sanitizePdfText(title), margin, y, maxWidth, 20, fontBold, ink, 26);
  y -= 18;

  const paragraphs = content.split(/\r?\n/);
  for (const rawLine of paragraphs) {
    const line = sanitizePdfText(rawLine);
    if (!line.trim()) {
      y -= 10;
      if (y < margin + 20) {
        page = pdf.addPage([W, H]);
        y = H - margin;
      }
      continue;
    }
    const isHeading = /^#{1,3}\s+/.test(line);
    const clean = isHeading ? line.replace(/^#{1,3}\s+/, '') : line;
    const size = isHeading ? 13 : 10.5;
    const font = isHeading ? fontBold : fontRegular;
    const lh = isHeading ? 19 : 15;

    const lines = wrapLines(clean, maxWidth, font, size);
    for (const l of lines) {
      if (y < margin + 20) {
        page = pdf.addPage([W, H]);
        y = H - margin;
      }
      page.drawText(l, { x: margin, y, size, font, color: ink });
      y -= lh;
    }
    if (isHeading) y -= 4;
  }

  const pages = pdf.getPages();
  pages.forEach((p, idx) => {
    p.drawText(`Page ${idx + 1} of ${pages.length}  •  EATHER AI`, {
      x: margin,
      y: 26,
      size: 8.5,
      font: fontRegular,
      color: muted,
    });
  });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

export async function exportDocumentToDocx(title: string, content: string): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 240 },
    }),
  ];

  for (const line of content.split(/\r?\n/)) {
    if (!line.trim()) {
      children.push(new Paragraph({ text: '' }));
      continue;
    }
    if (line.startsWith('## ')) {
      children.push(
        new Paragraph({
          text: line.slice(3),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 180, after: 80 },
        })
      );
    } else if (line.startsWith('# ')) {
      children.push(
        new Paragraph({
          text: line.slice(2),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 100 },
        })
      );
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      children.push(
        new Paragraph({
          text: line.slice(2),
          bullet: { level: 0 },
        })
      );
    } else {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: line, size: 22 })],
          spacing: { after: 100 },
        })
      );
    }
  }

  const doc = new Document({
    creator: 'EATHER AI',
    title,
    sections: [{ children }],
  });

  return Packer.toBuffer(doc);
}

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function sanitizePdfText(input: string): string {
  // StandardFonts.Helvetica only supports WinAnsi; strip unsupported glyphs gracefully
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapLines(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  size: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function drawWrappedText(
  page: { drawText: (t: string, o: Record<string, unknown>) => void },
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  size: number,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  color: ReturnType<typeof rgb>,
  lineHeight: number
): number {
  const lines = wrapLines(text, maxWidth, font, size);
  lines.forEach((line, i) => {
    page.drawText(line, { x, y: startY - i * lineHeight, size, font, color });
  });
  return lines.length * lineHeight;
}
