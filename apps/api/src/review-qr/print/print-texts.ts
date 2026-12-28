import type { ReviewBottleDesign, ReviewQrPlacement, ReviewSaying } from '@housekeeping/shared';

/** One text in German (Swiss spelling) and English; every printed piece carries both. */
export type PrintText = { de: string; en: string };

/** The large line a guest reads first, matched to the place where they find the card. */
export const HEADLINES: Record<ReviewQrPlacement, PrintText> = {
  ROOM: { de: 'Gut\ngeschlafen?', en: 'Slept well?' },
  HOUSEKEEPING: { de: 'Frisch\nfür Sie.', en: 'Fresh for you.' },
  CHECKIN: { de: 'Schön, sind\nSie da.', en: 'Good to have you here.' },
  CHECKOUT: { de: 'Wie\nwar’s?', en: 'How was it?' },
  BREAKFAST: { de: 'Guten\nMorgen.', en: 'Good morning.' },
  BAR: { de: 'Zum\nWohl.', en: 'Cheers.' },
  ELEVATOR: { de: 'Kurz\nZeit?', en: 'Got a minute?' },
  OTHER: { de: 'Wie\nwar’s?', en: 'How was it?' },
};

/**
 * Booking.com only accepts a review after check-out, so cards found during the stay say so.
 * Everyone is asked for an honest opinion, nobody for a good one.
 */
export const REVIEW_ASK: { duringStay: PrintText; checkout: PrintText } = {
  duringStay: {
    de: 'Code scannen und uns nach dem Aufenthalt auf Booking.com bewerten.',
    en: 'Scan and review us on Booking.com after your stay.',
  },
  checkout: {
    de: 'Code scannen und Ihren Aufenthalt auf Booking.com bewerten.',
    en: 'Scan and review your stay on Booking.com.',
  },
};

/** Texts of the check-out cards; the classic one uses the headlines above. */
export const CHECKOUT_CARDS = {
  /** The languages of the country and English, for whoever is standing at the desk. */
  thanks: ['Danke.', 'Merci.', 'Grazie.', 'Thank you.'],
  thanksFrom: { de: 'Persönlich von', en: 'Personally from' },
  journey: { de: 'Gute\nReise.', en: 'Have a good trip.' },
  seeYou: { de: 'Bis bald\nin Bern.', en: 'See you in Bern.' },
  seeYouBack: { de: 'Wie hat es Ihnen\ngefallen?', en: 'How did you like it?' },
  twoMinutes: { de: 'Zwei Minuten\nZeit?', en: 'Two minutes to spare?' },
  stepsTitle: { de: 'So geht’s', en: 'How it works' },
  steps: [
    { de: 'Code scannen', en: 'Scan the code' },
    { de: 'Bei Booking.com anmelden', en: 'Log in to Booking.com' },
    { de: 'Aufenthalt bewerten', en: 'Review your stay' },
  ],
  /** Booking.com sends its invitation about two days after check-out. */
  stepsLater: {
    de: 'Klappt es noch nicht? Booking.com lädt Sie nach der Abreise per E-Mail ein.',
    en: 'Not possible yet? Booking.com will invite you by email after your stay.',
  },
} satisfies Record<string, PrintText | string[] | PrintText[]>;

/**
 * Sayings for table tents and posters. The English line is a joke of its own, not a translation.
 * All of them are open questions or invitations; none asks for a good review.
 */
export const SAYINGS: Record<ReviewSaying, PrintText> = {
  FLOOR: { de: 'Welche Etage\ndarf’s sein?', en: 'Which floor, please?' },
  SILENCE: { de: 'Peinliche Stille?\nEinfach scannen.', en: 'Awkward silence? Just scan.' },
  EGG: { de: 'Das Gelbe\nvom Ei?', en: 'Sunny side up?' },
  COFFEE: { de: 'Erst der Kaffee,\ndann die Meinung.', en: 'Coffee first, opinions later.' },
  VIEW: { de: 'Die Aussicht bleibt.\nDen Rest können\nwir ändern.', en: 'The view stays. The rest we can change.' },
  SHAKEN: { de: 'Geschüttelt\noder gerührt?', en: 'Shaken or stirred?' },
  PILLOW: { de: 'Das Kissen\nschweigt.\nUnd Sie?', en: 'The pillow won’t tell. Will you?' },
  SHEEP: { de: 'Wie viele\nSchäfchen\nwaren es?', en: 'How many sheep did it take?' },
  TAXI: { de: 'Erzählen Sie es\nnicht nur\nim Taxi.', en: 'Don’t just tell the taxi driver.' },
  MOUTHFUL: { de: 'Mit vollem Mund\nspricht man nicht.\nTippen geht.', en: 'Don’t talk with your mouth full. Typing is fine.' },
  UP_HERE: { de: 'Was hier oben\npassiert, darf\nauf Booking.com.', en: 'What happens up here can go on Booking.com.' },
};

export const BACK_TITLE: PrintText = { de: 'Zwei Minuten für uns?', en: 'Two minutes for us?' };

export const HOUSEKEEPING_NAME: PrintText = { de: 'Ihr Zimmer gemacht hat', en: 'Your room was made by' };

/** Second side of the table tent: catch a problem while we can still fix it. */
export const TENT_HELP: { title: PrintText; body: PrintText } = {
  title: { de: 'Fehlt\nnoch etwas?', en: 'Anything missing?' },
  body: {
    de: 'Sagen Sie es uns gleich, an der Rezeption\noder per Mail über den Code.',
    en: 'Tell us right away, at reception\nor by email with the code.',
  },
};

