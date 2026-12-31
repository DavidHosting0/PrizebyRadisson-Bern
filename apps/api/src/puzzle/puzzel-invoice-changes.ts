import { bareNumber, emmaAddress } from '../invoice-pdf/emma-address';
import { isCompanyNumber, splitAddress } from '../invoice-pdf/emma-form';
import { InvoicePdfError, changeRecipient, cleanRecipient, readInvoice, type InvoiceView } from '../invoice-pdf/invoice-pdf';
import type { Known } from '../invoice-pdf/invoice-recipient';
import type { ChangeField, GuestRequest, InvoiceChange } from './puzzel-guest-request';
import { isChannel } from './puzzel-sender-check';

/**
 * Which of the guest's wishes are written into the invoice PDF, and which are
 * not. Only who the invoice is made out to goes into the PDF (name, company,
 * address, VAT number, reference). Amounts, dates, charges and payments are
 * bookkeeping: only EMMA can change them. They do not hold the invoice back
 * (the user's rule, 2026-12-26: everything is prepared by itself): it is
 * attached as it is, staff see what is left, and the reply does not say that
 * it was done. What only the guest can tell, like the address of the company,
 * is asked for in the reply.
 */

const PDF_FIELDS: ChangeField[] = ['recipient_name', 'company_name', 'address', 'vat_number', 'reference'];
/** Not on the invoice at all: where to send it, and one invoice for several reservations, which the hotel does not have. */
const NOT_ON_INVOICE: ChangeField[] = ['billing_email', 'combined'];

const FIELD_NAME: Record<ChangeField, string> = {
  recipient_name: 'Empfänger',
  company_name: 'Firma',
  address: 'Adresse',
  vat_number: 'USt-Nummer',
  guest_name: 'Gastname',
  reference: 'Referenz',
  billing_email: 'Rechnungs-E-Mail',
  split: 'Aufteilung',
  combined: 'Gesamtrechnung',
  remove_charge: 'Position entfernen',
  amount: 'Betrag',
  payment: 'Zahlung',
  stay_dates: 'Aufenthaltsdaten',
  other: 'Sonstiges',
};
/** What the reply asks the guest for. */
const ASK_FOR: Partial<Record<ChangeField, string>> = {
  recipient_name: 'Name, auf den die Rechnung lauten soll',
  company_name: 'Name der Firma, auf die die Rechnung lauten soll',
  address: 'vollständige Rechnungsadresse (Strasse, Postleitzahl, Ort, Land)',
  vat_number: 'USt-Nummer der Firma',
  reference: 'Referenz oder Bestellnummer, die auf die Rechnung soll',
};

export const inPdf = (r: Pick<GuestRequest, 'changes'>): InvoiceChange[] => r.changes.filter((c) => PDF_FIELDS.includes(c.field));

/** What the PDF cannot show and only EMMA can change, in German; empty when the PDF is enough. */
export function inEmma(r: Pick<GuestRequest, 'changes' | 'action'>): string[] {
  const names = r.changes.filter((c) => !PDF_FIELDS.includes(c.field) && !NOT_ON_INVOICE.includes(c.field)).map((c) => FIELD_NAME[c.field]);
  if (names.length) return [...new Set(names)];
  // The guest wants another invoice, but does not say what is different.
  if ((r.action === 'correct_and_reissue' || r.action === 'new_or_additional_invoice') && !r.changes.length) return ['Korrektur laut Mail'];
  return [];
}

const SHORT_WISH = 60;
/** The same with what the guest wrote, one entry per wish: "Betrag (CHF 100)". */
export function leftWishes(r: Pick<GuestRequest, 'changes' | 'action'>): string[] {
  const left = r.changes.filter((c) => !PDF_FIELDS.includes(c.field) && !NOT_ON_INVOICE.includes(c.field));
  if (!left.length) return inEmma(r);
  const short = (s: string) => (s.length > SHORT_WISH ? `${s.slice(0, SHORT_WISH - 1)}…` : s);
  return [...new Set(left.map((c) => [FIELD_NAME[c.field], c.value || c.note ? `(${short((c.value || c.note)!.replace(/\s+/g, ' ').trim())})` : ''].filter(Boolean).join(' ')))];
}

