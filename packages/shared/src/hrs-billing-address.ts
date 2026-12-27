/**
 * Billing address that HRS writes into the EMMA remark (TMS4CRemark), one line per booking:
 * "Muster AG, Hauptstrae 5, Bonn, Federal Republic of Germany, 53117".
 * HRS drops umlauts, "ß" and "/", so only the certain cases are put right here.
 */
export type HrsBillingAddress = {
  /** Company, street, "53117 Bonn", country: ready to show or copy line by line. */
  lines: string[];
};

/** Long country names as HRS writes them. */
const COUNTRIES: Array<[RegExp, string]> = [
  [/^federal republic of germany$/i, 'Deutschland'],
  [/^swiss confederation( switzerland)?$/i, 'Schweiz'],
  [/^(republic of )?austria$/i, 'Österreich'],
  [/^(principality of )?liechtenstein$/i, 'Liechtenstein'],
  [/^united kingdom of great britain( and)?( northern ireland)?$/i, 'Grossbritannien'],
  [/^(french republic|france)( france)?$/i, 'Frankreich'],
  [/^(italian republic|(republic of )?italy)( italy)?$/i, 'Italien'],
  [/^(kingdom of the )?netherlands( netherlands)?$/i, 'Niederlande'],
  [/^united states of america$/i, 'USA'],
  [/^czech republic( czechia)?$/i, 'Tschechien'],
  // Any other official name stays as written.
  [/^((\p{L}+ )?(republic|kingdom|principality|state)|grand duchy) of (the )?\p{L}.*$|^\p{L}+ republic$/iu, ''],
];

const POSTAL_CODE = /^(?=.*\d)[A-Z0-9][A-Z0-9 -]{2,9}$/i;

function countryName(part: string | undefined): string | null {
  if (!part) return null;
  for (const [pattern, name] of COUNTRIES) if (pattern.test(part)) return name || part;
  return null;
}

/** "HRS PAY GMBH", "HRS PAYMENT SOLUTIONS GMBH", … */
export function isHrsClient(clientName: string | null | undefined): boolean {
  return /^\s*hrs\b/i.test(clientName ?? '');
}

/**
 * One line of a remark as an address, or null. The country in HRS's wording proves it is one;
 * without a country it only counts in a booking of HRS.
 */
export function parseHrsAddressLine(line: string, clientName?: string | null): HrsBillingAddress | null {
  const text = line
    .replace(/\s+/g, ' ')
    // "Muster Anna booking id 123456." can stand in front of the address.
    .replace(/^.*\bbooking id\b[\s:#]*[\w-]+[.,;]?\s*/i, '')
    .replace(/[\s.,;]+$/, '')
    .trim();
  const parts = text.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;

  let postal = '';
  if (POSTAL_CODE.test(parts[parts.length - 1]!)) postal = parts.pop()!;
  const country = countryName(parts[parts.length - 1]);
  if (country) parts.pop();
  if (!parts.length) return null;
  if (!country && !(isHrsClient(clientName) && /^\d{4,6}$/.test(postal) && parts.length >= 2)) return null;

  // The town stands last and has no number; sometimes HRS leaves it out.
  const last = parts[parts.length - 1]!;
  const city = parts.length > 1 && !/\d/.test(last) ? parts.pop()! : '';
  const strasse = country === 'Schweiz' ? 'strasse' : 'straße';
  const lines = parts.map((p) =>
    p.replace(/strae\b/g, strasse).replace(/Strae\b/g, strasse.replace('s', 'S')).replace(/(^| )co (?=\p{Lu})/gu, '$1c/o '),
  );
  const town = `${postal} ${city}`.trim();
  if (town) lines.push(town);
  if (country) lines.push(country);
  return { lines };
}

/** The first billing address in the agency remark of a reservation. */
export function findHrsBillingAddress(
  remark: string | null | undefined,
  clientName?: string | null,
): HrsBillingAddress | null {
  for (const line of (remark ?? '').split(/[\n\r;|]+/)) {
    const address = parseHrsAddressLine(line, clientName);
    if (address) return address;
  }
  return null;
}
