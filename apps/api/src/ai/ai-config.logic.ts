import {
  AI_MODULE_IDS,
  AI_MODULES,
  isAiModelTier,
  isAiModuleId,
  type AiConfigMeta,
  type AiKeyTestResult,
  type AiModelTier,
  type AiModuleId,
  type UpdateAiConfigInput,
} from '@housekeeping/shared';

/** One module under HotelSettings.settings.aiConfig.modules (key is AES-GCM ciphertext). */
export type StoredAiModule = {
  enc?: string;
  hint?: string | null;
  updatedAt?: string;
  /** Model class an admin picked; missing = module default. */
  tier?: AiModelTier;
  lastTest?: AiKeyTestResult;
};

export type StoredAiConfig = {
  modules: Partial<Record<AiModuleId, StoredAiModule>>;
};

/** Anthropic keys are around 100 characters; anything far longer is a paste mistake. */
export const MAX_AI_KEY_LENGTH = 512;

function isTestResult(raw: unknown): raw is AiKeyTestResult {
  if (!raw || typeof raw !== 'object') return false;
  const o = raw as Record<string, unknown>;
  return typeof o.ok === 'boolean' && typeof o.at === 'string' && typeof o.message === 'string';
}

/**
 * Reads the stored JSON defensively. The former single OpenAI key (openaiApiKeyEnc,
 * openaiModel) is not read any more and disappears with the next save.
 */
export function parseStoredAiConfig(raw: unknown): StoredAiConfig {
  const out: StoredAiConfig = { modules: {} };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const modules = (raw as Record<string, unknown>).modules;
  if (!modules || typeof modules !== 'object' || Array.isArray(modules)) return out;
  for (const [id, value] of Object.entries(modules as Record<string, unknown>)) {
    if (!isAiModuleId(id) || !value || typeof value !== 'object') continue;
    const o = value as Record<string, unknown>;
    const entry: StoredAiModule = {};
    if (typeof o.enc === 'string' && o.enc) {
      entry.enc = o.enc;
      entry.hint = typeof o.hint === 'string' ? o.hint : null;
      entry.updatedAt = typeof o.updatedAt === 'string' ? o.updatedAt : new Date(0).toISOString();
      if (isTestResult(o.lastTest)) entry.lastTest = o.lastTest;
    }
    if (isAiModelTier(o.tier)) entry.tier = o.tier;
    if (entry.enc || entry.tier) out.modules[id] = entry;
  }
  return out;
}

/** Last four characters, only when the key is long enough that this gives nothing away. */
export function aiKeyHint(value: string): string | null {
  return value.length >= 12 ? value.slice(-4) : null;
}

export class AiConfigInputError extends Error {}

/**
 * Applies an admin update. Pasted keys lose all whitespace (copying from the Console can add
 * a line break); empty strings keep the stored key. A new key drops the old test result.
 */
export function mergeAiConfig(
  prev: StoredAiConfig,
  input: UpdateAiConfigInput,
  encrypt: (plain: string) => string,
  now: Date = new Date(),
): StoredAiConfig {
  const modules: StoredAiConfig['modules'] = { ...prev.modules };
  const edit = (id: AiModuleId, change: (entry: StoredAiModule) => StoredAiModule) => {
    const next = change({ ...(modules[id] ?? {}) });
    if (next.enc || next.tier) modules[id] = next;
    else delete modules[id];
  };

  for (const id of input.clear ?? []) {
    if (!isAiModuleId(id)) throw new AiConfigInputError(`Unbekanntes KI-Modul: ${String(id)}`);
    edit(id, ({ tier }) => (tier ? { tier } : {}));
  }
  for (const [id, raw] of Object.entries(input.keys ?? {})) {
    if (!isAiModuleId(id)) throw new AiConfigInputError(`Unbekanntes KI-Modul: ${id}`);
    if (typeof raw !== 'string') throw new AiConfigInputError(`Ungültiger Key für ${id}`);
    const value = raw.replace(/\s+/g, '');
    if (!value) continue;
    if (value.length > MAX_AI_KEY_LENGTH) throw new AiConfigInputError(`Der Key für ${AI_MODULES[id].label} ist zu lang`);
    if (!value.startsWith('sk-ant-')) {
      throw new AiConfigInputError(
        `Der Key für ${AI_MODULES[id].label} sieht nicht nach einem Claude-Key aus (er beginnt mit «sk-ant-»).`,
      );
    }
    edit(id, ({ tier }) => ({
      enc: encrypt(value),
      hint: aiKeyHint(value),
      updatedAt: now.toISOString(),
      ...(tier ? { tier } : {}),
    }));
  }
  for (const [id, tier] of Object.entries(input.tiers ?? {})) {
    if (!isAiModuleId(id)) throw new AiConfigInputError(`Unbekanntes KI-Modul: ${id}`);
    if (tier !== null && !isAiModelTier(tier)) throw new AiConfigInputError(`Unbekannte Modellklasse: ${String(tier)}`);
    edit(id, (entry) => {
      const { tier: _old, ...rest } = entry;
      // The default is not stored, so a later change of the default reaches this module.
      return tier && tier !== AI_MODULES[id].defaultTier ? { ...rest, tier } : rest;
    });
  }
  return { modules };
}

export function withAiTestResult(prev: StoredAiConfig, id: AiModuleId, result: AiKeyTestResult): StoredAiConfig {
  const entry = prev.modules[id];
  if (!entry?.enc) return prev;
  return { modules: { ...prev.modules, [id]: { ...entry, lastTest: result } } };
}

export function aiModuleTier(stored: StoredAiConfig, id: AiModuleId): AiModelTier {
  return stored.modules[id]?.tier ?? AI_MODULES[id].defaultTier;
}

export function aiConfigMeta(stored: StoredAiConfig): AiConfigMeta {
  return {
    modules: AI_MODULE_IDS.map((id) => {
      const entry = stored.modules[id];
      return {
        id,
        isSet: !!entry?.enc,
        hint: entry?.enc ? (entry.hint ?? null) : null,
        updatedAt: entry?.enc ? (entry.updatedAt ?? null) : null,
        tier: aiModuleTier(stored, id),
        tierChosen: !!entry?.tier,
        lastTest: entry?.lastTest ?? null,
      };
    }),
  };
}
