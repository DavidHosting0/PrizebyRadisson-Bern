import type { TextLine } from './pdf-text';

/**
 * EMMA's own invoice form. Top left, under a small bold heading, stands the
 * address, one piece per line and always in this order:
 *
 *   VAT number, company number, name, street, postcode, "City - Country"
 *
 * What a customer does not have is left out, and the rest moves up.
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
};

/** Where a line starts, spaces included. */
export const originOf = (l: TextLine) => l.runs[0].at;
const startsBold = (l: TextLine) => l.runs[0].bold;
const sameRow = (a: TextLine, b: TextLine) => Math.abs(a.y - b.y) < 0.3 * Math.min(a.size, b.size);

export function findEmmaForm(all: TextLine[], page = 0): EmmaForm | null {
  const lines = all.filter((l) => l.page === page);
  for (const heading of lines) {
    if (!startsBold(heading) || !heading.text.endsWith(':') || /\d/.test(heading.text)) continue;
    const x = originOf(heading)[0];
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
    return { heading, address, below, pitch };
  }
  return null;
}

/** "NL000000000B00", "CHE-000.000.000 MWST", "00000000": a number of the company, not a name, street or postcode. */
export function isCompanyNumber(text: string): boolean {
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
