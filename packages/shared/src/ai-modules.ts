import type { SupportedLocale } from './locale';

/**
 * Claude (Anthropic API) per feature. Every module has its own API key, pasted by an admin
 * on /a/ai, so usage and cost show up per key in the Anthropic Console. Stored encrypted;
 * the API never returns a key.
 */
export const AI_MODULE_IDS = [
  'chatTranslation',
  'puzzelAnalysis',
  'reviewReply',
  'reviewAnalysis',
  'newsAnalysis',
  'eventRadar',
  'arrivalRemarks',
] as const;

export type AiModuleId = (typeof AI_MODULE_IDS)[number];

export function isAiModuleId(value: unknown): value is AiModuleId {
  return typeof value === 'string' && (AI_MODULE_IDS as readonly string[]).includes(value);
}

/**
 * Model classes, cheapest first. A module uses its default unless an admin picks another.
 * fast = simple jobs (translate, sort, short summaries); balanced = texts guests read and
 * careful extraction; best = only when balanced is measurably not good enough.
 */
export const AI_MODEL_TIERS = ['fast', 'balanced', 'best'] as const;

export type AiModelTier = (typeof AI_MODEL_TIERS)[number];

export function isAiModelTier(value: unknown): value is AiModelTier {
  return typeof value === 'string' && (AI_MODEL_TIERS as readonly string[]).includes(value);
}

export const AI_MODELS: Record<
  AiModelTier,
  { id: string; label: string; inputUsdPerMTok: number; outputUsdPerMTok: number }
> = {
  fast: { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', inputUsdPerMTok: 0.1, outputUsdPerMTok: 0.5 },
  balanced: { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', inputUsdPerMTok: 2, outputUsdPerMTok: 10 },
  best: { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', inputUsdPerMTok: 4, outputUsdPerMTok: 20 },
};

export type AiModuleInfo = {
  /** German name for the admin page. */
  label: string;
  /** What the module does, one German sentence. */
  description: string;
  defaultTier: AiModelTier;
  /** false = the key can be stored, but no feature uses it yet. */
  active: boolean;
};

export const AI_MODULES: Record<AiModuleId, AiModuleInfo> = {
  chatTranslation: {
    label: 'Team-Chat-Übersetzung',
    description:
      'Übersetzt Chat-Nachrichten, die Notizen zu Serviceanfragen, die Beschreibungen von Schadensmeldungen sowie selbst angelegte Aufgaben und Notizen der To-Do-Liste in die Sprachen des Teams (Website und Extension).',
    defaultTier: 'fast',
    active: true,
  },
  puzzelAnalysis: {
    label: 'Puzzel-Ticket-Analyse',
    description:
      'Ordnet Rechnungs-Tickets ein, sucht die Reservierungsdaten heraus und schreibt einen Antwortentwurf, den eine Person prüft.',
    defaultTier: 'balanced',
    active: true,
  },
  reviewReply: {
    label: 'Booking-Antworten',
    description: 'Schlägt in der PrizeBern-Extension Antworten auf Booking-Bewertungen vor (nur auf Klick).',
    defaultTier: 'balanced',
    active: true,
  },
  reviewAnalysis: {
    label: 'Bewertungsanalyse',
    description: 'Wertet importierte Gästebewertungen aus: Stimmung, Themen, Hinweise und Berichte.',
    defaultTier: 'fast',
    active: true,
  },
  newsAnalysis: {
    label: 'Monitor Map: Nachrichten',
    description: 'Prüft neue Meldungen auf Demos, Sperrungen, Unfälle und Ähnliches in der Region Bern.',
    defaultTier: 'fast',
    active: true,
  },
  eventRadar: {
    label: 'Event-Radar',
    description:
      'Schätzt nach jedem Scan für neue Events der nächsten 6 Monate die Besucherzahl und die Bedeutung für das Hotel.',
    defaultTier: 'fast',
    active: true,
  },
  arrivalRemarks: {
    label: 'Anreise-Check: Bemerkungen',
    description:
      'Liest besondere Bemerkungen aus EMMA und schreibt das Wichtige in die Übergabe des Anreisetags. Automatische Texte der Buchungsplattformen und Parkplatz-Wünsche gehen nicht an die KI.',
    defaultTier: 'fast',
    active: true,
  },
};

/** Answer of the chat translation test on /a/ai (nothing is stored or sent to the chat). */
export type AiTranslateTestResult = {
  /** The translation, or the text itself when it already is in the target language. */
  text: string;
  /** Language the app detected in the text (null = not sure). */
  sourceLocale: SupportedLocale | null;
  /** false when the text already was in the target language, so no call went to Claude. */
  translated: boolean;
  /** Model that wrote the translation; null when no call was needed. */
  model: string | null;
};

export type AiKeyTestResult = {
  ok: boolean;
  /** ISO time of the check. */
  at: string;
  /** Short German text for the admin. */
  message: string;
};

export type AiModuleMeta = {
  id: AiModuleId;
  isSet: boolean;
  /** Last four characters, so the admin can tell which key is stored. */
  hint: string | null;
  updatedAt: string | null;
  /** Model class in use (stored choice or the module default). */
  tier: AiModelTier;
  /** True when an admin picked the class instead of the default. */
  tierChosen: boolean;
  lastTest: AiKeyTestResult | null;
};

export type AiConfigMeta = {
  modules: AiModuleMeta[];
};

export type UpdateAiConfigInput = {
  /** New keys; an empty string keeps what is stored. */
  keys?: Partial<Record<AiModuleId, string>>;
  /** Model class per module; null goes back to the default. */
  tiers?: Partial<Record<AiModuleId, AiModelTier | null>>;
  /** Keys to delete. */
  clear?: AiModuleId[];
};

export function aiModelForTier(tier: AiModelTier): string {
  return AI_MODELS[tier].id;
}
