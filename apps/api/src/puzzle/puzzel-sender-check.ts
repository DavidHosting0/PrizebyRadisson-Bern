import { isOtaPlaceholderGuestEmail } from '@housekeeping/shared';
import { emailBody, type EmailBlock } from './puzzel-email-body';
import type { GuestRequest, SearchStepKind, SenderCheck, SenderReason } from './puzzel-guest-request';
import {
  companyWords,
  hasCompany,
  isConfirmationCode,
  nameWords,
  sameGuest,
  sameLastName,
  samePerson,
  sameReference,
  sameRoom,
  type ReservationCandidate,
  type ReservationContacts,
} from './puzzel-reservation-match';

/**
 * Does the person who gets the reply belong to the reservation that was found?
 * Invoices hold addresses and stay dates, so they must not go to someone who
 * only knows a name.
 *
 * This only warns, it never blocks, and only where the name is similar: then
 * the reservation of somebody else may have been found. Who has nothing in
 * common with it writes for the guest, like assistants, accounting departments
 * and travel agencies every day: no warning (the hotel's decision, 2026-12-31).
 * Pure functions.
 */

export type MailSender = {
  /** Address the reply goes to. */
  address: string | null;
  /** Name in the mail header. */
  name: string | null;
  /** Name and company in the signature, as the analysis read them. */
  signedName: string | null;
  signedCompany: string | null;
  /** Codes of booking confirmations this address wrote itself, not those in mails it only quotes. */
  codes: string[];
};

export type SenderMessage = { puzzelEmailId: number; direction: string; fromName: string | null; fromAddress: string | null; bodyText: string; bodyHtml: string | null };

const blockText = (b: EmailBlock): string => (b.kind === 'list' ? b.items.join('\n') : b.kind === 'table' ? b.rows.flat().join('\n') : b.text);

/** The hotel's own answer may name a code, and stands below the next mail of the guest: only what they wrote counts. */
function codesIn(m: Pick<SenderMessage, 'bodyText' | 'bodyHtml'>): string[] {
  const own = emailBody(m.bodyHtml, m.bodyText).blocks.map(blockText).join('\n');
  return (own.toUpperCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(isConfirmationCode);
}

/** The sender of the newest mail from outside: the reply goes to this address (see replyRecipients on the page). */
export function newestSender(messages: SenderMessage[], signed: { name: string | null; company: string | null }): MailSender | null {
  const addressOf = (m: SenderMessage) => m.fromAddress?.trim().toLowerCase() ?? '';
  const inbound = messages.filter((m) => m.direction === 'INBOUND' && addressOf(m).includes('@')).sort((a, b) => b.puzzelEmailId - a.puzzelEmailId);
  const last = inbound[0];
  if (!last) return null;
  const address = addressOf(last);
  const codes = [...new Set(inbound.filter((m) => addressOf(m) === address).flatMap(codesIn))];
  return { address, name: last.fromName?.trim() || null, signedName: signed.name, signedCompany: signed.company, codes };
}

/** Mail domains of the hotel: a colleague forwards a guest's mail. */
const HOTEL_DOMAINS = ['radissonhotels.com'];

/** Mail providers anyone can have an address with: the same domain says nothing. First label of the domain. */
const PUBLIC_MAIL = new Set(
  ('gmail googlemail outlook hotmail live msn yahoo ymail rocketmail icloud me mac aol gmx web freenet t-online arcor bluewin hispeed sunrise quickline swissonline bluemail ' +
    'proton protonmail pm tutanota tuta posteo mailbox zoho fastmail mail email inbox orange wanadoo free sfr laposte libero virgilio tiscali alice tin ' +
    'telefonica terra uol bol sapo ziggo kpnmail xs4all planet telenet skynet btinternet sky talktalk comcast verizon att cox wp o2 onet interia op seznam centrum ' +
    'yandex rambler bk list ukr i ua qq 163 126 naver daum rediffmail').split(' '),
);

/** Booking channels stand in the client field without being the guest's company; anyone can book through them. */
const CHANNELS = new Set('booking bookingcom expedia agoda trivago hrs airbnb hotels hotelscom ctrip trip tripcom radisson direct dayuse google web'.split(' ').map((w) => nameWords(w)[0]));

export const isChannel = (name: string): boolean => CHANNELS.has(nameWords(name)[0]) && !name.includes(',');

const domainOf = (address: string): string => address.slice(address.lastIndexOf('@') + 1).toLowerCase();
const underDomain = (domain: string, parent: string): boolean => domain === parent || domain.endsWith(`.${parent}`);

/** An address of the hotel itself. */
export const isHotelAddress = (address: string): boolean => HOTEL_DOMAINS.some((d) => underDomain(domainOf(address), d));

/** Automatic senders: no person behind them. */
const SYSTEM_SENDER = /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer-daemon|postmaster|notifications?|bounces?)\b/i;

