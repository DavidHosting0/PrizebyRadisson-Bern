/**
 * API keys for outside data sources (public transport, motorways, air traffic),
 * pasted by an admin on /a/data-keys. Stored encrypted; the API never returns them.
 */
export const DATA_KEY_IDS = [
  'otdGtfsRt',
  'otdSiriSx',
  'otdOjp',
  /** ASTRA traffic messages («Road traffic – traffic situations»). */
  'otdTraffic',
  /** ASTRA traffic counters: a separate product with its own key. */
  'otdTrafficCounters',
  'openskyClientId',
  'openskyClientSecret',
] as const;

export type DataKeyId = (typeof DATA_KEY_IDS)[number];

export function isDataKeyId(value: unknown): value is DataKeyId {
  return typeof value === 'string' && (DATA_KEY_IDS as readonly string[]).includes(value);
}

/** Keys that can be checked with a live request from the admin page. */
export const DATA_KEY_TEST_TARGETS = ['opensky', 'otdGtfsRt', 'otdSiriSx', 'otdTraffic', 'otdTrafficCounters'] as const;

export type DataKeyTestTarget = (typeof DATA_KEY_TEST_TARGETS)[number];

export function isDataKeyTestTarget(value: unknown): value is DataKeyTestTarget {
  return (
    typeof value === 'string' && (DATA_KEY_TEST_TARGETS as readonly string[]).includes(value)
  );
}

export type DataKeyTestResult = {
  ok: boolean;
  /** ISO time of the check. */
  at: string;
  /** Short German text for the admin. */
  message: string;
};

export type DataKeyMeta = {
  id: DataKeyId;
  isSet: boolean;
  /** Last four characters, so the admin can tell which key is stored. */
  hint: string | null;
  updatedAt: string | null;
  lastTest: DataKeyTestResult | null;
};

export type DataKeysMeta = {
  keys: DataKeyMeta[];
};

export type UpdateDataKeysInput = {
  /** New values; an empty string keeps what is stored. */
  values?: Partial<Record<DataKeyId, string>>;
  /** Keys to delete. */
  clear?: DataKeyId[];
};
