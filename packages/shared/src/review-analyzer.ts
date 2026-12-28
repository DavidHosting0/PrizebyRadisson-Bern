/** Shared Review Analyzer types for web + API consumers. */

export type ReviewSentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | 'MIXED';
export type ReviewPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export const REVIEW_GRANULARITIES = ['day', 'week', 'month', 'quarter', 'year'] as const;
export type ReviewGranularity = (typeof REVIEW_GRANULARITIES)[number];

/** Number of reviews with 9–10, 7–8 and 1–6 points. */
export type ReviewScoreBands = { top: number; middle: number; low: number };

export type ReviewFigures = {
  reviewCount: number;
  /** Plain mean of the reviews; null without reviews, never 0. */
  averageScore: number | null;
  bands: ReviewScoreBands;
};

export type ReviewTopicCount = { name: string; count: number };

export type ReviewTimelineBucket = ReviewFigures & {
  /** First day of the period, YYYY-MM-DD; also the key. */
  start: string;
  /** Last day of the period, YYYY-MM-DD. */
  end: string;
  /** ISO week, month or quarter number; the day of the month for days. */
  number: number;
  /** Year the period belongs to (ISO year for weeks). */
  year: number;
  /** The period is not over yet. */
  running: boolean;
  minScore: number | null;
  maxScore: number | null;
  /** Change of the shown average to the last earlier period that has reviews. */
  delta: number | null;
  yearAgo: { reviewCount: number; averageScore: number | null } | null;
  topPositive: ReviewTopicCount | null;
  topNegative: ReviewTopicCount | null;
  /** Departed bookings of the period; null when we have no stay data for it. */
  departures: number | null;
};

export type ReviewBreakdownRow = { key: string; reviewCount: number; averageScore: number };

export type ReviewTimeline = {
  granularity: ReviewGranularity;
  from: string;
  to: string;
  summary: ReviewFigures & {
    /** Number of reviews per score, index 0 = 1 point … index 9 = 10 points. */
    distribution: number[];
    departures: number | null;
    /** The equally long span just before; null when our data does not reach back that far. */
    previous: (ReviewFigures & { from: string; to: string }) | null;
  };
  buckets: ReviewTimelineBucket[];
  breakdowns: {
    /** key 1 = Monday … 7 = Sunday. */
    weekday: ReviewBreakdownRow[];
    country: ReviewBreakdownRow[];
    language: ReviewBreakdownRow[];
    travelType: ReviewBreakdownRow[];
  };
};

/** Averages are always shown with one decimal; round here so every place shows the same number. */
export function roundReviewScore(score: number): number {
  return Math.round(score * 10) / 10;
}

/** Difference of the two averages as shown, so 8.4 next to 8.2 always reads +0.2. */
export function reviewScoreDelta(current: number | null, before: number | null | undefined): number | null {
  if (current == null || before == null) return null;
  return roundReviewScore(roundReviewScore(current) - roundReviewScore(before));
}

/** This day / week / month / year next to the one before, up to the same point in time. */
export type ReviewPeriodCard = ReviewFigures & {
  granularity: Extract<ReviewGranularity, 'day' | 'week' | 'month' | 'year'>;
  from: string;
  to: string;
  previous: ReviewFigures & { from: string; to: string };
};

/** Next tenth of the average and how many 10-point reviews it takes. */
export type ReviewScoreGoal = { target: number; tensNeeded: number };

export type ReviewAnalyzerOverview = {
  periods: ReviewPeriodCard[];
  nextGoal: ReviewScoreGoal | null;
  /** Day of the oldest imported review, YYYY-MM-DD. */
  dataSince: string | null;
  averageScore: number;
  reviewCount: number;
  positivePct: number;
  negativePct: number;
  mixedPct: number;
  neutralPct: number;
  reviewsLast24h: number;
  reviewsLast7d: number;
  reviewsThisMonth: number;
  criticalOpen: number;
  latestImport: {
    id: string;
    status: string;
    importedCount: number;
    skippedCount: number;
    finishedAt: string | null;
    errorMessage: string | null;
  } | null;
  topProblems: Array<{
    id: string;
    title: string;
    mentionCount: number;
    negativePct: number;
    trendPct: number | null;
    priority: ReviewPriority;
  }>;
  topStrengths: Array<{ topicId: string; name: string; mentions: number }>;
  scoreTrend: Array<{
    date: string;
    averageScore: number;
    reviewCount: number;
    positivePct: number;
    negativePct: number;
  }>;
};

// ─── Review collection: QR codes on cards, table tents and vouchers ──────────

/** Where the guest finds the code. */
export const REVIEW_QR_PLACEMENTS = [
  'ROOM',
  'HOUSEKEEPING',
  'CHECKIN',
  'CHECKOUT',
  'BREAKFAST',
  'BAR',
  'ELEVATOR',
  'OTHER',
] as const;
export type ReviewQrPlacement = (typeof REVIEW_QR_PLACEMENTS)[number];

/** What the code is printed on. */
export const REVIEW_QR_MATERIALS = ['CARD_A7', 'TENT', 'POSTER', 'VOUCHER', 'LUGGAGE', 'CUP', 'BOTTLE'] as const;
export type ReviewQrMaterial = (typeof REVIEW_QR_MATERIALS)[number];

/** Cards the front office hands out at check-out. The name is the line printed on the front. */
export const REVIEW_CARD_DESIGNS = {
  THANKS: 'Danke',
  JOURNEY: 'Gute Reise',
  SEE_YOU: 'Bis bald in Bern',
  TWO_MINUTES: 'Zwei Minuten Zeit?',
} as const;