/** An address that can stand for one person: not the hotel's own, not an automatic sender. */
export const isPersonalAddress = (address: string): boolean => address.includes('@') && !isHotelAddress(address) && !SYSTEM_SENDER.test(address);

/** Letters only, spelled like nameWords spells them, as one word. */
const squash = (words: string[]): string => nameWords(words.join('')).join('');

/** "nordlicht-bau.ch" or "nordlicht.ch" for "Nordlicht Bau AG": the whole name, or its beginning when that is long enough to mean something. */
function domainIsCompany(domain: string, company: string): boolean {
  const words = companyWords(company);
  if (!words.length) return false;
  const whole = squash(words);
  const starts = words.map((_, i) => squash(words.slice(0, i + 1))).filter((s) => s === whole || s.length >= 6);
  return domain
    .split('.')
    .slice(0, -1)
    .some((label) => {
      const parts = nameWords(label);
      // "nordlicht-bau-gruppe.ch" belongs to it too, "nordlicht-reisen.ch" does not.
      return starts.includes(squash(parts)) || parts.some((_, i) => squash(parts.slice(0, i + 1)) === whole);
    });
}

/** Companies on the reservation that say something about the sender: no booking channel, not a person. */
function realCompanies(c: ReservationCandidate): string[] {
  const guest = c.guestNames[0];
  return (c.companyNames ?? []).filter((name) => {
    // "LAST, FIRST": the client is a person, compared as a name. So is a client who is the guest.
    if (name.includes(',') || isChannel(name)) return false;
    return !(guest && (c.guestNames.length > 1 || guest !== name) && sameGuest(name, [guest]));
  });
}

/** Steps that look for a name around the date of the mail: the mail itself knew nothing about the stay. */
const NAME_ONLY_STEPS: readonly SearchStepKind[] = ['guestMailWindow', 'guestAfterMail', 'guestEarlier', 'otherGuestMailWindow', 'companyMailWindow', 'similarPeriod'];

/** The name before the @, when it reads like one: "nina.hofstetter". */
const localName = (address: string): string => address.slice(0, address.lastIndexOf('@')).replace(/\d+/g, ' ');

export type SenderCheckInput = {
  sender: MailSender;
  request: Pick<GuestRequest, 'reservation'>;
  /** The reservation that was found, and by which step. */
  match: ReservationCandidate;
  via: SearchStepKind;
  /** Guests and addresses stored with it; often empty. */
  contacts: ReservationContacts;
};

export function checkSender({ sender, request, match, via, contacts }: SenderCheckInput): SenderCheck | null {
  const { address } = sender;
  if (!address) return null;
  const yes = (reason: SenderReason): SenderCheck => ({ fits: true, reason });
  const no = (reason: SenderReason): SenderCheck => ({ fits: false, reason });
  const domain = domainOf(address);
  const relay = isOtaPlaceholderGuestEmail(address);

  if (sender.address && isHotelAddress(sender.address)) return yes('hotel');
  const stored = contacts.mails.map((m) => m.trim().toLowerCase()).filter((m) => m.includes('@'));
  if (stored.includes(address)) return yes('email');
  // A platform's guest address on the reservation says nothing about a private one.
  const own = stored.filter((m) => !isOtaPlaceholderGuestEmail(m));
  if (!relay && !PUBLIC_MAIL.has(domain.split('.')[0]) && own.some((m) => domainOf(m) === domain)) return yes('colleague');

  const companies = realCompanies(match);
  const claimed = [sender.signedCompany, request.reservation.companyName, sender.name].filter((x): x is string => !!x);
  if (companies.length && (claimed.some((c) => hasCompany(c, companies)) || (!relay && companies.some((c) => domainIsCompany(domain, c))))) {
    return yes('company');
  }

  // Somebody books for others and has the confirmations: each code opens only its own reservation.
  const knowsCode = (match.references ?? []).some((r) => isConfirmationCode(r) && sameReference(r, sender.codes));

  const persons = [...match.guestNames.filter((n) => !isChannel(n)), ...contacts.names];
  const names = [sender.signedName, sender.name, localName(address)].filter((x): x is string => !!x);
  if (names.some((n) => samePerson(n, persons))) {
    const knowsStay = !NAME_ONLY_STEPS.includes(via) || sameRoom(request.reservation.roomNumber, match.roomNumber);
    if (knowsStay) return yes('name');
    if (knowsCode) return yes('code');
    return no(own.length ? 'other_email' : 'name_only');
  }
  if (knowsCode) return yes('code');
  return names.some((n) => sameLastName(n, persons)) ? no('last_name') : yes('stranger');
}
