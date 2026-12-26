import { findEmmaForm, splitAddress } from './emma-form';
import type { TextLine } from './pdf-text';

/**
 * Which lines of an invoice are the recipient (name and address), and which
 * lines must never be changed: amounts, dates, numbers and the hotel's own
 * details. Those come from the hotel system; whoever wants them different has
 * to change them there. Pure functions.
 */

export type Lock = 'amount' | 'date' | 'number' | 'issuer' | 'label';

const AMOUNT = /(?:^|[^\d.])\d{1,3}(?:['’., ]?\d{3})*[.,]\d{2}(?![\d.])/;
const MONTH =
  '(?:jan(?:uary|uar|vier)?|feb(?:ruary|ruar)?|f[ée]v(?:rier)?|mar(?:ch|s|zo)?|m[aä]r?z|apr(?:il|ile)?|avr(?:il)?|mai|may|mag(?:gio)?|june?|juni|juin|july?|juli|juillet|aug(?:ust)?|ao[uû]t|sep(?:t(?:ember|embre)?)?|o[ck]t(?:ober|obre)?|nov(?:ember|embre)?|de[cz](?:ember)?|d[ée]c(?:embre)?)';
const DATE = new RegExp(
  `\\b\\d{1,2}[./-]\\d{1,2}[./-](?:\\d{4}|\\d{2})\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)?[. -]{1,2}${MONTH}[., -]{1,2}(?:\\d{4}|\\d{2})\\b|\\b${MONTH} \\d{1,2}, ?\\d{4}\\b`,
  'i',
);
const ISSUER = /\bprize by\b|\bradisson\b/i;
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,}/;
/** "Rechnung Nr.: 4711" and the like: a detail of the stay or the invoice, not of the recipient. */
const LABEL =
  /^(?:invoice|rechnung|facture|fattura|factura|credit note|gutschrift|folio|copy|kopie|room|zimmer|chambre|arrival|anreise|arriv[ée]e|departure|abreise|d[ée]part|reservation|reservierung|confirmation|guest|gast|guests|total|subtotal|amount|betrag|balance|date|datum|page|seite|cashier|description|bezeichnung|iban|bic|currency|payment|zahlung|nights?|persons?|adults?)\b(?:\s*(?:$|[:#.\d])|[\s/&]+(?:no|nr|number|nummer|name|date|datum)\b)/i;
/** Labels that belong to the recipient. */
const OWN_LABEL = /^(?:vat|mwst|ust|uid|tva|iva|p\.? ?iva|nip|tax|steuer|ref|reference|referenz|po\b|cost cent|kostenstelle|attn|att|z\. ?h|c\/o|company|firma)/i;

/** What the hotel system knows about the invoice. */
export type Known = { holder?: string | null; invoiceNumber?: string | null };

export function lockOf(text: string, known: Pick<Known, 'invoiceNumber'> = {}): Lock | null {
  if (ISSUER.test(text)) return 'issuer';
  const number = known.invoiceNumber?.trim();
  if ((number && text.replace(/\s/g, '').includes(number)) || IBAN.test(text)) return 'number';
  if (AMOUNT.test(text) || /\d ?%/.test(text)) return 'amount';
  if (OWN_LABEL.test(text)) return null;
  if (DATE.test(text)) return 'date';
  // A heading like "Postal address:" is not part of the address below it.
  return LABEL.test(text) || text.endsWith(':') ? 'label' : null;
}

/**
 * The locked lines of an invoice. What stands in one row with an amount is a
 * charge, not a name. In EMMA's own form everything but the address is locked.
 */
export function locksOf(lines: TextLine[], known: Known = {}): Map<string, Lock> {
  const locks = new Map<string, Lock>();
  const form = findEmmaForm(lines);
  if (form) {
    for (const l of lines) if (!form.address.includes(l)) locks.set(l.id, lockOf(l.text, known) ?? 'label');
    return locks;
  }
  for (const l of lines) {
    const lock = lockOf(l.text, known);
    // "Date Sushi AG" is a name when the hotel system says so.
    if (lock === 'label' && known.holder && sameName(l.text, known.holder)) continue;
    if (lock) locks.set(l.id, lock);
  }
  const amounts = lines.filter((l) => locks.get(l.id) === 'amount');
  for (const l of lines) {
    if (!locks.has(l.id) && amounts.some((a) => a.page === l.page && Math.abs(a.y - l.y) < 0.3 * l.size)) locks.set(l.id, 'amount');
  }
  return locks;
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The same name; EMMA cuts long ones and writes "Last, First". */
export function sameName(a: string, b: string): boolean {
  const [x, y] = [plain(a), plain(b)];
  if (!x || !y) return false;
  // "B.V." and "BV" are the same.
  if (x.replace(/ /g, '') === y.replace(/ /g, '')) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  if (short.length >= 20 && long.startsWith(short)) return true;
  const words = (s: string) => s.split(' ').filter((w) => !/^(mr|mrs|ms|herr|frau|dr|prof)$/.test(w)).sort().join(' ');
  return words(x) === words(y) && words(x).includes(' ');
}

/** Lines straight below each other with the same left edge, in the first page's order. */
export function blocksOf(lines: TextLine[], known: Known = {}): TextLine[][] {
  const locks = locksOf(lines, known);
  const used = new Set<TextLine>();
  const blocks: TextLine[][] = [];
  const free = (l: TextLine) => !used.has(l) && !locks.has(l.id);
  for (const first of lines) {
    if (!free(first)) continue;
    const block = [first];
    used.add(first);
    for (;;) {
      const last = block.at(-1)!;
      const below = lines
        .filter((l) => l.page === last.page && l !== last && l.y < last.y - 0.5 * last.size && last.y - l.y <= 2.4 * last.size && l.x < last.endX && l.endX > last.x)
        .sort((a, b) => b.y - a.y)[0];
      if (!below || !free(below) || Math.abs(below.x - last.x) > 2 || Math.abs(below.size - last.size) > 0.2 * last.size) break;
      // A wider gap than between the lines before starts something new.
      const gap = last.y - below.y;
      if (block.length > 1 && gap > 1.4 * (block[0].y - block[1].y)) break;
      block.push(below);
      used.add(below);
    }
    blocks.push(block);
  }
  return blocks;
}

const POSTCODE = /\b(?:[A-Z]{1,2}-)?\d{4,6}\b|\b[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}\b/;

export type Recipient = {
  lines: TextLine[];
  name: string;
  /** Found by EMMA's form, or by the name EMMA has on this invoice, in one place only: may be changed without asking. */
  sure: boolean;
  /** Found by EMMA's own form. */
  emma: boolean;
};

/**
 * The recipient on the first page. With the name from the hotel system it is
 * the block that starts with it; without, the best guess for a person to check.
 */
export function findRecipient(lines: TextLine[], known: Known = {}): Recipient | null {
  const form = findEmmaForm(lines);
  if (form) {
    const texts = form.address.map((l) => l.text);
    const number = known.invoiceNumber?.trim();
    // Another number on it than the one asked for: a person has to look.
    const right = !number || lines.some((l) => l.text.replace(/\s/g, '').includes(number));
    return { lines: form.address, name: splitAddress(texts).rest[0] ?? texts[0], sure: right, emma: true };
  }
  const found = findBlock(lines, known);
  return found && { ...found, name: found.lines[0].text, emma: false };
}

function findBlock(lines: TextLine[], known: Known): Pick<Recipient, 'lines' | 'sure'> | null {
  const blocks = blocksOf(
    lines.filter((l) => l.page === 0),
    known,
  );
  const holder = known.holder?.trim();
  if (holder) {
    const named = blocks.filter((b) => b.slice(0, 2).some((l) => sameName(l.text, holder)));
    const addresses = named.filter((b) => b.length > 1);
    if (addresses.length === 1) return { lines: addresses[0], sure: true };
    if (named.length === 1) return { lines: named[0], sure: true };
    if (named.length) return { lines: (addresses.length ? addresses : named)[0], sure: false };
  }
  const guesses = blocks.filter((b) => b.length > 1 && b.length <= 8 && b.some((l) => POSTCODE.test(l.text)));
  return guesses.length ? { lines: guesses[0], sure: false } : null;
}
