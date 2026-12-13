import {
  DATA_KEY_IDS,
  isDataKeyId,
  type DataKeyId,
  type DataKeyMeta,
  type DataKeyTestResult,
  type DataKeysMeta,
  type UpdateDataKeysInput,
} from '@housekeeping/shared';

/** One stored key under HotelSettings.settings.dataKeys (value is AES-GCM ciphertext). */
export type StoredDataKey = {
  enc: string;
  hint: string | null;
  updatedAt: string;
  lastTest?: DataKeyTestResult;
};

export type StoredDataKeys = Partial<Record<DataKeyId, StoredDataKey>>;

export const MAX_DATA_KEY_LENGTH = 4096;

function isTestResult(raw: unknown): raw is DataKeyTestResult {
  if (!raw || typeof raw !== 'object') return false;
  const o = raw as Record<string, unknown>;
  return typeof o.ok === 'boolean' && typeof o.at === 'string' && typeof o.message === 'string';
}

/** Reads the stored JSON defensively; unknown ids and broken entries are dropped. */
export function parseStoredDataKeys(raw: unknown): StoredDataKeys {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: StoredDataKeys = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isDataKeyId(id) || !value || typeof value !== 'object') continue;
    const o = value as Record<string, unknown>;
    if (typeof o.enc !== 'string' || !o.enc) continue;
    out[id] = {
      enc: o.enc,
      hint: typeof o.hint === 'string' ? o.hint : null,
      updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : new Date(0).toISOString(),
      ...(isTestResult(o.lastTest) ? { lastTest: o.lastTest } : {}),
    };
  }
  return out;
}

/** Last four characters, only when the key is long enough that this gives nothing away. */
export function keyHint(value: string): string | null {
  return value.length >= 12 ? value.slice(-4) : null;
}

export class DataKeyInputError extends Error {}

/**
 * Applies an admin update. Pasted values are trimmed (copying from a portal often adds
 * spaces or a line break); empty strings keep the stored key. A new value drops the old
 * test result, because it was about the old key.
 */
export function mergeDataKeys(
  prev: StoredDataKeys,
  input: UpdateDataKeysInput,
  encrypt: (plain: string) => string,
  now: Date = new Date(),
): StoredDataKeys {
  const next: StoredDataKeys = { ...prev };
  for (const id of input.clear ?? []) {
    if (!isDataKeyId(id)) throw new DataKeyInputError(`Unbekannter Schlüssel: ${String(id)}`);
    delete next[id];
  }
  for (const [id, raw] of Object.entries(input.values ?? {})) {
    if (!isDataKeyId(id)) throw new DataKeyInputError(`Unbekannter Schlüssel: ${id}`);
    if (typeof raw !== 'string') throw new DataKeyInputError(`Ungültiger Wert für ${id}`);
    const value = raw.replace(/\s+/g, '');
    if (!value) continue;
    if (value.length > MAX_DATA_KEY_LENGTH) throw new DataKeyInputError(`Schlüssel ${id} ist zu lang`);
    next[id] = { enc: encrypt(value), hint: keyHint(value), updatedAt: now.toISOString() };
  }
  return next;
}

export function withTestResult(
  prev: StoredDataKeys,
  ids: DataKeyId[],
  result: DataKeyTestResult,
): StoredDataKeys {
  const next: StoredDataKeys = { ...prev };
  for (const id of ids) {
    const entry = next[id];
    if (entry) next[id] = { ...entry, lastTest: result };
  }
  return next;
}

export function dataKeysMeta(stored: StoredDataKeys): DataKeysMeta {
  const keys: DataKeyMeta[] = DATA_KEY_IDS.map((id) => {
    const entry = stored[id];
    return {
      id,
      isSet: !!entry,
      hint: entry?.hint ?? null,
      updatedAt: entry?.updatedAt ?? null,
      lastTest: entry?.lastTest ?? null,
    };
  });
  return { keys };
}
