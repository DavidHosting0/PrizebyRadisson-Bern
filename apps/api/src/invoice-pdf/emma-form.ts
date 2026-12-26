import type { TextLine } from './pdf-text';

/**
 * EMMA's own invoice form. Top left, under a small bold heading, stands the
 * address, one piece per line and always in this order:
 *
 *   VAT number, company number, name, street, postcode, "City - Country"
 *
 * What a customer does not have is left out, and the rest moves up. For a guest
 * the number of their document can stand above the name.
 *
 * What was paid at the hotel has a second address to the right, under a heading
 * of its own ("Postal address:"). That one is not touched.
 *
 * Right below come rows with bold labels (party, reservation, voucher). They
 * belong to EMMA's booking, not to the address; they only move along when the
 * address gets longer or shorter. The form is recognised by how it is built,
 * not by its words, so it works in every language EMMA prints.
 */

export type EmmaForm = {
  heading: TextLine;
  address: TextLine[];
  /** The rows with labels right below the address. */
  below: TextLine[];
  /** Distance from line to line. */
  pitch: number;
  /** Where the second address starts, if there is one: up to there is room. */
  right: number | null;
};

/** Where a line starts, spaces included. */
export const originOf = (l: TextLine) => l.runs[0].at;
const startsBold = (l: TextLine) => l.runs[0].bold;
const sameRow = (a: TextLine, b: TextLine) => Math.abs(a.y - b.y) < 0.3 * Math.min(a.size, b.size);

export function findEmmaForm(all: TextLine[], page = 0): EmmaForm | null {
  const onPage = all.filter((l) => l.page === page);
  const isHeading = (l: TextLine) => startsBold(l) && l.text.endsWith(':') && !/\d/.test(l.text);
  for (const heading of onPage) {
    if (!isHeading(heading)) continue;
    const x = originOf(heading)[0];
    // One other heading beside it, to the right: the second address. Its rows are a bit off, so they look like columns of a table.
    const beside = onPage.filter((l) => l !== heading && sameRow(l, heading));
    const right = beside.length === 1 && isHeading(beside[0]) && originOf(beside[0])[0] > x ? originOf(beside[0])[0] : null;
    const lines = right === null ? onPage : onPage.filter((l) => originOf(l)[0] < right - 0.5);
    const column = lines.filter((l) => l.y < heading.y && Math.abs(originOf(l)[0] - x) < 0.5 && Math.abs(l.size - heading.size) < 0.4 * heading.size);
    const address: TextLine[] = [];
    let last = heading;
    let label: TextLine | undefined;
    for (const l of column) {
      if (last.y - l.y > 6 * l.size) break;
      if (startsBold(l)) {
        label = l;
        break;
      }
      // Rows of a table have more than one column.
      if (lines.some((o) => o !== l && sameRow(o, l))) break;
      address.push(l);
      last = l;
    }
    if (!label || address.length < 2 || address.length > 12) continue;
    const steps = address.slice(1).map((l, i) => address[i].y - l.y);
    const pitch = Math.min(...steps);
    if (pitch < 0.9 * address[0].size || steps.some((s) => Math.abs(s / pitch - Math.round(s / pitch)) > 0.1)) continue;
    const below: TextLine[] = [];
    let bottom = label.y;
    for (const l of lines.filter((o) => o.y <= label!.y + 0.1)) {
      if (bottom - l.y > 1.5 * pitch) break;
      below.push(l);
      bottom = l.y;
    }
    return { heading, address, below, pitch, right };
  }
  return null;
}

/** One word of capitals and digits, with three digits or more: a passport or identity card ("X1A23B45"). */
const DOCUMENT = /^(?=(?:\D*\d){3})[A-Z\d]{7,12}$/;

/** "NL000000000B00", "CHE-000.000.000 MWST", "00000000", the number of a guest's document: not a name, street or postcode. */
export function isCompanyNumber(text: string): boolean {
  if (DOCUMENT.test(text.trim())) return true;
  const s = text.replace(/\b(?:MWST|TVA|IVA|VAT|HR)\b/g, '').replace(/[^\p{L}\p{N}]/gu, '');
  const digits = s.replace(/\D/g, '').length;
  return digits >= 6 && digits >= 0.6 * s.length && !/\p{Ll}/u.test(s);
}

/** The numbers above the name, and everything from the name on. */
export function splitAddress(lines: string[]): { numbers: string[]; rest: string[] } {
  const first = lines.findIndex((l) => !isCompanyNumber(l));
  const n = first < 0 ? lines.length : Math.min(first, 2);
  return { numbers: lines.slice(0, n), rest: lines.slice(n) };
}
