import PDFDocument from 'pdfkit';
import type { EmmaUpdateDossier, EmmaUpdateGuest } from '@housekeeping/shared';

const LEFT = 48;
const RIGHT = 547;
const WIDTH = RIGHT - LEFT;
const BOTTOM = 48;

function pdfSafe(value: string): string {
  return value
    .replace(/€/g, 'EUR ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[^\x00-\xFF]/g, '?');
}

function guestAddress(guest: EmmaUpdateGuest): string | null {
  const street = [guest.street, guest.houseNumber].filter(Boolean).join(' ').trim();
  const city = [guest.postalCode, guest.city].filter(Boolean).join(' ').trim();
  const line = [street, city, guest.country].filter(Boolean).join(', ');
  return line || null;
}

function documentLine(guest: EmmaUpdateGuest): string | null {
  const parts = [guest.docType, guest.docNumber, guest.docExpiry ? `bis ${guest.docExpiry}` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function renderEmmaUpdatePdf(input: {
  createdAt: Date;
  dossiers: EmmaUpdateDossier[];
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: LEFT });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const stamp = input.createdAt.toLocaleString('de-CH', { timeZone: 'Europe/Zurich' });
    if (input.dossiers.length === 0) {
      doc.font('Helvetica-Bold').fontSize(16).text('EMMA-Update', LEFT, LEFT);
      doc.moveDown(0.4);
      doc.font('Helvetica').fontSize(10).text(pdfSafe(`Stand ${stamp}`));
      doc.moveDown();
      doc.text('Keine offenen Check-ins.');
      doc.end();
      return;
    }

    input.dossiers.forEach((dossier, index) => {
      if (index > 0) doc.addPage();
      drawDossier(doc, dossier, stamp);
    });
    doc.end();
  });
}

function ensure(doc: PDFKit.PDFDocument, height: number, continuation: string) {
  if (doc.y + height <= doc.page.height - BOTTOM) return;
  doc.addPage();
  doc.font('Helvetica').fontSize(8).fillColor('#666666').text(pdfSafe(continuation), LEFT, LEFT, {
    width: WIDTH,
  });
  doc.moveDown(0.4);
}

function section(doc: PDFKit.PDFDocument, title: string, continuation: string) {
  ensure(doc, 28, continuation);
  doc.moveDown(0.35);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#111111').text(pdfSafe(title), LEFT, doc.y, {
    width: WIDTH,
  });
  doc.moveDown(0.15);
}

function field(doc: PDFKit.PDFDocument, label: string, value: string | null, continuation: string) {
  ensure(doc, 16, continuation);
  const y = doc.y;
  doc.font('Helvetica').fontSize(9).fillColor('#555555').text(pdfSafe(label), LEFT, y, {
    width: 130,
    lineBreak: false,
  });
  doc.font('Helvetica').fontSize(9).fillColor('#111111').text(pdfSafe(value?.trim() || '—'), LEFT + 136, y, {
    width: WIDTH - 136,
  });
}

