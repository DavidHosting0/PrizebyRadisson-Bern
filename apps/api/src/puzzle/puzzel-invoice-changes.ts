import { bareNumber, emmaAddress } from '../invoice-pdf/emma-address';
import { isCompanyNumber, splitAddress } from '../invoice-pdf/emma-form';
import { InvoicePdfError, changeRecipient, cleanRecipient, readInvoice, type InvoiceView } from '../invoice-pdf/invoice-pdf';
import type { Known } from '../invoice-pdf/invoice-recipient';
import type { ChangeField, GuestRequest, InvoiceChange } from './puzzel-guest-request';
import { isChannel } from './puzzel-sender-check';

/**
 * Which of the guest's wishes are written into the invoice PDF, and which have
 * to be changed in the hotel system. Only who the invoice is made out to goes
 * into the PDF (name, company, address, VAT number, reference). Amounts,
 * dates, charges and payments are bookkeeping: they are changed in EMMA, and
 * the invoice is fetched again afterwards.
 */

const PDF_FIELDS: ChangeField[] = ['recipient_name', 'company_name', 'address', 'vat_number', 'reference'];
/** Not on the invoice at all: where to send it. */
const NOT_ON_INVOICE: ChangeField[] = ['billing_email'];

const FIELD_NAME: Record<ChangeField, string> = {
  recipient_name: 'Empfänger',
  company_name: 'Firma',
  address: 'Adresse',
  vat_number: 'USt-Nummer',
  guest_name: 'Gastname',
  reference: 'Referenz',
  billing_email: 'Rechnungs-E-Mail',
  split: 'Aufteilung',
  remove_charge: 'Position entfernen',
  amount: 'Betrag',
  payment: 'Zahlung',
  stay_dates: 'Aufenthaltsdaten',
  other: 'Sonstiges',
};

export const inPdf = (r: Pick<GuestRequest, 'changes'>): InvoiceChange[] => r.changes.filter((c) => PDF_FIELDS.includes(c.field));

/** What has to be done in EMMA first, in German; empty when the PDF is enough. */
export function inEmma(r: Pick<GuestRequest, 'changes' | 'action'>): string[] {
  const names = r.changes.filter((c) => !PDF_FIELDS.includes(c.field) && !NOT_ON_INVOICE.includes(c.field)).map((c) => FIELD_NAME[c.field]);
  if (names.length) return [...new Set(names)];
  // The guest wants another invoice, but does not say what is different.
  if ((r.action === 'correct_and_reissue' || r.action === 'new_or_additional_invoice') && !inPdf(r).length) return ['Korrektur laut Mail'];
  return [];
}

export type RecipientProposal = {
  lines: string[];
  /** False: the invoice already shows what the guest wants. */
  changed: boolean;
  /** Why a person has to look at it first (German); empty: clear enough to do it alone. */
  doubts: string[];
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
  const changes = inPdf(request);
  const wish = (field: ChangeField): string | null => {
    const all = changes.filter((c) => c.field === field);
    const values = [...new Map(all.flatMap((c) => (c.value?.trim() ? [[squeeze(c.value), c.value.trim()] as const] : []))).values()];
    if (all.length && !values.length) doubts.push(`${FIELD_NAME[field]} ist nicht genannt`);
    if (values.length > 1) doubts.push(`${FIELD_NAME[field]} ist mehrmals verschieden genannt`);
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
  if (!newNames.length && (address || vat) && oldNames.length && isChannel(oldNames[0])) doubts.push('Der Name des neuen Empfängers fehlt');

  const hints: string[] = [];
  let place = same ? oldAddress : [];
  if (address && emma) {
    const parts = addressLines(address).filter((l) => !names.some((n) => squeeze(n) === squeeze(l)));
    const sorted = emmaAddress(parts, { vat: vat ?? (same ? numbers[0] : null), current });
    place = sorted.lines;
    if (!sorted.clear) doubts.push('Die Adresse ist unvollständig oder nicht eindeutig');
    else if (sorted.noCountry) hints.push('Das Land ist nicht genannt');
  } else if (address) {
    // People often write the company into the address as well.
    place = addressLines(address).filter((l) => !names.some((n) => squeeze(n) === squeeze(l)));
    if (!place.some((l) => /\d/.test(l))) doubts.push('Die Adresse ist unvollständig');
  } else if (!same) {
    doubts.push('Die Adresse des neuen Empfängers fehlt');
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
  return { lines: changed ? lines : current, changed, doubts: [...new Set(doubts)], hints };

  function emmaProposal(): RecipientProposal {
    // The company number below the VAT number stays with the same company.
    const top = vat ? [bareNumber(vat), ...(same ? numbers.slice(1) : [])] : same ? numbers : [];
    if (vat && !isCompanyNumber(top[0])) doubts.push('Die USt-Nummer ist nicht eindeutig');
    const ref = reference ? [REF_LINE.test(reference) ? reference : `Ref.: ${reference}`] : same ? oldRef : [];
    const next = [...top, ...names, ...place, ...ref];
    // Only the case of the letters differs: EMMA keeps its spelling.
    const asWanted = next.map(squeeze).join('\n') === current.map(squeeze).join('\n');
    const wants = newNames.length + (address ? 1 : 0) + (vat ? 1 : 0) + (reference ? 1 : 0) > 0;
    if (wants && !current.length) doubts.push('Der Empfänger wurde auf der Rechnung nicht gefunden');
    const differs = wants && !asWanted;
    return { lines: differs ? next : current, changed: differs, doubts: [...new Set(doubts)], hints: differs ? hints : [] };
  }
}

export type EditOutcome =
  /** note: what was changed, for the person who checks; null when the invoice already was as wanted. */
  | { ok: true; pdf: Buffer; note: string | null }
  | { ok: false; why: string };

const show = (s: string) => `«${s.length > 40 ? `${s.slice(0, 39)}…` : s}»`;

/** Write the guest's wishes into one invoice, if that is clear; otherwise say why a person has to. */
export async function applyWishes(pdf: Buffer, request: Pick<GuestRequest, 'changes'>, known: Known): Promise<EditOutcome> {
  if (!inPdf(request).length) return { ok: true, pdf, note: null };
  try {
    const view: InvoiceView = await readInvoice(pdf, known);
    const current = view.recipient;
    const proposal = proposeRecipient(current?.lines ?? [], request, current?.emma);
    if (proposal.doubts.length) return { ok: false, why: proposal.doubts.join('; ') };
    if (!proposal.changed) return { ok: true, pdf, note: null };
    if (!current?.sure) return { ok: false, why: 'Der Empfänger ist auf der Rechnung nicht eindeutig zu erkennen' };
    const lines = cleanRecipient(proposal.lines);
    const changed = await changeRecipient(pdf, { lineIds: current.lineIds, lines }, known);
    const name = (current.emma && splitAddress(lines).rest[0]) || lines[0];
    const detail = squeeze(name) === squeeze(current.name) ? `Angaben zu ${show(name)} geändert` : `Empfänger ${show(name)} statt ${show(current.name)}`;
    const hints = proposal.hints.map((h) => ` ${h}.`).join('');
    const also = view.alsoNamed.length ? ` Der alte Name steht noch an anderer Stelle: ${show(view.alsoNamed[0])}.` : '';
    return { ok: true, pdf: changed, note: `${detail}.${hints}${also}` };
  } catch (e) {
    if (e instanceof InvoicePdfError) return { ok: false, why: e.message.replace(/\.$/, '') };
    throw e;
  }
}
