import {
  formatMorningBriefDate,
  MORNING_BRIEF_COLORS as C,
  MORNING_BRIEF_GREETING,
  MORNING_BRIEF_HIGHLIGHTS_TITLE,
  morningBriefHighlightRows,
  morningBriefStats,
  type MorningBrief,
} from '@housekeeping/shared';

/** Card width in CSS px; drawn at 2× so it stays sharp in hotelkit. */
const WIDTH = 640;
const SCALE = 2;
const PAD_X = 20;
const COL_TIME = 170;
const COL_NAMES = 300;
const HEADER_H = 68;
const STATS_H = 88;
const SECTION_H = 32;
const ROW_LINE_H = 20;
const ROW_PAD_Y = 7;

function appFont(): string {
  if (typeof document === 'undefined') return 'Arial, sans-serif';
  return getComputedStyle(document.body).fontFamily || 'Arial, sans-serif';
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The same card as the dialog preview, as a PNG for pasting into hotelkit. */
export async function renderMorningBriefPng(brief: MorningBrief): Promise<Blob> {
  const font = appFont();
  const f = (size: number, bold = false) => `${bold ? '600 ' : ''}${size}px ${font}`;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not available');

  const sections = brief.sections.filter((s) => s.rows.length > 0);
  const namesWidth = WIDTH - COL_NAMES - PAD_X;
  ctx.font = f(14);
  const rowLines = sections.map((s) => s.rows.map((r) => wrap(ctx, r.names.join(', '), namesWidth)));
  const bodyH = sections.reduce(
    (h, s, i) =>
      h + SECTION_H + rowLines[i].reduce((rh, lines) => rh + lines.length * ROW_LINE_H + ROW_PAD_Y * 2, 0),
    0,
  );
  const highlights = morningBriefHighlightRows(brief.highlights);
  const highlightWidth = WIDTH - COL_TIME - PAD_X;
  const highlightLines = highlights.map((r) => wrap(ctx, r.value, highlightWidth));
  const highlightsH = highlights.length
    ? SECTION_H + highlightLines.reduce((h, lines) => h + lines.length * ROW_LINE_H + ROW_PAD_Y * 2, 0)
    : 0;
  const height = HEADER_H + STATS_H + highlightsH + bodyH + 6;

  canvas.width = WIDTH * SCALE;
  canvas.height = height * SCALE;
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = 'alphabetic';

  roundedRect(ctx, 0.5, 0.5, WIDTH - 1, height - 1, 12);
  ctx.fillStyle = C.cardBg;
  ctx.fill();
  ctx.save();
  ctx.clip();

  ctx.fillStyle = C.headerBg;
  ctx.fillRect(0, 0, WIDTH, HEADER_H);
  ctx.fillStyle = C.headerText;
  ctx.font = f(22, true);
  ctx.fillText(MORNING_BRIEF_GREETING, PAD_X, 32);
  ctx.fillStyle = C.headerSub;
  ctx.font = f(14);
  ctx.fillText(formatMorningBriefDate(brief.dateIso), PAD_X, 54);

  let y = HEADER_H;
  ctx.fillStyle = C.statsBg;
  ctx.fillRect(0, y, WIDTH, STATS_H);
  const stats = morningBriefStats(brief.figures);
  const colW = WIDTH / stats.length;
  stats.forEach((s, i) => {
    const x = i * colW + 14;
    if (i > 0) {
      ctx.fillStyle = C.statsLine;
      ctx.fillRect(i * colW, y, 1, STATS_H);
    }
    ctx.fillStyle = C.statsLabel;
    ctx.font = f(12);
    ctx.fillText(s.label, x, y + 22);
    ctx.fillStyle = C.statsValue;
    ctx.font = f(22, true);
    ctx.fillText(s.value, x, y + 50);
    if (s.hint) {
      const percent = brief.figures?.occupancyPercent ?? 0;
      const barW = colW - 28;
      ctx.fillStyle = C.statsLine;
      ctx.fillRect(x, y + 58, barW, 4);
      ctx.fillStyle = C.headerBg;
      ctx.fillRect(x, y + 58, (barW * Math.min(100, Math.max(0, percent))) / 100, 4);
      ctx.fillStyle = C.statsLabel;
      ctx.font = f(12);
      ctx.fillText(s.hint, x, y + 78);
    }
  });
  y += STATS_H;

  const drawSectionHead = (title: string) => {
    ctx.fillStyle = C.sectionBg;
    ctx.fillRect(0, y, WIDTH, SECTION_H);
    ctx.fillStyle = C.rowLine;
    ctx.fillRect(0, y, WIDTH, 1);
    ctx.fillStyle = C.sectionText;
    ctx.font = f(13, true);
    ctx.fillText(title, PAD_X, y + 21);
    y += SECTION_H;
  };

  if (highlights.length) {
    drawSectionHead(MORNING_BRIEF_HIGHLIGHTS_TITLE);
    highlights.forEach((row, i) => {
      const lines = highlightLines[i];
      ctx.fillStyle = C.rowLine;
      ctx.fillRect(0, y, WIDTH, 1);
      const base = y + ROW_PAD_Y + 15;
      ctx.font = f(14);
      ctx.fillStyle = C.rowMuted;
      ctx.fillText(row.label, PAD_X, base);
      ctx.fillStyle = C.rowText;
      lines.forEach((line, li) => ctx.fillText(line, COL_TIME, base + li * ROW_LINE_H));
      y += lines.length * ROW_LINE_H + ROW_PAD_Y * 2;
    });
  }

  sections.forEach((section, si) => {
    drawSectionHead(section.title);
    section.rows.forEach((row, ri) => {
      const lines = rowLines[si][ri];
      const h = lines.length * ROW_LINE_H + ROW_PAD_Y * 2;
      ctx.fillStyle = C.rowLine;
      ctx.fillRect(0, y, WIDTH, 1);
      const base = y + ROW_PAD_Y + 15;
      ctx.font = f(14);
      ctx.fillStyle = C.rowText;
      ctx.fillText(row.label, PAD_X, base);
      ctx.fillStyle = C.rowMuted;
      ctx.fillText(`${row.start}–${row.end}`, COL_TIME, base);
      ctx.fillStyle = C.rowText;
      lines.forEach((line, li) => ctx.fillText(line, COL_NAMES, base + li * ROW_LINE_H));
      y += h;
    });
  });
  ctx.restore();

  roundedRect(ctx, 0.5, 0.5, WIDTH - 1, height - 1, 12);
  ctx.strokeStyle = C.cardBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png'),
  );
}
