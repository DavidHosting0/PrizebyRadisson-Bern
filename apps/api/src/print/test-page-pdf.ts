import PDFDocument from 'pdfkit';
import { drawLine, printAsset, registerPrintFonts } from './pdf-text';

/** One A4 page that shows margins, accents and grey tones. */
export function renderTestPagePdf(printerName: string, now = new Date()): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: 'Testseite' } });
  registerPrintFonts(doc);
  const done = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const { width, height } = doc.page;
  const edge = 20;
  doc.rect(edge, edge, width - 2 * edge, height - 2 * edge).lineWidth(0.5).stroke('#808080');
  doc.image(printAsset('prize-logo.png'), 60, 60, { width: 110 });
  const line = (text: string, y: number, size = 12) => drawLine(doc, text, 60, y, { size, maxWidth: width - 120, minSize: 7 });
  drawLine(doc, 'Testseite', 60, 160, { size: 26, weight: 700 });
  line(`Drucker: ${printerName}`, 210);
  line(`Gedruckt: ${now.toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'long', timeStyle: 'medium' })}`, 232);
  line('Der graue Rahmen muss auf allen vier Seiten ganz zu sehen sein.', 270, 10);
  line('Namen: Łukasz Żółć, Şahin İğdır, Dvořák, Nguyễn, Юлія, Ελένη', 288, 10);
  ['#000000', '#404040', '#808080', '#c0c0c0', '#e0e0e0'].forEach((grey, i) => doc.rect(60 + i * 50, 320, 44, 30).fill(grey));
  doc.end();
  return done;
}
