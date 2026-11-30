import type {
  EmmaUpdateCard,
  EmmaUpdateCharge,
  EmmaUpdateDossier,
  EmmaUpdateFolio,
  EmmaUpdateGuest,
  EmmaUpdatePreAuth,
  EmmaUpdateWarning,
  ReservationEmmaDetailBundle,
  ReservationEmmaFolioBundle,
} from '@housekeeping/shared';
import {
  formatHotelDateOnly,
  formatOutstandingAmount,
  normalizeFolioId,
  parseEmmaAmount,
  rehydrateFolioBundle,
  resolveOutstandingBalance,
} from '@housekeeping/shared';
import { normalizeEmmaRoomNumber } from '../emma/emma-room-status-sync';
import {
  parseEmmaDateToIso,
  type ReservationSensitivePayload,
} from '../reservations/reservation-sensitive';

const PAN_LIKE = /^\d{13,19}$/;

export type EmmaUpdateSnapshotInput = {
  reservationId: string;
  roomId: string | null;
  arrivalDate: Date | null;
  departureDate: Date | null;
  nightsStay: number | null;
  roomType: string | null;
  mealPlan: string | null;
  numPax: number | null;
  sensitive: ReservationSensitivePayload | null;
  detail: ReservationEmmaDetailBundle | null;
  folio: ReservationEmmaFolioBundle | null;
  warning: EmmaUpdateWarning | null;
  refreshedAt: string;
};

function str(value: unknown): string | null {
  if (value == null || value === '') return null;
  const s = String(value).trim();
  return s || null;
}

function pick(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = str(row[key]);
    if (value) return value;
  }
  return null;
}

function dateOnly(value: unknown): string | null {
  const iso = parseEmmaDateToIso(value);
  if (!iso) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(iso);
  return match ? match[1] : iso;
}

function money(value: unknown, currency: string | null): string | null {
  const raw = str(value);
  if (!raw) return null;
  const amount = parseEmmaAmount(raw);
  if (amount == null) return raw;
  return formatOutstandingAmount(amount, currency);
}

function dropPan(value: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\s/g, '');
  if (PAN_LIKE.test(digits)) return null;
  return value;
}

function isTruthy(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const s = value.trim().toLowerCase();
    return s === 'true' || s === 'x' || s === '1' || s === 'yes';
  }
  return false;
}

function isMainGuest(row: Record<string, unknown>): boolean {
  if (isTruthy(row.MainGuest)) return true;
  return str(row.GuestId) === '01';
}

function displayGuestName(guest: Pick<EmmaUpdateGuest, 'name' | 'firstName' | 'surname'>): string | null {
  if (guest.name) return guest.name;
  const joined = [guest.firstName, guest.surname].filter(Boolean).join(' ').trim();
  return joined || null;
}

function mapGuest(row: Record<string, unknown>): EmmaUpdateGuest {
  return {
    main: isMainGuest(row),
    title: str(row.Title),
    firstName: str(row.FirstName),
    surname: str(row.Surname),
    name: str(row.Name),
    mail: str(row.Mail),
    telephone: str(row.Telephone),
    mobile: str(row.Mobile),
    street: str(row.Street),
    houseNumber: str(row.HouseNumber),
    postalCode: str(row.PostalCode),
    city: str(row.City),
    country: str(row.Country),
    nationality: str(row.Nationality),
    birthDate: dateOnly(row.BirthDate),
    docType: str(row.DocType),
    docNumber: dropPan(str(row.NumDoc)),
    docExpiry: dateOnly(row.DocExpiryDate ?? row.ExpiryDate),
    vip: str(row.VIPDesc),
  };
}

function mapCard(row: Record<string, unknown>): EmmaUpdateCard | null {
  const card: EmmaUpdateCard = {
    holder: str(row.Holder),
    mask: dropPan(str(row.Mask) ?? str(row.CreditCard)),
    brand: pick(row, ['TypeDesc', 'GatewayBrand', 'Type']),
    expiry: str(row.Expiry),
    virtual: isTruthy(row.IsVCC),
  };
  if (!card.holder && !card.mask && !card.brand && !card.expiry) return null;
  return card;
}

function mapPreAuth(row: Record<string, unknown>, currency: string | null): EmmaUpdatePreAuth | null {
  const amount = money(pick(row, ['Amount', 'PreAuthAmount', 'AuthAmount']), pick(row, ['Currency']) ?? currency);
  const status = pick(row, ['StatusDesc', 'Status']);
  const date = dateOnly(row.Date ?? row.AuthDate ?? row.ProductionDate);
  if (!amount && !status && !date) return null;
  return { amount, status, date };
}

