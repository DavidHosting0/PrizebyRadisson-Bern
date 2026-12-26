/**
 * An address the way EMMA prints it: street, then the postcode alone, then
 * "City - Country" with the country in the language of the invoice.
 */

const LANGUAGES = ['en', 'de', 'fr', 'it', 'es', 'nl', 'pt', 'pl', 'sv', 'da', 'nb', 'fi', 'cs', 'hu', 'tr'];
/** Where SAP's list of countries has another word than the language tables. */
const SAP_ENGLISH: Record<string, string> = { US: 'USA', TR: 'Turkey', CZ: 'Czech Republic', HK: 'Hong Kong', MO: 'Macau', BA: 'Bosnia-Herzegovina' };
const ALIASES: Record<string, string> = {
  uk: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'great britain': 'GB', grossbritannien: 'GB', usa: 'US', 'united states of america': 'US', holland: 'NL', 'the netherlands': 'NL', 'the czech republic': 'CZ',
  'republic of ireland': 'IE', 'principality of liechtenstein': 'LI', 'furstentum liechtenstein': 'LI', 'principaute de monaco': 'MC', uae: 'AE',
};
/** Prefixes people write before a postcode ("D-10115"). */
const POST_PREFIX: Record<string, string> = { CH: 'CH', D: 'DE', DE: 'DE', A: 'AT', AT: 'AT', F: 'FR', FR: 'FR', I: 'IT', IT: 'IT', L: 'LU', LU: 'LU', B: 'BE', BE: 'BE', NL: 'NL', FL: 'LI', LI: 'LI', PL: 'PL', DK: 'DK', SE: 'SE', S: 'SE', E: 'ES', ES: 'ES' };
const VAT_COUNTRIES = 'AT BE BG CY CZ DE DK EE EL ES FI FR GB HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' ');

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const nameIn = (lang: string, code: string): string | undefined => {
  try {
    return new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }).of(code);
  } catch {
    return undefined;
  }
};

let table: Map<string, { code: string; lang: string }> | null = null;
/** Every country's name in the languages above, each with the first language that has it. */
function countries() {
  if (table) return table;
  table = new Map();
  const AZ = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const none = new Set(['EU', 'EZ', 'UN', 'XA', 'XB', 'ZZ', 'QO']);
  // Codes of former countries (DD, SU) answer with today's name.
  const codes = AZ.flatMap((a) => AZ.map((b) => a + b)).filter((c) => !none.has(c) && new Intl.Locale(`und-${c}`).region === c);
  for (const lang of LANGUAGES) {
    const names = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' });
    for (const code of codes) {
      const name = names.of(code);
      if (name && !table.has(plain(name))) table.set(plain(name), { code, lang });
    }
  }
  for (const [code, name] of Object.entries(SAP_ENGLISH)) table.set(plain(name), { code, lang: 'en' });
  for (const [name, code] of Object.entries(ALIASES)) table.set(name, { code, lang: 'en' });
  return table;
}

export const countryOf = (text: string): string | null => countries().get(plain(text))?.code ?? null;
const countryName = (code: string, lang: string) => (lang === 'en' ? SAP_ENGLISH[code] : undefined) ?? nameIn(lang, code) ?? nameIn('en', code) ?? code;