function drawDossier(doc: PDFKit.PDFDocument, dossier: EmmaUpdateDossier, stamp: string) {
  const continuation = `${dossier.guestName ?? dossier.reservationId} · Fortsetzung`;
  doc.font('Helvetica').fontSize(8).fillColor('#666666').text(
    pdfSafe(`EMMA-Update · offene Check-ins · ${stamp}`),
    LEFT,
    LEFT,
    { width: WIDTH },
  );
  doc.moveDown(0.35);
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#111111').text(
    pdfSafe(`${dossier.roomNumber ?? '—'}  ${dossier.guestName ?? 'Ohne Gastname'}`),
    { width: WIDTH },
  );
  doc.moveDown(0.15);
  doc.font('Helvetica').fontSize(9).fillColor('#444444').text(
    pdfSafe(`Reservation ${dossier.reservationId}`),
    { width: WIDTH },
  );
  if (dossier.warning) {
    doc.moveDown(0.2);
    doc.fillColor('#8a3b12').text(pdfSafe(warningText(dossier.warning)), { width: WIDTH });
  }

  section(doc, 'Zimmer und Aufenthalt', continuation);
  field(doc, 'Zimmer', dossier.roomNumber, continuation);
  field(doc, 'Anreise', dossier.arrivalDate, continuation);
  field(doc, 'Abreise', dossier.departureDate, continuation);
  field(doc, 'Nächte', dossier.nights != null ? String(dossier.nights) : null, continuation);
  field(doc, 'Zimmertyp', dossier.roomType, continuation);
  field(doc, 'Verpflegung', dossier.mealPlan, continuation);
  field(doc, 'Personen', dossier.adults != null ? String(dossier.adults) : null, continuation);
  field(doc, 'Firma', dossier.company, continuation);
  field(doc, 'Reisebüro', dossier.travelAgent, continuation);

  section(doc, 'Zimmerrate', continuation);
  field(doc, 'Rate', dossier.rateCode, continuation);
  field(doc, 'Bezeichnung', dossier.rateDescription, continuation);
  field(doc, 'Währung', dossier.currency, continuation);

  section(doc, 'Gastprofil', continuation);
  if (dossier.guests.length === 0) {
    field(doc, 'Gast', dossier.guestName, continuation);
  }
  for (const guest of dossier.guests) {
    const name = [guest.title, guest.firstName, guest.surname].filter(Boolean).join(' ') || guest.name;
    field(doc, guest.main ? 'Hauptgast' : 'Gast', name, continuation);
    field(doc, 'E-Mail', guest.mail, continuation);
    field(doc, 'Telefon', guest.telephone, continuation);
    field(doc, 'Mobil', guest.mobile, continuation);
    field(doc, 'Adresse', guestAddress(guest), continuation);
    field(doc, 'Nationalität', guest.nationality, continuation);
    field(doc, 'Geburtsdatum', guest.birthDate, continuation);
    field(doc, 'Ausweis', documentLine(guest), continuation);
    field(doc, 'VIP', guest.vip, continuation);
  }

  section(doc, 'Hinterlegte Karte', continuation);
  if (dossier.cards.length === 0) field(doc, 'Karte', null, continuation);
  for (const card of dossier.cards) {
    field(doc, 'Inhaber', card.holder, continuation);
    field(doc, 'Karte', [card.brand, card.mask, card.virtual ? 'VCC' : null].filter(Boolean).join(' · ') || null, continuation);
    field(doc, 'Ablauf', card.expiry, continuation);
  }
  for (const pre of dossier.preAuths) {
    field(doc, 'Vorautorisierung', [pre.amount, pre.status, pre.date].filter(Boolean).join(' · ') || null, continuation);
  }

  section(doc, 'Folios', continuation);
  if (dossier.folios.length === 0) field(doc, 'Charges', null, continuation);
  for (const folio of dossier.folios) {
    ensure(doc, 20, continuation);
    doc.moveDown(0.2);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111111').text(
      pdfSafe(`Folio ${folio.folioId}${folio.amountDue ? ` · offen ${folio.amountDue}` : ''}`),
      LEFT,
      doc.y,
      { width: WIDTH },
    );
    if (folio.charges.length === 0) {
      field(doc, 'Charges', null, continuation);
      continue;
    }
    for (const charge of folio.charges) {
      const label = [charge.date, charge.concept].filter(Boolean).join(' · ') || 'Charge';
      const value = [charge.description, charge.amount].filter(Boolean).join(' · ') || null;
      field(doc, label, value, continuation);
    }
  }

  ensure(doc, 36, continuation);
  doc.moveDown(0.5);
  doc.font('Helvetica-Bold').fontSize(13).fillColor('#111111').text(
    pdfSafe(`Offene Summe  ${dossier.openBalance ?? '—'}`),
    LEFT,
    doc.y,
    { width: WIDTH },
  );
}

function warningText(warning: EmmaUpdateDossier['warning']): string {
  switch (warning) {
    case 'detail':
      return 'Gastdetails konnten nicht neu geladen werden. Letzter lokaler Stand.';
    case 'folio':
      return 'Folio konnte nicht neu geladen werden. Letzter lokaler Stand.';
    case 'both':
      return 'EMMA nicht erreichbar. Letzter lokaler Stand.';
    case 'missing':
      return 'Keine lokalen Reservationsdaten.';
    default:
      return '';
  }
}
