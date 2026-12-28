import PDFDocument from 'pdfkit';
import { drawLine, latinFont, printAsset, registerPrintFonts } from './pdf-text';
import type { RegistrationCard } from './registration-card-data';
import { CARD_CLAUSES, HOTEL_HEADER, hotelHeaderLines } from './registration-card-text';

/**
 * EMMA's registration card, same structure and wording, but always exactly one A4 page:
 * EMMA's own card spills its last three lines onto a second sheet.
 */

const LEFT = 21;
const RIGHT = 581;
const WIDTH = RIGHT - LEFT;
const PAGE_HEIGHT = 841.89;
/** Most office printers cannot print closer to the edge than about 4 mm. */
const BOTTOM = PAGE_HEIGHT - 20;

const BLUE = '#6f95bf';
const RED = '#b5401f';
const LINE = '#8a8a8a';

const LABEL_SIZE = 7.6;
const ROW = 14;
const COLUMN_GAP = 6;
const COLUMN = (WIDTH - 2 * COLUMN_GAP) / 3;

type Field = { label: string; value?: string | null; span?: number };

function drawRow(doc: PDFKit.PDFDocument, y: number, fields: Field[]): number {
  let column = 0;
  for (const { label, value, span = 1 } of fields) {
    const x = LEFT + column * (COLUMN + COLUMN_GAP);
    const width = span * COLUMN + (span - 1) * COLUMN_GAP;
    if (label) {
      drawLine(doc, label, x, y, { size: LABEL_SIZE });
      const valueX = x + doc.widthOfString(label) + 7;
      if (value) drawLine(doc, value, valueX, y, { size: LABEL_SIZE, minSize: 5.5, maxWidth: x + width - valueX });
      doc.moveTo(x - 2, y + 11.5).lineTo(x + width, y + 11.5).lineWidth(0.6).strokeColor(LINE).stroke();
    }
    column += span;
  }
  return y + ROW;
}

function drawSection(doc: PDFKit.PDFDocument, title: string, y: number): number {
  drawLine(doc, title, LEFT, y, { size: 9.6, color: RED });
  return y + 22;
}

function drawCheckbox(doc: PDFKit.PDFDocument, x: number, y: number): void {
  doc.rect(x, y, 7, 7).lineWidth(0.7).strokeColor('#000000').stroke();
}

function drawHeader(doc: PDFKit.PDFDocument): void {
  drawLine(doc, 'REGISTRATION CARD', LEFT, 28, { size: 11, weight: 700, color: BLUE });
  doc.opacity(0.55).image(printAsset('prize-logo.png'), 305, 24, { width: 72 }).opacity(1);
  drawLine(doc, HOTEL_HEADER.name, 400, 30, { size: 6.8, weight: 700 });
  hotelHeaderLines().forEach((line, i) => drawLine(doc, line, 400, 44 + i * 12.5, { size: 6.8, maxWidth: RIGHT - 400, minSize: 5 }));
}

/** Draws the clauses, or only measures them. Returns where the text ends. */
function layoutClauses(doc: PDFKit.PDFDocument, top: number, size: number, draw: boolean): number {
  const indent = 13;
  let y = top;
  for (const clause of CARD_CLAUSES) {
    const x = clause.checkbox ? LEFT + indent : LEFT;
    const options = { width: RIGHT - x, align: 'justify', lineGap: 0 } as const;
    if (draw) drawLine(doc, clause.title, LEFT, y, { size: size + 0.7, color: RED });
    y += size + 5;
    doc.font(latinFont(400)).fontSize(size);
    const height = doc.heightOfString(clause.text, options);
    if (draw) {
      if (clause.checkbox) drawCheckbox(doc, LEFT, y);
      doc.fillColor('#000000').font(latinFont(400)).fontSize(size).text(clause.text, x, y, options);
    }
    y += height + size * 0.75;
  }
  return y - size * 0.75;
}

export function renderRegistrationCardPdf(card: RegistrationCard): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // Everything is placed by hand; without margins pdfkit never starts a second page itself.
    const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: 'Registration Card' } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    registerPrintFonts(doc);

    drawHeader(doc);

    let y = drawSection(doc, 'PERSONAL INFORMATION', 92);
    y = drawRow(doc, y, [
      { label: 'Salutation', value: card.salutation },
      { label: 'First name', value: card.firstName },
      { label: 'Last name', value: card.lastName },
    ]);
    y = drawRow(doc, y, [{ label: 'E-mail', value: card.email, span: 3 }]);
    y = drawRow(doc, y, [{ label: 'Company name', value: card.company, span: 3 }]);
    y = drawRow(doc, y, [{ label: 'Street', value: card.street, span: 3 }]);
    y = drawRow(doc, y, [
      { label: 'City', value: card.city },
      { label: 'Postal code', value: card.postalCode },
      { label: 'Country', value: card.country },
    ]);
    y = drawRow(doc, y, [{ label: 'Nationality', value: card.nationality }]);
    y = drawRow(doc, y, [
      { label: 'Document number', value: card.documentNumber },
      { label: 'Date of birth', value: card.birthDate },
    ]);
    y = drawRow(doc, y, [{ label: 'Accompanied by', value: card.accompaniedBy, span: 3 }]);

    y = drawSection(doc, 'BOOKING INFORMATION', y + 9);
    y = drawRow(doc, y, [
      { label: 'Room Nº', value: card.room },
      { label: 'Check in date', value: card.checkIn },
      { label: 'Check out date', value: card.checkOut },
    ]);
    y = drawRow(doc, y, [
      { label: 'Guests', value: card.guests },
      { label: 'Meal plan', value: card.mealPlan },
      { label: 'Reservation', value: card.reservation },
    ]);
    y = drawRow(doc, y, [
      { label: 'Total price', value: card.totalPrice },
      { label: 'Payment method', value: card.paymentMethod },
      { label: 'Express checkout', value: card.expressCheckout },
    ]);

    y = drawSection(doc, 'ADDITIONAL INFORMATION', y + 9);
    y = drawRow(doc, y, [{ label: 'Vehicle' }, { label: 'Model' }, { label: 'License number' }]);
    drawLine(doc, 'Reason of stay', LEFT, y + 6, { size: LABEL_SIZE, color: RED });
    y += 24;
    for (const [label, x] of [['BUSINESS', LEFT], ['LEISURE', LEFT + 271]] as const) {
      drawCheckbox(doc, x, y);
      drawLine(doc, label, x + 13, y - 0.8, { size: LABEL_SIZE });
    }

    // Room to sign above the line.
    y += 48;
    doc.moveTo(LEFT - 2, y).lineTo(LEFT + 232, y).lineWidth(0.6).strokeColor(LINE).stroke();
    drawLine(doc, 'Guest signature', LEFT, y + 2.5, { size: LABEL_SIZE });
    y += 22;

    let size = 7.6;
    while (size > 5 && layoutClauses(doc, y, size, false) > BOTTOM) size -= 0.1;
    layoutClauses(doc, y, size, true);
    doc.end();
  });
}