/** The country a VAT number belongs to. */
export function vatCountry(vat: string | null | undefined): string | null {
  const s = (vat ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (/^CHE\d{9}/.test(s)) return 'CH';
  if (/^ATU\d{8}/.test(s)) return 'AT';
  const code = s.slice(0, 2);
  return VAT_COUNTRIES.includes(code) && /\d{6}/.test(s) ? (code === 'EL' ? 'GR' : code) : null;
}

const NUMBER = new RegExp(`(?:\\b(?:CHE|ATU|${VAT_COUNTRIES.join('|')})[ -]?)?[A-Z0-9]*\\d.*$`);
/** "UID: CHE-000.000.000 MWST" without its label; EMMA prints the bare number. */
export const bareNumber = (value: string) => (NUMBER.exec(value)?.[0] ?? value).trim();

/** The language of "AMSTERDAM - Netherlands" on the invoice; without such a line English, like most of EMMA's forms. */
function languageOf(current: string[]): string {
  for (const l of [...current].reverse()) {
    // Without a city it is only "- Switzerland".
    const hit = countries().get(plain(/(?:^|.* )- (.+)$/.exec(l)?.[1] ?? ''));
    if (hit) return hit.lang;
  }
  return 'en';
}

type Place = { zip: string; city: string; country: string | null };

function placeOf(line: string, before: string | undefined, country: string | null): (Place & { usesBefore?: boolean }) | null {
  const prefix = /^([A-Z]{1,2})[- ]+(?=\d)/.exec(line);
  const known = prefix && POST_PREFIX[prefix[1]] ? POST_PREFIX[prefix[1]] : null;
  const s = known ? line.slice(prefix![0].length) : line;
  const at = known ?? country;
  const dutch = /^(\d{4} ?[A-Z]{2})\s+(\S.*)$/.exec(s);
  if (dutch && (at === 'NL' || (!at && !/ (?:ST|LA|LE|EL|AM)$/.test(dutch[1])))) return { zip: dutch[1], city: dutch[2], country: at ?? 'NL' };
  // 3011 Bern · 10115 Berlin · 00-950 Warszawa · 1000-001 Lisboa · 114 55 Stockholm
  const first = /^(\d{3} \d{2}|\d{2}-\d{3}|\d{4}-\d{3}|\d{3,6})\s+(\D.*)$/.exec(s);
  if (first && !/^(?:\d{3} \d{2})$/.test(first[1])) return { zip: first[1], city: first[2], country: at };
  if (first && (!at || ['SE', 'CZ', 'SK', 'GR'].includes(at))) return { zip: first[1], city: first[2], country: at };
  const uk = /^(?:(.*\S),?\s+)?([A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})$/.exec(s);
  if (uk) return uk[1] ? { zip: uk[2], city: uk[1], country: at ?? 'GB' } : before ? { zip: uk[2], city: before, country: at ?? 'GB', usesBefore: true } : null;
  const irish = /^(?:(.*\S),?\s+)?([A-Z]\d[\dW] ?[A-Z0-9]{4})$/.exec(s);
  if (irish && at === 'IE') return irish[1] ? { zip: irish[2], city: irish[1], country: at } : before ? { zip: irish[2], city: before, country: at, usesBefore: true } : null;
  const state = /^(.*[^\s,]),?\s+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/.exec(s);
  if (state) return { zip: state[3], city: `${state[1]}, ${state[2]}`, country: at ?? 'US' };
  const canada = /^(.*[^\s,]),?\s+([A-Z]{2})\s+([A-Z]\d[A-Z] ?\d[A-Z]\d)$/.exec(s);
  if (canada) return { zip: canada[3], city: `${canada[1]}, ${canada[2]}`, country: at ?? 'CA' };
  return null;
}

export type EmmaAddress = {
  lines: string[];
  /** The postcode and the city were found, and nothing was left over. */
  clear: boolean;
  /** Neither the address nor the VAT number says which country it is. */
  noCountry: boolean;
};

/** Address lines as people write them, in EMMA's order. What cannot be sorted out stays as it was written. */
export function emmaAddress(parts: string[], opts: { vat?: string | null; current?: string[] } = {}): EmmaAddress {
  const lines = [...parts];
  // "NL" as the last line.
  const last = lines.at(-1) ?? '';
  let country = ['CH', 'LI', 'US', 'NO', 'TR', ...VAT_COUNTRIES].includes(last) ? (last === 'EL' ? 'GR' : last) : null;
  if (country) lines.pop();
  for (let i = lines.length - 1; i >= 0 && !country; i--) {
    country = countryOf(lines[i]);
    if (country) {
      lines.splice(i, 1);
      break;
    }
    // "Bern - Schweiz", "3011 Bern (Schweiz)", "Bern Schweiz"
    const tail = /^(.*\S)(?: - | \(|\s)([^()\d]+?)\)?$/.exec(lines[i]);
    const code = tail && countryOf(tail[2]);
    if (code && /\d/.test(tail[1])) {
      country = code;
      lines[i] = tail[1];
    }
  }
  country ??= vatCountry(opts.vat);
  for (let i = lines.length - 1; i >= 0; i--) {
    const place = placeOf(lines[i], lines[i - 1], country);
    if (!place) continue;
    const from = place.usesBefore ? i - 1 : i;
    const street = lines.slice(0, from);
    const left = lines.slice(i + 1);
    const land = place.country && countryName(place.country, languageOf(opts.current ?? []));
    return { lines: [...street, ...left, place.zip, land ? `${place.city} - ${land}` : place.city], clear: street.length > 0 && !left.length, noCountry: !land };
  }
  const land = country && countryName(country, languageOf(opts.current ?? []));
  return { lines: land ? [...lines, land] : lines, clear: false, noCountry: !land };
}
