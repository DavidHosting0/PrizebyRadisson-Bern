/** Which reservation is open in EMMA, judged by the address alone. */
import { EMMA_HOTEL_ID } from './emma-odata';

function values(text: string, pattern: RegExp): Set<string> {
  return new Set([...text.matchAll(pattern)].map((m) => m[1]));
}

/**
 * Number of the one reservation the address names, else null. Never a number found on
 * the page: lists and other windows show many, and a wrong one would print the
 * registration card of another guest. Null also for a reservation of another hotel.
 */
export function reservationInAddress(address: string): string | null {
  let text = address;
  try {
    text = decodeURIComponent(address);
  } catch {
    // A lone "%" somewhere: take the address as it is.
  }
  const hotels = values(text, /\bHotelId[=:]['"]?([A-Za-z0-9]+)/gi);
  if ([...hotels].some((hotel) => hotel.toUpperCase() !== EMMA_HOTEL_ID)) return null;
  const numbers = values(text, /\bReservationId[=:]['"]?0*([1-9]\d{5,9})(?!\d)/gi);
  return numbers.size === 1 ? [...numbers][0] : null;
}
