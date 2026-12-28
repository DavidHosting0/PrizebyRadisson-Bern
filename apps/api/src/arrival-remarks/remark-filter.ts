import { parseHrsAddressLine } from '@housekeeping/shared';

/**
 * Sorts the remarks of an EMMA reservation, so Claude only gets what a person wrote.
 * Built from the 17,800 reservations stored in 2026 (scripts/remarks-report.cjs):
 *  - texts the booking agencies add by themselves are dropped, piece by piece, because they
 *    stand in the same line as guest wishes ("Ruhiges Zimmer bitte;Genius booking;Non-Smoking");
 *  - late arrival, rooms close together and early check-in come as fixed sentences and are
 *    recognised here, without AI;
 *  - parking wishes and paid Oaky extras never go further;
 *  - HRS billing addresses are shown in EMMA by the panel extension, not here.
 */
export type RemarkFilterInput = {
  /** Reservations.TMS4CRemark: the agency's and guest's text. */
  agencyText: string | null;
  /** Remarks.Text: "MAIN: … TMS4C: … GEN: …"; its TMS4C part is cut off at about 255 characters. */
  remarksText: string | null;
  /** Booking channel, e.g. "HRS PAY GMBH". */
  clientName: string | null;
  guestNames: Array<string | null | undefined>;
};

export type RemarkFindings = {
  /** Arrival from 22:00 on or after midnight, e.g. "23:00–00:00". */
  lateArrival: string | null;
  roomsTogether: boolean;
  earlyCheckIn: boolean;
  /** What is left of the guest's or agency's text. */
  guestText: string | null;
  /** What is left of the hotel's own notes. */
  hotelText: string | null;
};

/** Arrivals from this hour on count as late. */
export const LATE_ARRIVAL_FROM_HOUR = 22;
/** Arrivals before this hour are arrivals after midnight. */
const NIGHT_ENDS_HOUR = 6;

const ROOMS_TOGETHER = /This guest would like the rooms in this booking[^.;|\n]*\.?/gi;
const EARLY_CHECK_IN = /Please ensure early check-?in if possible\.?/gi;
const ARRIVAL_TIME =
  /Approximate time of arrival:\s*between\s+(\d{1,2})[:.](\d{2})\s*(am|pm)?\s*(?:hours\s*)?and\s+(\d{1,2})[:.](\d{2})\s*(am|pm)?(?:\s*hours)?(\s*\(?the next day\)?)?\.?/gi;

/** Automatic phrases that can stand anywhere in a line: cut out, the rest stays. */
const AUTOMATIC_PHRASES: RegExp[] = [
  /Check Connectivity comments/gi,
  /Get "?Ignore"? from the channel/gi,
  /See notes for profile information/gi,
  /You have received a virtual credit card for this reservation\.?\s*/gi,
  /You may charge it as of\s*\d{4}-\d{2}-\d{2}\.?/gi,
  /You may charge it as of\s*\d{1,2}[./]\d{1,2}[./]\d{2,4}\.?/gi,
  /Approximate time of arrival:[^;|\n]*/gi,
  /This guest has requested a receipt for their stay\.?/gi,
  /I'm traveling for business and I might use a business credit card\.?/gi,
  /For more info, check your settings in Booking\.com extranet\.?/gi,
  // Paid Oaky extras.
  /(?:- )?OAKY Remark:[^\n]*?booked by Oaky\.?/gi,
  /Make sure Guest is agree\.?/gi,
  /(?:- )?Purchased [^\n]*? for guest with reservation code \S+/gi,
  /Quantity:\s*\d+,\s*price:\s*[\d.]+(?:,\d+)?(?:,\s*reservation date:\s*[\d./-]+)?/gi,
  /Child\s?ages?:\s*[\d,\s]+/gi,
  // Trip.com.
  /VCC Amount:[^;|\n]*?\(EML:[^)]*\)/gi,
  /Please charge VCC between[^;|\n]*?\(local time\)\.?(?:\s*\(EML:[^)]*\))?/gi,
  /P:[\p{L} ]+ member \d+% off\([^)]*\)/giu,
  /Guests? searching number for booking[^;|\n]*/gi,
  /travel purpose=\w+/gi,
  /Please see [^,|;\n]*Central for full information to generate an invoice\.?/gi,
  /payment type=affiliate virtual card/gi,
  /(?:AuthorizedExpenses|AuthorizingCompany|CardContactEmail|CardContactPhone|PaymentAllowablePeriodStart|PaymentAllowablePeriodEnd)=[^,|;\n]*/gi,
  // Followed by the guests as "LI/MEI,WANG/HAO".
  /need non-smoking room[A-Z/, ]*/g,
  // Agoda's tick list; its free text stands after "AdditionalNotes:".
  /\b(?:LargeBed|TwinBeds|NonSmoke|QuietRoom|HighFloor|LowFloor)\b,?/g,
  /AdditionalNotes:(?:\s*\.)?/g,
];

