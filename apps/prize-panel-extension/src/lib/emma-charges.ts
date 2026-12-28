/**
 * Parking and breakfast charges for EMMA's folio: prices, days and the lines to book.
 * Only the calculation; the booking itself runs in content/emma-folio-charges-page.ts.
 */
import { addDaysIso } from './emma-dates';

/** Bern only: another hotel has other prices and possibly other charge codes. */
export const CHARGE_PRICES = { parkingNight: 22, breakfastAdult: 22, breakfastChild: 11 } as const;

/** EMMA's charge codes ("Parking other revenue TAX3", "Upgrade breakfast"). */
export const CHARGE_CONCEPT = { parking: 'PAO3', breakfast: 'UPBKFS' } as const;

export const CHARGE_MAX_COUNT = 99;

/** What the page script reads from the reservation that is open in the folio app. */
export type FolioReservation = {
  hotelId: string;
  reservationId: string;
  /** YYYY-MM-DD */
  arrival: string;
  /** YYYY-MM-DD */
  departure: string;
  adults: number;
  /** Children and babies: everyone who pays the child price. */
  children: number;
  /** False when EMMA itself does not allow new charges here. */
  canAdd: boolean;
  /** Charges with one of our codes that are already on a folio. */
  booked: Array<{ concept: string; date: string | null; quantity: number }>;
};

/** One AddCharge call; `price` is per piece. */
export type ChargeLine = { concept: string; price: number; quantity: number; date: string };

export type AddChargesResult = {
  error: null | 'reservation' | 'rejected' | 'unknown';
  /** EMMA's own words for a rejected booking. */
  message: string | null;
  /** Total EMMA reports as booked, null when it does not say. */
  amount: number | null;
};

export function stayNights(arrival: string, departure: string): number {
  const days = Math.round((Date.parse(departure) - Date.parse(arrival)) / 86_400_000);
  return Number.isFinite(days) ? Math.max(0, days) : 0;
}

/** Breakfast is in the morning: the first one is the day after arrival, the last on the day of departure. */
export function breakfastDays(arrival: string, departure: string): string[] {
  return Array.from({ length: stayNights(arrival, departure) }, (_, i) => addDaysIso(arrival, i + 1));
}

export function clampCount(n: number, min = 0): number {
  return Math.min(CHARGE_MAX_COUNT, Math.max(min, Math.round(n)));
}

/** One line with the nights as quantity. The service date does not matter for parking: today, but within the stay. */
export function parkingLines(stay: { arrival: string; departure: string }, nights: number, today: string): ChargeLine[] {
  if (nights < 1) return [];
  const date = today < stay.arrival ? stay.arrival : today > stay.departure ? stay.departure : today;
  return [{ concept: CHARGE_CONCEPT.parking, price: CHARGE_PRICES.parkingNight, quantity: nights, date }];
}

/** Per morning one line for the adults and one for the children. */
export function breakfastLines(days: string[], adults: number, children: number): ChargeLine[] {
  const concept = CHARGE_CONCEPT.breakfast;
  return [...days].sort().flatMap((date) =>
    [
      { concept, price: CHARGE_PRICES.breakfastAdult, quantity: adults, date },
      { concept, price: CHARGE_PRICES.breakfastChild, quantity: children, date },
    ].filter((line) => line.quantity > 0),
  );
}

export function linesTotal(lines: ChargeLine[]): number {
  return lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
}

export function formatChf(amount: number): string {
  return `CHF ${amount.toFixed(2)}`;
}

/**
 * Right edge (viewport px) of the free spot furthest to the right in EMMA's top bar
 * that is `width` wide, or null when nothing is free.
 */
export function freeSpotRight(
  bar: { left: number; right: number },
  taken: Array<{ left: number; right: number }>,
  width: number,
  gap = 12,
): number | null {
  let edge = bar.right - gap;
  for (const t of [...taken].sort((a, b) => b.right - a.right)) {
    if (edge - (t.right + gap) >= width) return edge;
    edge = Math.min(edge, t.left - gap);
  }
  return edge - (bar.left + gap) >= width ? edge : null;
}