function mapCharges(
  charges: { productionDate: string | null; concept: string | null; description: string | null; amount: string | null; currency: string | null }[],
  currency: string | null,
): EmmaUpdateCharge[] {
  return charges.map((charge) => ({
    date: charge.productionDate ? dateOnly(charge.productionDate) : null,
    concept: charge.concept,
    description: charge.description,
    amount: money(charge.amount, charge.currency ?? currency),
  }));
}

function mapFolios(
  folio: ReservationEmmaFolioBundle | null,
  currency: string | null,
): EmmaUpdateFolio[] {
  if (!folio) return [];
  const bundle = rehydrateFolioBundle(folio);
  const rows = bundle.folios ?? [];
  const ids = rows
    .map((row) => normalizeFolioId(row.Id ?? row.Folio))
    .filter((id) => id.length > 0);
  const chargeIds = (bundle.charges ?? [])
    .map((charge) => normalizeFolioId(charge.folioId))
    .filter((id) => id.length > 0);
  const folioIds = ids.length > 0 ? ids : [...new Set(chargeIds)];

  return folioIds.map((folioId) => {
    const header = rows.find((row) => normalizeFolioId(row.Id ?? row.Folio) === folioId);
    const headerCurrency = str(header?.Currency) ?? currency;
    const charges = bundle.chargesByFolio?.[folioId] ?? bundle.charges.filter((charge) => normalizeFolioId(charge.folioId) === folioId);
    return {
      folioId,
      amountDue: money(header?.AmountDue, headerCurrency),
      charges: mapCharges(charges, headerCurrency),
    };
  });
}

export function buildEmmaUpdateDossier(input: EmmaUpdateSnapshotInput): EmmaUpdateDossier {
  const reservation = input.detail?.reservation ?? input.folio?.reservation ?? {};
  const currency = str(reservation.Currency);
  const guests = (input.detail?.guests ?? []).map(mapGuest).sort((a, b) => Number(b.main) - Number(a.main));
  const cards = (input.detail?.creditCards ?? [])
    .map(mapCard)
    .filter((card): card is EmmaUpdateCard => card != null);

  if (cards.length === 0 && input.sensitive) {
    const fallback = mapCard({
      Holder: input.sensitive.cardHolder,
      Mask: input.sensitive.creditCard,
      Expiry: input.sensitive.cardExpiry,
    });
    if (fallback) cards.push(fallback);
  }

  const preAuths = (input.detail?.preauthorizations ?? [])
    .map((row) => mapPreAuth(row, currency))
    .filter((row): row is EmmaUpdatePreAuth => row != null);
  if (preAuths.length === 0 && input.sensitive?.preAuthAmount) {
    const amount = money(input.sensitive.preAuthAmount, currency);
    if (amount) preAuths.push({ amount, status: null, date: null });
  }

  const main = guests.find((guest) => guest.main) ?? guests[0];
  const guestName =
    displayGuestName(main ?? { name: null, firstName: null, surname: null }) ??
    input.sensitive?.mainGuestName ??
    null;

  const roomRaw = input.roomId?.trim();
  const openBalance = resolveOutstandingBalance({
    sensitiveBalance: input.sensitive?.balance,
    folio: input.folio,
    detail: input.detail,
  }).balance;

  return {
    reservationId: input.reservationId,
    roomNumber: roomRaw ? normalizeEmmaRoomNumber(roomRaw) : null,
    guestName,
    arrivalDate: input.arrivalDate ? formatHotelDateOnly(input.arrivalDate) : '—',
    departureDate: input.departureDate ? formatHotelDateOnly(input.departureDate) : '—',
    nights: input.nightsStay,
    roomType: str(reservation.RoomTypeDesc) ?? input.roomType,
    mealPlan: str(reservation.MealPlanDesc) ?? str(reservation.MealPlan) ?? input.mealPlan,
    adults: input.numPax,
    company: input.sensitive?.companyName ?? null,
    travelAgent: input.sensitive?.travelAgent ?? null,
    rateCode: input.sensitive?.rateCode ?? str(reservation.Rate),
    rateDescription: str(reservation.RateDesc),
    currency,
    guests,
    cards,
    preAuths,
    folios: mapFolios(input.folio, currency),
    openBalance,
    warning: input.warning,
    refreshedAt: input.refreshedAt,
  };
}