const BED = String.raw`(?:king(?:[ -]?size)?|queen(?:[ -]?size)?|twin|double|single|full|sofa)`;

/** Pieces that are automatic as a whole. Checked against the trimmed piece. */
const AUTOMATIC_PIECES: RegExp[] = [
  /Genius booking/,
  /Genius Free Room Upgrade booking.*/,
  /(?:non?|kein)?[- ]?\s?smok(?:ing|e|er)(?: room)?|no[- ]?smoking(?: room)?|smoke-free treatment required/,
  /rate rewrite by.*/,
  /(?:EFR|(?:Blue|Gold|Silver|Platinum) - MOD HQ|HQ Mobile App Offer[\w -]*|\d+% - Limited Time Deal - [\w ()./-]*|DO NOT EDIT - Loaded by.*)(?:,\s*(?:EFR|(?:Blue|Gold|Silver|Platinum) - MOD HQ|HQ Mobile App Offer[\w -]*|\d+% - Limited Time Deal - [\w ()./-]*|DO NOT EDIT - Loaded by.*))*/,
  /For cancell?ation and no-show fees,? please visit extranet/,
  /Collect payment from guests? at your property/,
  /DO NOT CHARGE CREDIT CARD/,
  /(?:Please|Pls\.?) use the provided (?:virtual )?(?:credit )?card (?:to charge the booking|for payment.*)/,
  /pre-?pa(?:y|id)/,
  /billing address refer to email/,
  /Billing details will follow by (?:e-?mail|fax).*/,
  /CC GTD Only|GTD CC TO CHARGE.*|PAYMENT BY TRAVEL AGENCY/,
  /Bezahlung mit AirPlus (?:Kreditkarte|KK)/,
  /W(?:ae|ä)hrend des Aufenthaltes sind ausschlie(?:ss|ß)lich Kartenzahlungen m(?:oe|ö)glich/,
  /During your stay,? only card payments are possible/,
  /prizeotel (?:is a cashless hotel|ist ein bargeldloses Hotel)/,
  /.*\bbooking id\b[\s:#]*[\w-]+/,
  /G\d+ - .*AUTH FOR[- ]ROOM AND TAX ONLY.*/,
  /Promo Description:.*/,
  /HRS Booking ?Process.*/,
  /Avoid cancellation of this booking.*|If any issues,? please avoid cancellation.*|Call HRS on.*/,
  // Free benefits of WeHotel members.
  /(?:VIP|Club|Premium) member:.*/,
  // Bed type and standard wishes the agencies send from a tick list.
  /BED PREFERENCE:.*/,
  new RegExp(String.raw`(?:\d+\s*x?\s*)?(?:extra[- ]large |large )?${BED}(?: beds?|[- ]betten|[- ]bett| size bed)?(?:\s*(?:and|or|,|\+)\s*\d*\s*${BED}(?: beds?)?)*`),
  /(?:\d+\s*)?(?:très grands? lits?|grands? lits?|camas? (?:de matrimonio grande|king(?:[ -]size)?)|lett[oi] king(?:[ -]size)?|張?特大[号號]?床|\S*特大床|\S*킹사이즈\s?침대\s?\d*개?)/,
  /(?:\d+\s*)?(?:adet )?(?:en B(?:ü|u)y(?:ü|u)k Boy )?\(?King\)? Yatak/,
  /\(EML:.*/,
  /(?:Quiet room(?: preferred)?|Away from elevator|Near elevator|No corner room|Smoke-free treatment required|Luggage storage)(?:,\s*(?:Quiet room(?: preferred)?|Away from elevator|Near elevator|No corner room|Smoke-free treatment required|Luggage storage))*/,
];
const AUTOMATIC_PIECE = new RegExp(`^(?:${AUTOMATIC_PIECES.map((r) => r.source).join('|')})[.!]?$`, 'iu');

/** The agencies' text is sometimes cut off: "…;Non-Smo". The last piece may be the start of one of these. */
const CUT_OFF_PHRASES = [
  'Genius booking',
  'Genius Free Room Upgrade booking to attract top genius guests.',
  'Non-Smoking',
  'ChildAges:',
  'rate rewrite by',
  'You have received a virtual credit card for this reservation.You may charge it as of',
  'You may charge it as of',
  'Approximate time of arrival: between',
  'This guest has requested a receipt for their stay.',
  'For more info, check your settings in Booking.com extranet.',
  'For cancellation and no-show fees, please visit extranet',
  'Collect payment from guests at your property.',
  "I'm traveling for business and I might use a business credit card.",
  'Please charge VCC between',
  'Please use the provided card to charge the booking.',
  'Guests searching number for booking',
  'prepay',
  'VCC Amount:',
].map((p) => p.toLowerCase());

/** Greetings and thanks on their own (accents and broken umlauts are normalised before). */
const COURTESY = new RegExp(
  `^(?:(?:${[
    'hello',
    'hi',
    'hey',
    'dear (?:sirs?|madam|sir or madam|team|hotel(?: team)?|all)',
    'good (?:morning|day|afternoon|evening)',
    'guten (?:tag|morgen|abend)',
    'gruezi(?: mitenand)?',
    'hallo(?: zusammen| liebes (?:hotel-?)?team)?',
    'liebes (?:hotel[- ]?)?team',
    'sehr geehrte damen und herren',
    'bonjour|bonsoir|salut|madame,? monsieur',
    'hola|buenos dias|buenas (?:tardes|noches)',
    'buongiorno|buonasera|salve',
    '(?:many |kind )?thanks(?: a lot| so much| in advance| again)?',
    'thank you(?: (?:very|so) much)?(?: in advance)?',
    '(?:kind|best|warm|many)? ?regards',
    'sincerely|cheers',
    '(?:vielen |herzlichen |besten |lieben |vielen herzlichen )?dank(?: (?:im|zum) ?voraus)?',
    'danke(?: (?:schon|sehr|vielmals|im voraus))*',
    'ich danke ihnen im ?voraus',
    '(?:mit )?(?:freundlichen?|lieben?|besten?|herzlichen?|viele|schone)? ?gruss(?:en?)?',
    'merci(?: beaucoup| d.avance)*(?: et bonne (?:soiree|journee))?',
    'cordialement|bien a vous|salutations',
    'muchas gracias|gracias|saludos',
    'grazie(?: mille)?|cordiali saluti',
    'obrigad[oa]|tesekkurler',
    'dziekuje|pozdrawiam',
  ].join('|')})[\\s,.!&:)-]*(?:und |and |et |y |e )?)+$`,
);

/* ---------- Parking ---------- */

/** Any way to say parking or charging a car; checked on normalised text. */
const PARKING =
  /parkpl[aeo]|parkier|parkgeb|parkhaus|parkfeld|parkmogl|parkgelegen|parking|parcheggi|parken|geparkt|\bpark (?:our|my|the|a|his|her|one|two|\d)|\bto park\b|car ?park|parc(?:ar|heggiare)\b|aparc|estacionam|stationn|parkeer|otopark|einstell(?:platz|halle)|stellpl[a]|abstellpl[a]|stehen lassen|garage|garagiste|парк[іо]в|парковк|停车|停車|駐車|주차|(?:re)?charging (?:station|point|possib)|recharge station|charge (?:my|our|the) (?:car|ev)|ladestation|ladesaule|wallbox|borne de recharge/;
/** The car itself; alone it only says "I come by car". */
const CAR =
  /\b(?:auto|autos|wagen|pkw|car|cars|voiture|coche|macchina|e-auto|elektroauto|electric (?:car|vehicle)|campervan|wohnmobil|motorbike|motorrad|motorcycle|sprinter)\b/;
/** Who pays the parking is about the bill, not a wish. */
const COST_COVER =
  /kostenubernahme|kosten ubernommen|(?:diese|die|alle) kosten|ubernommen|ubernimmt|\bku\b|\bkue\b|rechnung|invoice|facture|selbstzahler|paid by|\bzahlt\b/;
/** Wishes that must survive next to a parking wish. */
const OTHER_WISH =
  /ankunft|ankommen|anreise|arriv|arrive|check|\buhr\b|\d{1,2}[:.h]\d{2}|\b\d{1,2} ?(?:am|pm)\b|spat|\blate|early|fruher|tard|tarde|bett|\bbeds?\b|\bcot\b|crib|\blits?\b|\blett[oi]\b|cama|kind|child|baby|bebe|enfant|bambin|hund|\bdogs?\b|\bpets?\b|chien|perro|\bcane\b|katze|\bcat\b|ruhig|quiet|calm|silen|tranquil|high|floor|etage|stock|\bview\b|aussicht|balkon|allerg|gluten|vegan|vegetar|halal|kosher|rollstuhl|wheelchair|mobility|handicap|barrier|disab|behinder|krank|surgery|operation|pregnan|schwanger|birthday|geburtstag|anniversa|honeymoon|hochzeit|breakfast|fruhst|dejeuner|luggage|gepack|baggage|bagage|nichtraucher|connecting|nebeneinander|\bneben\b|next to|\bnear\b|close to|zusammen|together|shuttle|firma|company|rechnung|invoice|schlussel|\bkey\b/;
/** Only a time of day; next to a parking wish it says when the car comes. */
const ONLY_TIME = /^(?:um |ab |at |from |von )?\d{1,2}(?:[:.h]\d{2})? ?(?:uhr|am|pm|h)?$/;
/** What makes a sentence about coming by car worth reading. */
const CAR_AND_MORE = /\d{1,2}[:.h]\d{2}|\d ?(?:uhr|am|pm)\b|spat|\blate|\btard|kind|child|baby|hund|\bdogs?\b|chien|perro/;
/** Reasons that matter even inside the parking clause ("Parkplatz nahe am Eingang wegen Gehbehinderung"). */
const HEALTH = /rollstuhl|wheelchair|fauteuil roulant|behinder|handicap|disab|mobility|surgery|krank|pregnan|schwanger/;

/** Lower case without accents. */
function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/[’`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Booking.com tears umlauts out of the word ("Parkpl a tze", "fr u hst u ck", "Gr u sse"): joined again. */
function rejoined(text: string): string {
  return text.replace(/(?<=\p{L}) ([aeiou]|ss)(?: (?=\p{L})|(?=$|[\s.,!?;:]))/gu, '$1');
}

function says(pattern: RegExp, text: string): boolean {
  const p = plain(text);
  return pattern.test(p) || pattern.test(rejoined(p));
}

/** "&amp;" would otherwise be split at its semicolon. */
function decodeEntities(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, name: string) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" })[name]!,
  );
}

function hasLetters(text: string): boolean {
  return /\p{L}/u.test(text);
}

function tidy(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:.|*&+-]+/, '')
    .replace(/[\s,;:|*&+-]+$/, '')
    .trim();
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(hasLetters).length;
}

function sentencesOf(text: string): string[] {
  return text.split(/(?<=[!?])\s*|(?<=\p{L}{3}\.|\d\.)\s+(?=[\p{Lu}¿¡])|(?<=\p{Ll}{3}\.)(?=\p{Lu}\p{Ll})/u).map((s) => s.trim()).filter(Boolean);
}

/** The sentence without its parking wish; '' when nothing else is in it. */
function withoutParking(sentence: string): string {
  const parking = says(PARKING, sentence);
  if (!parking && !says(CAR, sentence)) return sentence;
  if (says(COST_COVER, sentence) && !says(CAR, sentence)) return sentence;
  const clauses = sentence.split(/[,:;()]+|\s(?:und|and|et|sowie|oder|or|aber|but|plus|\+|&)\s/i).map(tidy).filter(hasLetters);
  return clauses
    .filter((clause) => {
      if (says(PARKING, clause)) return says(HEALTH, clause);
      if (says(CAR, clause)) return says(CAR_AND_MORE, clause) || says(HEALTH, clause);
      if (says(ONLY_TIME, clause)) return false;
      // Around a parking wish only another wish counts, not "we need" or "is it free".
      return says(OTHER_WISH, clause) || wordCount(clause) >= 6;
    })
    .join(', ');
}

function nameTokens(names: RemarkFilterInput['guestNames']): Set<string> {
  const tokens = new Set<string>();
  for (const name of names) {
    for (const token of rejoined(plain(name ?? '')).split(/[^\p{L}\d]+/u)) if (token.length > 1) tokens.add(token);
  }
  return tokens;
}

function isOnlyName(text: string, names: Set<string>): boolean {
  if (!names.size) return false;
  const tokens = rejoined(plain(text)).split(/[^\p{L}\d]+/u).filter((t) => t && !/^(?:und|and|&|mr|mrs|ms|herr|frau)$/.test(t));
  return tokens.length > 0 && tokens.every((t) => t.length === 1 || names.has(t));
}

function cutPhrases(text: string): string {
  let out = text;
  for (const phrase of AUTOMATIC_PHRASES) out = out.replace(phrase, ' ');
  return out;
}

/** What a person wrote in this piece, without courtesy, names and parking. */
function personalPart(piece: string, names: Set<string>): string {
  let parkingDropped = false;
  const kept: string[] = [];
  for (const sentence of sentencesOf(piece)) {
    const text = tidy(sentence);
    if (!hasLetters(text) || AUTOMATIC_PIECE.test(text)) continue;
    if (COURTESY.test(rejoined(plain(text))) || COURTESY.test(plain(text)) || isOnlyName(text, names)) continue;
    const rest = withoutParking(sentence);
    if (rest !== sentence) {
      parkingDropped = true;
      if (!hasLetters(rest) || COURTESY.test(plain(rest)) || isOnlyName(rest, names)) continue;
      kept.push(rest);
    } else kept.push(sentence.trim());
  }
  const text = kept.join(' ').trim();
  // "Is it free?" after a parking question belongs to the parking question.
  if (parkingDropped && wordCount(text) <= 8 && !says(OTHER_WISH, text)) return '';
  return text;
}

type LateArrival = { sort: number; label: string };

function findLateArrival(text: string): string | null {
  let latest: LateArrival | null = null;
  for (const m of text.matchAll(ARRIVAL_TIME)) {
    const minutes = (hour: string, minute: string, half: string | undefined) => {
      let h = Number(hour) % 24;
      if (half) h = (h % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
      return h * 60 + Number(minute);
    };
    const from = minutes(m[1]!, m[2]!, m[3]);
    const to = minutes(m[4]!, m[5]!, m[6]);
    const night = from < NIGHT_ENDS_HOUR * 60;
    // "the next day" also stands after 23:00–00:00, where only the end is on the next day.
    if (!night && from < LATE_ARRIVAL_FROM_HOUR * 60) continue;
    const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
    const found = { sort: night ? from + 1440 : from, label: `${clock(from)}–${clock(to)}${night ? ' (nach Mitternacht)' : ''}` };
    if (!latest || found.sort > latest.sort) latest = found;
  }
  return latest?.label ?? null;
}

/** Remarks.Text by its labels. Text before the first label counts as the hotel's own. */
export function splitRemarksText(text: string | null): { main: string; agency: string; general: string } {
  const parts = { main: '', agency: '', general: '' };
  let current: keyof typeof parts = 'main';
  for (const line of (text ?? '').split(/\r?\n/)) {
    const label = /^\s*(MAIN|TMS4C|GEN):\s?(.*)$/.exec(line);
    if (label) current = label[1] === 'MAIN' ? 'main' : label[1] === 'TMS4C' ? 'agency' : 'general';
    parts[current] += `${label ? label[2] : line}\n`;
  }
  return parts;
}

function filterAgencyText(text: string, input: RemarkFilterInput, names: Set<string>): string | null {
  const kept: string[] = [];
  const pieces = cutPhrases(text).split(/[\n\r;|]+/).map(tidy).filter(hasLetters);
  pieces.forEach((piece, i) => {
    if (AUTOMATIC_PIECE.test(piece)) return;
    if (i === pieces.length - 1 && piece.length >= 3 && CUT_OFF_PHRASES.some((p) => p.startsWith(piece.toLowerCase()))) return;
    if (parseHrsAddressLine(piece, input.clientName)) return;
    const personal = personalPart(piece, names);
    // Several rooms in one booking repeat the same text.
    if (personal && !kept.includes(personal)) kept.push(personal);
  });
  return kept.join('\n') || null;
}

/** The hotel's own notes keep their lines: in group notes the lines belong together. */
function filterHotelText(text: string, names: Set<string>): string | null {
  const kept: string[] = [];
  for (const raw of cutPhrases(text).split(/[\n\r]+/)) {
    const line = tidy(raw);
    if (!hasLetters(line) || AUTOMATIC_PIECE.test(line) || isOnlyName(line, names)) continue;
    if (COURTESY.test(rejoined(plain(line)))) continue;
    const rest = tidy(withoutParking(line));
    if (hasLetters(rest)) kept.push(rest);
  }
  return kept.join('\n') || null;
}

export function filterRemarks(input: RemarkFilterInput): RemarkFindings {
  const parts = splitRemarksText(decodeEntities(input.remarksText ?? ''));
  const agency = input.agencyText?.trim() ? decodeEntities(input.agencyText) : parts.agency;
  const names = nameTokens(input.guestNames);
  const found = (pattern: RegExp) => {
    pattern.lastIndex = 0;
    return pattern.test(agency);
  };
  return {
    lateArrival: findLateArrival(agency),
    roomsTogether: found(ROOMS_TOGETHER),
    earlyCheckIn: found(EARLY_CHECK_IN),
    guestText: filterAgencyText(agency.replace(ROOMS_TOGETHER, ' ').replace(EARLY_CHECK_IN, ' '), input, names),
    hotelText: filterHotelText(`${parts.main}\n${parts.general}`, names),
  };
}