/** For whoever cuts out and folds the tents on the A4 sheet; guests never see it. */
export const TENT_STEPS = {
  title: 'So geht’s',
  steps: [
    { title: 'Ausschneiden', body: 'Der durchgezogenen Linie nach. Auch die zwei Schlitze in den Laschen einschneiden.' },
    { title: 'Falten', body: 'An den gestrichelten Linien nach hinten. Vorher mit Lineal und leerem Kugelschreiber nachziehen.' },
    { title: 'Stecken', body: 'Die Laschen an den Schlitzen ineinanderschieben. Kein Kleber nötig.' },
    { title: 'Hinstellen', body: 'Die Seiten wölben sich leicht nach aussen.' },
  ],
  paper: 'Papier: 200 bis 250 g/m²',
};

/** Luggage tag: one part for the bag, one for the guest. */
export const LUGGAGE_TEXTS = {
  tag: {
    title: { de: 'Nur kurz\ngeparkt.', en: 'Just parked for a bit.' },
    name: 'Name',
    ask: { de: 'Scannen und uns auf Booking.com bewerten.', en: 'Scan and review us on Booking.com.' },
  },
  slip: {
    name: { de: 'Abholschein', en: 'Claim ticket' },
    show: { de: 'Beim Abholen zeigen', en: 'Show this to collect your bag' },
    title: 'Hände frei. Kurz Zeit?',
    ask: { de: 'Scannen und auf Booking.com bewerten.', en: 'Scan and review us on Booking.com.' },
  },
  /** For whoever prints and cuts the A4 sheet; guests never see it. */
  sheet: {
    parts: 'Pink: kommt ans Gepäck. Hellrosa: Abholschein für den Gast.',
    print: 'Einseitig und in Originalgrösse (100 %) drucken. An den gestrichelten Linien schneiden, oben im Kreis lochen.',
  },
};

/** What guests take along: they have time to scan on the way. */
export const ON_THE_WAY: PrintText = { de: 'Unterwegs\nkurz Zeit?', en: 'Got a minute on the way?' };

/** Coffee cups to go. The coffee is for everyone, so nothing here links it to a review. */
export const CUPS = {
  classic: { de: 'Noch ein\nSchluck Bern.', en: 'One more sip of Bern.' },
  open: { de: 'Koffer zu.\nBecher auf.', en: 'Bag closed. Cup open.' },
  route: { de: 'Wach bis\nzur Haustür.', en: 'Awake all the way home.' },
  bear: { de: 'Bärenstark.', en: 'Strong as a bear.' },
  warm: { de: 'Ein warmer\nAbschied.', en: 'A warm goodbye.' },
  luggage: { de: 'Handgepäck.', en: 'Hand luggage.' },
  /** Stops on the line around the cup. */
  stops: [
    { de: 'Check-out', en: 'Here we go' },
    { de: 'Noch zu heiss', en: 'Still too hot' },
    { de: 'Genau richtig', en: 'Just right' },
    { de: 'Leider leer', en: 'Sadly empty' },
    { de: 'Haustür', en: 'Front door' },
  ],
  hot: { de: 'Vorsicht, heiss', en: 'Caution, hot' },
  /** Goodbye in Bernese, on one of the suitcase stickers. */
  goodbye: 'Uf Widerluege!',
} satisfies Record<string, PrintText | PrintText[] | string>;

/** For guests whose stay is not going well: a sign of care, never a request for a review. */
export const GUEST_CARD = {
  title: { de: 'Wir haben an\nSie gedacht.', en: 'We were thinking of you.' },
  from: { de: 'Persönlich von', en: 'Personally from' },
  always: { de: 'Rund um die Uhr für Sie da', en: 'Here for you around the clock' },
  /** For the front office, outside the cards. */
  sheet: 'Text in das weisse Feld tippen. Beidseitig und in Originalgrösse (100 %) drucken, dann ausschneiden.',
  field: 'Text für den Gast',
};

/** Water to go, for everyone like the coffee. The first line stays dry, the second one gets its feet wet. */
export const BOTTLES: Record<'CLASSIC' | ReviewBottleDesign, PrintText> = {
  CLASSIC: { de: 'Keine trockene\nHeimreise.', en: 'No dry trip home.' },
  BOTTLE_LIQUID: { de: 'Bleiben Sie\nflüssig.', en: 'Stay liquid.' },
  BOTTLE_TEARS: { de: 'Wir sind nah am\nWasser gebaut.', en: 'We always cry at goodbyes.' },
  BOTTLE_GIN: { de: 'Leider kein\nGin drin.', en: 'Sadly, no gin in here.' },
  BOTTLE_THIRST: { de: 'Durst ist\nschlimmer als\nHeimweh.', en: 'Thirst is worse than homesickness.' },
  BOTTLE_DIVE: { de: 'Kurz mal\nabgetaucht.', en: 'Gone for a little dive.' },
};

export const VOUCHER: {
  title: PrintText;
  room: PrintText;
  validUntil: PrintText;
  backTitle: PrintText;
  terms: PrintText;
} = {
  title: { de: 'Ein Drink\nauf uns.', en: 'A drink on us.' },
  room: { de: 'Zimmer', en: 'Room' },
  validUntil: { de: 'Gültig bis', en: 'Valid until' },
  backTitle: { de: 'Und, wie gefällt\nes Ihnen?', en: 'And how do you like it here?' },
  /**
   * Booking.com forbids incentives in exchange for reviews. The drink is therefore a gift for
   * everyone, and the voucher says so. Do not turn this into a condition.
   */
  terms: {
    de: 'Der Drink ist ein Geschenk und hängt nicht von einer Bewertung ab. Bier und Wein ab 16, Spirituosen ab 18 Jahren. Keine Barauszahlung.',
    en: 'The drink is a gift and does not depend on a review. Beer and wine from age 16, spirits from 18. No cash value.',
  },
};