/** Sayings with a drawing, for table tents and posters alike. */
export const REVIEW_SAYINGS = {
  FLOOR: 'Welche Etage darf’s sein?',
  SILENCE: 'Peinliche Stille?',
  EGG: 'Das Gelbe vom Ei?',
  COFFEE: 'Erst der Kaffee',
  VIEW: 'Die Aussicht bleibt',
  SHAKEN: 'Geschüttelt oder gerührt?',
  PILLOW: 'Das Kissen schweigt',
  SHEEP: 'Wie viele Schäfchen?',
  TAXI: 'Nicht nur im Taxi',
  MOUTHFUL: 'Mit vollem Mund',
  UP_HERE: 'Was hier oben passiert',
} as const;

/** Coffee cups to go; the classic one is «Noch ein Schluck Bern». */
export const REVIEW_CUP_DESIGNS = {
  CUP_OPEN: 'Koffer zu. Becher auf.',
  CUP_ROUTE: 'Wach bis zur Haustür',
  CUP_BEAR: 'Bärenstark',
  CUP_WARM: 'Ein warmer Abschied',
  CUP_LUGGAGE: 'Handgepäck',
} as const;

/** Water bottles to take along; the classic one is «Keine trockene Heimreise». */
export const REVIEW_BOTTLE_DESIGNS = {
  BOTTLE_LIQUID: 'Bleiben Sie flüssig',
  BOTTLE_TEARS: 'Wir sind nah am Wasser gebaut',
  BOTTLE_GIN: 'Leider kein Gin drin',
  BOTTLE_THIRST: 'Durst ist schlimmer als Heimweh',
  BOTTLE_DIVE: 'Kurz mal abgetaucht',
} as const;

export type ReviewCardDesign = keyof typeof REVIEW_CARD_DESIGNS;
export type ReviewCupDesign = keyof typeof REVIEW_CUP_DESIGNS;
export type ReviewBottleDesign = keyof typeof REVIEW_BOTTLE_DESIGNS;
export type ReviewSaying = keyof typeof REVIEW_SAYINGS;
/** CLASSIC is the plain design; its headline depends on the place. */
export type ReviewDesign = 'CLASSIC' | ReviewCardDesign | ReviewSaying | ReviewCupDesign | ReviewBottleDesign;

export const REVIEW_DESIGN_TITLES: Record<Exclude<ReviewDesign, 'CLASSIC'>, string> = {
  ...REVIEW_CARD_DESIGNS,
  ...REVIEW_SAYINGS,
  ...REVIEW_CUP_DESIGNS,
  ...REVIEW_BOTTLE_DESIGNS,
};

/** The designs a piece can be printed in, CLASSIC first. */
export function designsFor(material: ReviewQrMaterial, placement: ReviewQrPlacement): ReviewDesign[] {
  const more =
    material === 'TENT' || material === 'POSTER'
      ? REVIEW_SAYINGS
      : material === 'CARD_A7' && placement === 'CHECKOUT'
        ? REVIEW_CARD_DESIGNS
        : material === 'CUP'
          ? REVIEW_CUP_DESIGNS
          : material === 'BOTTLE'
            ? REVIEW_BOTTLE_DESIGNS
            : {};
  return ['CLASSIC', ...(Object.keys(more) as ReviewDesign[])];
}

/** Print shop: single piece with bleed. Office: A4 sheet with cut marks. */
export const REVIEW_PRINT_FORMATS = ['shop', 'office'] as const;
export type ReviewPrintFormat = (typeof REVIEW_PRINT_FORMATS)[number];

/** The printed address is "<base>/q/<slug>"; 8 characters keep the QR code coarse and easy to scan. */
export const REVIEW_QR_SLUG_MAX = 8;
export const REVIEW_QR_SLUG_PATTERN = /^[a-z0-9]{2,8}$/;

export type ReviewQrSettings = {
  /** Address printed in the codes, without a slash at the end. */
  publicBaseUrl: string;
  /** Where every scan ends up. */
  bookingReviewUrl: string;
  /** In the code on the second side of the table tents ("Anything missing?"). */
  contactEmail: string;
  /** What the voucher is good for, e.g. "1 drink of your choice". */
  voucherOfferDe: string;
  voucherOfferEn: string;
};

export const DEFAULT_REVIEW_QR_SETTINGS: ReviewQrSettings = {
  publicBaseUrl: 'https://prizebern.com',
  // Only on secure.booking.com: the same page on www.booking.com does not exist. Asks for a login first.
  bookingReviewUrl: 'https://secure.booking.com/reviewtimeline.html',
  contactEmail: 'bern-city@prizebyradisson.com',
  voucherOfferDe: '1 Getränk an der Bar',
  voucherOfferEn: '1 drink at the bar',
};

export type ReviewQrCodeRow = {
  id: string;
  slug: string;
  name: string;
  placement: ReviewQrPlacement;
  material: ReviewQrMaterial;
  design: ReviewDesign;
  /** How many pieces are on display; makes 1 card and 188 room tents comparable. */
  quantity: number | null;
  active: boolean;
  url: string;
  createdAt: string;
  lastScanAt: string | null;
  /** In the chosen period. */
  scans: number;
};

export type ReviewQrStats = {
  from: string;
  to: string;
  scans: number;
  /** In the period of the same length before. */
  previousScans: number;
  codes: ReviewQrCodeRow[];
  /** Weeks (Monday) with scans next to the reviews that came in. */
  weeks: Array<{ start: string; scans: number; reviewCount: number; departures: number | null }>;
};
