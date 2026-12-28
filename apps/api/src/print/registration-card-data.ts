import type { ReservationEmmaDetailBundle } from '@housekeeping/shared';
import { parseEmmaDateToIso } from '../reservations/reservation-sensitive';
import { EMMA_COUNTRIES } from './emma-countries';

/** What is printed on one registration card. Null = the line stays empty for the guest to fill in. */
export type RegistrationCard = {
  salutation: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  company: string | null;
  street: string | null;
  city: string | null;
  postalCode: string | null;
  country: string | null;
  nationality: string | null;
  documentNumber: string | null;
  birthDate: string | null;
  accompaniedBy: string | null;
  room: string | null;
  checkIn: string | null;
  checkOut: string | null;
  guests: string | null;
  mealPlan: string | null;
  reservation: string | null;
  totalPrice: string | null;
  paymentMethod: string | null;
  expressCheckout: string | null;
};

type Row = Record<string, unknown>;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MEAL_PLANS: Record<string, string> = { RO: 'Room Only', BB: 'Bed and Breakfast' };
const PAN_LIKE = /^\d{13,19}$/;

function text(value: unknown): string | null {
  if (value == null) return null;
  return String(value).replace(/\s+/g, ' ').trim() || null;
}

/** "19 Dec 2026" and "1 Sep 1965", as EMMA prints it. EMMA dates are calendar days at midnight UTC. */
export function cardDate(value: unknown): string | null {
  const iso = value instanceof Date ? value.toISOString() : parseEmmaDateToIso(value);
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  // SAP's empty date can arrive as year 0 or 1; that is "unknown", not a birthday.
  if (!m || Number(m[1]) < 1800) return null;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** "CH" → "Switzerland"; a code EMMA has no name for is printed as it is. */
export function countryName(value: unknown): string | null {
  const raw = text(value);
  return raw && (EMMA_COUNTRIES[raw.toUpperCase()]?.[0] ?? raw);
}

/** "CH" → "Swiss". */
export function nationalityName(value: unknown): string | null {
  const raw = text(value);
  return raw && (EMMA_COUNTRIES[raw.toUpperCase()]?.[1] ?? raw);
}

/**
 * The guest's own folio (01), as on EMMA's card. The reservation's total would also contain
 * what the booking portal pays on folio 02, and the guest must not be shown that price.
 */
export function guestTotal(folios: Row[] | null): string | null {
  const folio = folios?.find((row) => text(row.Id) === '01');
  const amount = Number.parseFloat(text(folio?.AmountTotal) ?? '');
  if (!Number.isFinite(amount)) return null;
  return [amount.toFixed(2), text(folio?.Currency)].filter(Boolean).join(' ');
}

/** Only ever the last four digits: "************1111". */
export function maskedCard(value: unknown): string | null {
  const raw = text(value)?.replace(/[\s-]/g, '') ?? '';
  if (PAN_LIKE.test(raw)) return null;
  const last = /(\d{4})$/.exec(raw)?.[1];
  return last ? `************${last}` : null;
}

/** EMMA hides some document numbers behind asterisks; those are of no use on paper. */
function unmasked(value: unknown): string | null {
  const raw = text(value);
  return raw && /[^*\s]/.test(raw) ? raw : null;
}

const upper = (value: string | null) => value && value.toUpperCase();

function isTrue(value: unknown): boolean {
  return value === true || value === 1 || /^(true|x|1|yes)$/i.test(text(value) ?? '');
}

function isMainGuest(row: Row): boolean {
  return isTrue(row.MainGuest);
}

/** EMMA calls a guest "WEB GUEST" until it knows the name. */
function isPlaceholderName(name: string): boolean {
  return /^(web guest|guest web)$/.test(name.toLowerCase().replace(/[^a-z]+/g, ' ').trim());
}

/** Null for a placeholder: then the guest writes the name by hand. */
function realName(value: unknown): string | null {
  const name = text(value);
  return name && !isPlaceholderName(name) ? name : null;
}

/** "MUSTER, ANNA", the order of EMMA's card. */
function companionName(row: Row): string | null {
  const { firstName, lastName } = splitName(row);
  return upper([lastName, firstName].filter(Boolean).join(', ') || null);
}

/** EMMA writes the whole name as "LASTNAME, Firstname" where it has no separate fields. */
function splitName(row: Row): { firstName: string | null; lastName: string | null } {
  const firstName = text(row.FirstName);
  const lastName = text(row.Surname);
  if (firstName || lastName) {
    const placeholder = isPlaceholderName([firstName, lastName].filter(Boolean).join(' '));
    return placeholder ? { firstName: null, lastName: null } : { firstName, lastName };
  }
  const name = realName(row.Name);
  if (!name) return { firstName: null, lastName: null };
  const [last, ...first] = name.split(',');
  return first.length ? { firstName: text(first.join(',')), lastName: text(last) } : { firstName: null, lastName: name };
}

/** Adults, children and babies (NumPax1–4, strings with a leading blank). */
function guestCount(reservation: Row, guestRows: number): string | null {
  let sum = 0;
  for (const key of ['NumPax1', 'NumPax2', 'NumPax3', 'NumPax4']) {
    const n = parseInt(text(reservation[key]) ?? '', 10);
    if (n > 0) sum += n;
  }
  const count = sum || guestRows;
  return count ? String(count) : null;
}

/** `folios` is null when only stored data is at hand: then the price line stays empty. */
export function buildRegistrationCard(detail: ReservationEmmaDetailBundle, folios: Row[] | null): RegistrationCard {
  const reservation = detail.reservation;
  const main = detail.guests.find(isMainGuest) ?? detail.guests.find((g) => text(g.GuestId) === '01') ?? detail.guests[0] ?? {};
  const others = detail.guests.filter((g) => g !== main);
  const title = text(main.Title);
  const { firstName, lastName } = splitName(main.FirstName || main.Surname || main.Name ? main : { Name: reservation.MainGuestName });
  const mealPlan = text(reservation.MealPlan);

  return {
    // "Other" and SAP's bare title numbers are no way to address somebody.
    salutation: title && !/^(\d+|other)$/i.test(title) ? title : null,
    firstName: upper(firstName),
    lastName: upper(lastName),
    // EMMA stores it in capitals and prints it in small letters.
    email: text(main.Mail)?.toLowerCase() ?? null,
    // The booker: a company, or the portal the booking came through.
    company: text(reservation.MainClientName),
    street: text([text(main.Street), text(main.HouseNumber)].filter(Boolean).join(' ')),
    city: text(main.City),
    postalCode: text(main.PostalCode),
    country: countryName(main.Country),
    nationality: nationalityName(main.Nationality),
    documentNumber: unmasked(main.NumDoc),
    birthDate: cardDate(main.BirthDate),
    accompaniedBy: others.map(companionName).filter(Boolean).join(' / ') || null,
    room: text(reservation.RoomId),
    checkIn: cardDate(reservation.ArrivalDate),
    checkOut: cardDate(reservation.DepartureDate),
    guests: guestCount(reservation, detail.guests.length),
    mealPlan: mealPlan && (MEAL_PLANS[mealPlan] ?? mealPlan),
    // "portal's number,hotel's number": the guest knows the first one.
    reservation: text(text(reservation.ExternalReference)?.split(',')[0]),
    totalPrice: guestTotal(folios),
    paymentMethod: maskedCard(detail.creditCards[0]?.Mask),
    // Empty on EMMA's card too: the guest fills it in.
    expressCheckout: null,
  };
}
