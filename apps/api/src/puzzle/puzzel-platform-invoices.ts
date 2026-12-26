import { splitAddress } from '../invoice-pdf/emma-form';
import type { InvoiceView } from '../invoice-pdf/invoice-pdf';

/**
 * Who sends the guest an invoice (the user's rules, 2026-12-26). What was paid
 * in advance through a booking platform like Expedia is on an invoice made out
 * to that platform. The hotel does not send it: the guest gets one from the
 * platform by itself, and ours shows another amount, because the platform
 * keeps its commission. What counts is only the address top left on the
 * invoice, not how the stay was booked: whatever is not made out to such a
 * platform is sent. Invoices for Booking.com are always sent, and so are those
 * for bookings made with Radisson itself. Pure functions.
 */

/**
 * The platforms, as people know them. Booking.com is missing on purpose. HRS
 * only with what the booking portal calls itself: there are companies whose
 * name starts like that.
 */
const PLATFORMS: [name: string, onInvoice: RegExp][] = [
  // Its contract companies are called Travelscape and VacationSpot.
  ['Expedia', /\b(?:expedia|travelscape|vacationspot)\b/],
  ['Hotels.com', /\bhotels\.com\b/],
  ['Agoda', /\bagoda\b/],
  ['HRS', /^hrs(?:[ .-]*(?:gmbh|group|com|de|hotel reservation.*))*$/],
  ['Airbnb', /\bairbnb\b/],
  ['Trip.com', /\b(?:trip\.com|ctrip)\b/],
  ['trivago', /\btrivago\b/],
  ['Dayuse', /\bdayuse\b/],
  ['Priceline', /\bpriceline\b/],
  ['ebookers', /\bebookers\b/],
  ['lastminute.com', /\blastminute(?:\.com)?\b/],
  ['Opodo', /\bopodo\b/],
  ['eDreams', /\bedreams\b/],
];

/** The platform this name stands for ("EXPEDIA TRAVEL" → "Expedia"), or null: the hotel sends the invoice. */
export function platformNamed(name: string | null | undefined): string | null {
  const text = (name ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  return PLATFORMS.find(([, onInvoice]) => onInvoice.test(text))?.[0] ?? null;
}

/**
 * The platform an invoice is made out to, by the address on the PDF. Where that
 * is not found, EMMA's holder name counts, but only when the invoice names that
 * platform too or has no text: EMMA has also shown Expedia as the holder of what
 * the guest paid at the hotel, on an invoice without a word of Expedia.
 */
export function platformOnInvoice(view: Pick<InvoiceView, 'recipient' | 'lines'> | null, holder: string | null | undefined): string | null {
  const to = view?.recipient;
  if (!to || !(to.sure || to.emma)) {
    const platform = platformNamed(holder);
    return !view?.lines.length || view.lines.some((l) => platformNamed(l.text) === platform) ? platform : null;
  }
  // The name, and the line below it: long names go on there.
  return splitAddress(to.lines).rest.slice(0, 2).map(platformNamed).find((p) => p) ?? null;
}

/**
 * For the list of invoices, before a PDF is read. EMMA also names the platform
 * as the holder of what the guest paid at the hotel ("Paid"), so nothing is
 * said about those; opening the invoice shows who it is made out to.
 */
export const platformInList = (i: { holder: string | null; status: string | null }): string | null =>
  /^paid$/i.test(i.status?.trim() ?? '') ? null : platformNamed(i.holder);

/** For staff (German). */
export const leftOutNote = (platform: string): string =>
  `Nicht angehängt: die Rechnung für das, was im Voraus über ${platform} bezahlt wurde. Die bekommt der Gast direkt von ${platform}.`;