export type RecipientProposal = {
  lines: string[];
  /** False: the invoice already shows what the guest wants. */
  changed: boolean;
  /** Why it cannot be written like this (German); empty: clear enough to do it alone. */
  doubts: string[];
  /** Those of the doubts that only the guest can clear up: what to ask for (German). */
  missing: string[];
  /** Worth a look, but no reason to wait (German). */
  hints: string[];
};

const squeeze = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');

const VAT_LINE = /^(?:vat|mwst|ust|uid|tva|iva|p\.? ?iva|nip|tax id|steuer)/i;
const REF_LINE = /^(?:(?:your |ihre )?ref(?:erence|erenz|-nr)?|po|p\.o\.|order|bestell\p{L}*|cost cent(?:er|re)|kostenstelle)(?:[:.#]|\s)/iu;

const FORM_WORDS = new Set(['gmbh', 'ag', 'sa', 'sarl', 'srl', 'ltd', 'limited', 'llc', 'inc', 'plc', 'bv', 'nv', 'kg', 'ohg', 'ug', 'se', 'co', 'mr', 'mrs', 'ms', 'herr', 'frau', 'dr']);
const words = (s: string) =>
  s
    .replace(/\./g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .map(squeeze)
    .filter((w) => w && !FORM_WORDS.has(w));

/** The same person or company written differently ("Muster" and "Muster AG"), so its address stays right. */
function related(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)].sort((p, q) => p.length - q.length);
  return x.length > 0 && x.every((w) => y.includes(w));
}

/** "Beispielweg 7, 3011 Bern, Schweiz": one line each. */
export function addressLines(value: string): string[] {
  const parts = value
    .split(/\r?\n|;|,(?!\d)/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const lines: string[] = [];
  for (const p of parts) {
    const last = lines.at(-1);
    // "3011" and "Bern", or "Springfield" and "IL 62701", belong together.
    if (last !== undefined && /^(?:[A-Z]{1,2}-)?\d{4,6}$/.test(last)) lines[lines.length - 1] = `${last} ${p}`;
    else if (last !== undefined && /^[A-Z]{2} \d{5}(?:-\d{4})?$/.test(p)) lines[lines.length - 1] = `${last}, ${p}`;
    else lines.push(p);
  }
  return lines;
}

/**
 * The recipient the guest asks for, starting from the one on the invoice. With
 * `emma` in the order and spelling of EMMA's own form: company numbers first
 * and without a label, the postcode alone, then "City - Country".
 */
export function proposeRecipient(current: string[], request: Pick<GuestRequest, 'changes'>, emma = false): RecipientProposal {
  const doubts: string[] = [];
  const missing: string[] = [];
  const askFor = (doubt: string, what: string) => {
    doubts.push(doubt);
    missing.push(what);
  };
  const changes = inPdf(request);
  const wish = (field: ChangeField): string | null => {
    const all = changes.filter((c) => c.field === field);
    const values = [...new Map(all.flatMap((c) => (c.value?.trim() ? [[squeeze(c.value), c.value.trim()] as const] : []))).values()];
    if (all.length && !values.length) askFor(`${FIELD_NAME[field]} ist nicht genannt`, ASK_FOR[field] ?? FIELD_NAME[field]);
    if (values.length > 1) askFor(`${FIELD_NAME[field]} ist mehrmals verschieden genannt`, `${ASK_FOR[field] ?? FIELD_NAME[field]}: welche Angabe gilt`);
    return values[0] ?? null;
  };
  const [company, person, address, vat, reference] = [wish('company_name'), wish('recipient_name'), wish('address'), wish('vat_number'), wish('reference')];

  const { numbers, rest: named } = emma ? splitAddress(current) : { numbers: [], rest: current };
  const oldNames = named.slice(0, 1);
  const rest = named.slice(1);
  const oldVat = rest.filter((l) => VAT_LINE.test(l));
  const oldRef = rest.filter((l) => REF_LINE.test(l));
  const oldAddress = rest.filter((l) => !oldVat.includes(l) && !oldRef.includes(l));

  const newNames = [company, person].filter((n): n is string => !!n).filter((n, i, all) => all.findIndex((x) => squeeze(x) === squeeze(n)) === i);
  const names = newNames.length ? newNames : oldNames;
  // Somebody else: the old address, VAT number and reference are not theirs.
  const same = !newNames.length || (oldNames.length > 0 && newNames.some((n) => related(n, oldNames[0])));

  // Made out to a booking platform, and the mail names only an address or a VAT number: those are not the platform's.
  if (!newNames.length && (address || vat) && oldNames.length && isChannel(oldNames[0])) askFor('Der Name des neuen Empfängers fehlt', 'Name (Firma oder Person), auf den die Rechnung lauten soll');

  const hints: string[] = [];
  let place = same ? oldAddress : [];
  if (address && emma) {
    const parts = addressLines(address).filter((l) => !names.some((n) => squeeze(n) === squeeze(l)));
    const sorted = emmaAddress(parts, { vat: vat ?? (same ? numbers[0] : null), current });
    place = sorted.lines;
    if (!place.some((l) => /\d/.test(l))) askFor('Die Adresse ist unvollständig', ASK_FOR.address!);
    // Written as in the mail: the guest gets what they asked for, and staff see that it could not be sorted.
    else if (!sorted.clear) hints.push('Die Adresse steht so da, wie sie in der Mail steht');
    else if (sorted.noCountry) hints.push('Das Land ist nicht genannt');
  } else if (address) {
    // People often write the company into the address as well.
    place = addressLines(address).filter((l) => !names.some((n) => squeeze(n) === squeeze(l)));
    if (!place.some((l) => /\d/.test(l))) askFor('Die Adresse ist unvollständig', ASK_FOR.address!);
  } else if (!same && (company || vat)) {
    askFor('Die Adresse des neuen Empfängers fehlt', ASK_FOR.address!);
  } else if (!same) {
    // A guest who only wants their own name on it: that is enough, a company needs its address.
    hints.push('Ohne Adresse, die Mail nennt keine');
  }
  if (emma) return emmaProposal();
  const vatLines = vat ? [VAT_LINE.test(vat) ? vat : `VAT No.: ${vat}`] : same ? oldVat : [];
  const refLines = reference ? [REF_LINE.test(reference) ? reference : `Ref.: ${reference}`] : same ? oldRef : [];
  const lines = [...names, ...place, ...vatLines, ...refLines];

  // "CH-3011 Bern" shows "3011 Bern", but "Beispielweg 71" does not show "Beispielweg 7".
  const shown = current.map(squeeze);
  const wanted = [...(address ? place : []), ...(vat ? [vat.replace(/^.*?:/, '')] : []), ...(reference ? [reference.replace(/^.*?:/, '')] : [])].map(squeeze);
  const already = newNames.every((n) => shown.includes(squeeze(n))) && wanted.every((w) => shown.some((l) => l.endsWith(w)));
  const changed = newNames.length + wanted.length > 0 && !already;
  if (changed && !current.length) doubts.push('Der Empfänger wurde auf der Rechnung nicht gefunden');
  return { lines: changed ? lines : current, changed, doubts: [...new Set(doubts)], missing: [...new Set(missing)], hints: changed ? hints : [] };

  function emmaProposal(): RecipientProposal {
    // The company number below the VAT number stays with the same company.
    const known = !!vat && isCompanyNumber(bareNumber(vat));
    const top = known ? [bareNumber(vat!), ...(same ? numbers.slice(1) : [])] : same ? numbers.slice(vat ? 1 : 0) : [];
    // Not a number as EMMA has them above the name: below the address, as the guest wrote it.
    const below = vat && !known ? [VAT_LINE.test(vat) ? vat : `VAT No.: ${vat}`] : [];
    if (below.length) hints.push('Die USt-Nummer steht so da, wie sie in der Mail steht');
    const ref = reference ? [REF_LINE.test(reference) ? reference : `Ref.: ${reference}`] : same ? oldRef : [];
    const next = [...top, ...names, ...place, ...below, ...ref];
    // Only the case of the letters differs: EMMA keeps its spelling.
    const asWanted = next.map(squeeze).join('\n') === current.map(squeeze).join('\n');
    const wants = newNames.length + (address ? 1 : 0) + (vat ? 1 : 0) + (reference ? 1 : 0) > 0;
    if (wants && !current.length) doubts.push('Der Empfänger wurde auf der Rechnung nicht gefunden');
    const differs = wants && !asWanted;
    return { lines: differs ? next : current, changed: differs, doubts: [...new Set(doubts)], missing: [...new Set(missing)], hints: differs ? hints : [] };
  }
}

/**
 * Who an invoice is made out to, for the person who checks. recipient: the
 * lines on it, empty when they cannot be read for sure. before: the lines as
 * EMMA wrote them, null when nothing was changed. hint: what to look at (German).
 */
export type OnInvoice = { recipient: string[]; before: string[] | null; hint: string | null };

export type EditOutcome =
  | { ok: true; pdf: Buffer; on: OnInvoice }
  | { ok: false; why: string };

/**
 * What the guest still has to say before this invoice can be made out as they
 * want; empty when nothing is missing, or when the guest could not help either.
 */
export async function missingForWishes(pdf: Buffer, request: Pick<GuestRequest, 'changes'>, known: Known): Promise<string[]> {
  if (!inPdf(request).length) return [];
  try {
    const { recipient } = await readInvoice(pdf, known);
    return proposeRecipient(recipient?.lines ?? [], request, recipient?.emma).missing;
  } catch (e) {
    if (e instanceof InvoicePdfError) return [];
    throw e;
  }
}

/** An invoice as it is. One that cannot be read is no reason not to send it. */
export async function onInvoice(pdf: Buffer, known: Known): Promise<OnInvoice> {
  const recipient = await readInvoice(pdf, known).then((v) => v.recipient, () => null);
  return { recipient: recipient?.sure ? recipient.lines : [], before: null, hint: null };
}

const show = (s: string) => `«${s.length > 40 ? `${s.slice(0, 39)}…` : s}»`;

/** Write the guest's wishes into one invoice, if that is clear; otherwise say why a person has to. */
export async function applyWishes(pdf: Buffer, request: Pick<GuestRequest, 'changes'>, known: Known): Promise<EditOutcome> {
  if (!inPdf(request).length) return { ok: true, pdf, on: await onInvoice(pdf, known) };
  try {
    const view: InvoiceView = await readInvoice(pdf, known);
    const current = view.recipient;
    const proposal = proposeRecipient(current?.lines ?? [], request, current?.emma);
    if (proposal.doubts.length) return { ok: false, why: proposal.doubts.join('; ') };
    if (!proposal.changed) return { ok: true, pdf, on: await onInvoice(pdf, known) };
    if (!current?.sure) return { ok: false, why: 'Der Empfänger ist auf der Rechnung nicht eindeutig zu erkennen' };
    const lines = cleanRecipient(proposal.lines);
    const changed = await changeRecipient(pdf, { lineIds: current.lineIds, lines }, known);
    const hints = proposal.hints.map((h) => `${h}.`);
    if (view.alsoNamed.length) hints.push(`Der alte Name steht noch an anderer Stelle: ${show(view.alsoNamed[0])}.`);
    return { ok: true, pdf: changed, on: { recipient: lines, before: current.lines, hint: hints.join(' ') || null } };
  } catch (e) {
    if (e instanceof InvoicePdfError) return { ok: false, why: e.message.replace(/\.$/, '') };
    throw e;
  }
}
