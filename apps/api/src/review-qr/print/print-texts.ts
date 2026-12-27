import type { ReviewQrPlacement } from '@housekeeping/shared';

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
