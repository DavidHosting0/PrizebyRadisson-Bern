import { Injectable } from '@nestjs/common';
import type { HotelSettings, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import type { UpdatePuzzleLoginDto } from './dto/update-puzzle-login.dto';
import type { UpdateEmmaLoginDto } from './dto/update-emma-login.dto';
import type { UpdateAiConfigDto } from './dto/update-ai-config.dto';
import type { UpdateBernTicketPumaDto } from './dto/update-bernticket-puma.dto';
import type { DataKeyId, DataKeyTestResult, UpdateDataKeysInput } from '@housekeeping/shared';
import {
  dataKeysMeta,
  mergeDataKeys,
  parseStoredDataKeys,
  withTestResult,
} from '../data-keys/data-keys.logic';

/** Plaintext Puzzel credentials for the server-side login. */
export type PuzzelLoginStored = {
  email?: string;
  password?: string;
  /** Base32 TOTP secret */
  totpSecret?: string;
};

/**
 * Persisted under HotelSettings.settings JSON key `puzzelLogin`. Password and
 * seed are AES-GCM ciphertext (base64). `password` / `totpSecret` are the old
 * plaintext fields; they are re-saved encrypted the first time they are read.
 */
type PuzzelLoginPersisted = {
  email?: string;
  passwordEnc?: string;
  totpSecretEnc?: string;
  password?: string;
  totpSecret?: string;
};

/**
 * Plaintext shape of the EMMA credentials returned to the server-side
 * automation. The on-disk representation under `HotelSettings.settings.emmaLogin`
 * keeps the password/seed fields envelope-encrypted via SecretCipherService.
 */
export type EmmaLoginStored = {
  adfsEmail?: string;
  adfsPassword?: string;
  totpSecret?: string;
  sapUser?: string;
  sapPassword?: string;
  operatorCode?: string;
  operatorPassword?: string;
  /** Till line in Folio “Till and Employee” (e.g. FD1013 – David Eich). */
  tillName?: string;
  baseUrl?: string;
  /** EMMA OData property id (default CHBRNPR). */
  hotelId?: string;
  buildingId?: string;
  sapClient?: string;
};

/** Persisted shape (passwords/seed are AES-GCM ciphertext, base64). */
type EmmaLoginPersisted = {
  /** false = EMMA sync and HTTP session login disabled (default: enabled). */
  integrationEnabled?: boolean;
  adfsEmail?: string;
  adfsPasswordEnc?: string;
  totpSecretEnc?: string;
  sapUser?: string;
  sapPasswordEnc?: string;
  operatorCode?: string;
  operatorPasswordEnc?: string;
  tillName?: string;
  baseUrl?: string;
  hotelId?: string;
  buildingId?: string;
  sapClient?: string;
};

/** Plaintext shape of the AI config returned to server-side automation. */
export type AiConfigStored = {
  openaiApiKey?: string;
  openaiModel?: string;
};

/** Persisted shape (api key is AES-GCM ciphertext, base64). */
type AiConfigPersisted = {
  openaiApiKeyEnc?: string;
  openaiModel?: string;
};

/** Puma (Bern's ticket platform, api.bern.com) access for the server. */
export type BernTicketPumaConfig = {
  baseUrl: string;
  /** Technical Puma account (login + 2FA). */
  username: string;
  password: string;
  /** Host API token: create, import and status work without login / 2FA. */
  apiToken: string;
  hostId: string;
  /** Chrome TLS fingerprint against Cloudflare (BERN_TICKET_USE_CYCLETLS). */
  useCycleTls: boolean;
};

/** Puma login session kept across restarts so a deploy does not ask for a new 2FA code. */
export type BernTicketPumaSession = {
  token: string;
  /** Epoch ms */
  expiresAt: number;
  cookies: string[];
  hostId: string | null;
};

/** Persisted shape (password and API token are AES-GCM ciphertext, base64). */
type BernTicketPumaPersisted = {
  baseUrl?: string;
  username?: string;
  passwordEnc?: string;
  apiTokenEnc?: string;
  hostId?: string;
};

const DEFAULT_PUMA_BASE_URL = 'https://api.bern.com';

/** The BERN_TICKET_* variables of the former bernticket.com gateway. */
function bernTicketPumaEnv() {
  const flag = process.env.BERN_TICKET_USE_CYCLETLS?.trim().toLowerCase();
  return {
    baseUrl: process.env.BERN_TICKET_BASE_URL?.trim() ?? '',
    username: process.env.BERN_TICKET_USER?.trim() ?? '',
    password: process.env.BERN_TICKET_PASSWORD ?? '',
    apiToken: process.env.BERN_TICKET_API_TOKEN?.trim() ?? '',
    hostId: process.env.BERN_TICKET_HOST_ID?.trim() ?? '',
    useCycleTls: flag === '1' || flag === 'true',
  };
}

const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

const PUZZEL_KEY = 'puzzelLogin';
const EMMA_KEY = 'emmaLogin';
const EMMA_HTTP_SESSION_KEY = 'emmaHttpSession';
const EMMA_ROOM_STATUS_SYNC_KEY = 'emmaRoomStatusSync';
const AI_KEY = 'aiConfig';
const BERNTICKET_KEY = 'bernTicketPuma';
const BERNTICKET_SESSION_KEY = 'bernTicketPumaSessionEnc';
/** bernticket.com account of the former arrival-check client; no longer used. */
const LEGACY_BERNTICKET_LOGIN_KEY = 'bernTicketLogin';
const DATA_KEYS_KEY = 'dataKeys';

export type EmmaHttpSessionStored = {
  cookies: Array<{ name: string; value: string; domain?: string; path?: string }>;
  savedAt: string;
};

export type EmmaRoomStatusSyncStored = {
  lastSyncedAt?: string | null;
  lastError?: string | null;
  matched?: number;
  updated?: number;
};

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
  ) {}

  private async ensureRow() {
    let row = await this.prisma.hotelSettings.findFirst();
    if (!row) {
      row = await this.prisma.hotelSettings.create({ data: {} });
    }
    return row;
  }

  /** Hotel row with secrets removed from `settings.puzzelLogin` */
  async get(): Promise<HotelSettings> {
    const row = await this.ensureRow();
    return {
      ...row,
      settings: this.sanitizeSettings(row.settings) as Prisma.JsonValue,
    };
  }

  async update(dto: { name?: string; timezone?: string; settings?: Record<string, unknown> }) {
    const current = await this.ensureRow();
    const nextSettings =
      dto.settings === undefined
        ? undefined
        : this.mergeHotelSettings(this.asRecord(current.settings), dto.settings);

    return this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: {
        name: dto.name,
        timezone: dto.timezone,
        settings: nextSettings === undefined ? undefined : (nextSettings as object),
      },
    });
  }

  /** Public shape for admin UI (no raw password or TOTP seed) */
  async getPuzzelLoginMeta() {
    const row = await this.ensureRow();
    return this.metaFromSettings(row.settings);
  }

  async updatePuzzelLogin(dto: UpdatePuzzleLoginDto) {
    const current = await this.ensureRow();
    const s = this.asRecord(current.settings);
    const prevPl = this.parsePuzzel(s[PUZZEL_KEY]);
    const nextPl = this.mergePuzzelInput(prevPl, dto);

    const updated = await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: {
        settings: { ...s, puzzelLogin: nextPl } as object,
      },
    });
    return this.metaFromSettings(updated.settings);
  }

  /**
   * Full credentials for the server-side Puzzel login.
   * Do not expose via HTTP. Old plaintext values are re-saved encrypted here.
   */
  async getPuzzelLoginSecrets(): Promise<PuzzelLoginStored | null> {
    const row = await this.ensureRow();
    const s = this.asRecord(row.settings);
    const pl = this.parsePuzzel(s[PUZZEL_KEY]);
    if (!pl.email?.trim()) return null;
    const password = this.cipher.decryptSafe(pl.passwordEnc) ?? pl.password ?? '';
    const totpSecret = this.cipher.decryptSafe(pl.totpSecretEnc) ?? pl.totpSecret ?? '';
    if (pl.password !== undefined || pl.totpSecret !== undefined) {
      await this.prisma.hotelSettings.update({
        where: { id: row.id },
        data: {
          settings: {
            ...s,
            [PUZZEL_KEY]: this.encryptPuzzel({ email: pl.email.trim(), password, totpSecret }),
          } as object,
        },
      });
    }
    return { email: pl.email.trim(), password, totpSecret };
  }

  async getEmmaRoomStatusSyncMeta(): Promise<EmmaRoomStatusSyncStored> {
    const row = await this.ensureRow();
    return this.parseEmmaRoomStatusSync(this.asRecord(row.settings)[EMMA_ROOM_STATUS_SYNC_KEY]);
  }

  async mergeEmmaRoomStatusSyncMeta(patch: Partial<EmmaRoomStatusSyncStored>) {
    const row = await this.ensureRow();
    const s = this.asRecord(row.settings);
    const prev = this.parseEmmaRoomStatusSync(s[EMMA_ROOM_STATUS_SYNC_KEY]);
    const next: EmmaRoomStatusSyncStored = { ...prev, ...patch };
    await this.prisma.hotelSettings.update({
      where: { id: row.id },
      data: {
        settings: { ...s, [EMMA_ROOM_STATUS_SYNC_KEY]: next } as object,
      },
    });
  }

  // ------------------------- EMMA login ------------------------------------

  /** Public shape for the admin UI (no plaintext secrets). */
  async getEmmaLoginMeta() {
    const row = await this.ensureRow();
    return this.metaFromEmmaRaw(this.asRecord(row.settings)[EMMA_KEY]);
  }

  /** Whether EMMA sync / HTTP login is allowed (admin toggle; default true). */
  async isEmmaIntegrationEnabled(): Promise<boolean> {
    const row = await this.ensureRow();
    const p = this.parseEmmaPersisted(this.asRecord(row.settings)[EMMA_KEY]);
    return p.integrationEnabled !== false;
  }

  async updateEmmaLogin(dto: UpdateEmmaLoginDto) {
    const current = await this.ensureRow();
    const s = this.asRecord(current.settings);
    const prev = this.parseEmmaPersisted(s[EMMA_KEY]);
    const next = this.mergeEmmaInput(prev, dto);

    const updated = await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: {
        settings: { ...s, [EMMA_KEY]: next } as object,
      },
    });
    return this.metaFromEmmaRaw(this.asRecord(updated.settings)[EMMA_KEY]);
  }

  // ------------------------- AI / OpenAI config ----------------------------

  /** Public shape for the admin UI (no plaintext API key). */
  async getAiConfigMeta() {
    const row = await this.ensureRow();
    return this.metaFromAiRaw(this.asRecord(row.settings)[AI_KEY]);
  }

  async updateAiConfig(dto: UpdateAiConfigDto) {
    const current = await this.ensureRow();
    const s = this.asRecord(current.settings);
    const prev = this.parseAiPersisted(s[AI_KEY]);
    const next = this.mergeAiInput(prev, dto);

    const updated = await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: {
        settings: { ...s, [AI_KEY]: next } as object,
      },
    });
    return this.metaFromAiRaw(this.asRecord(updated.settings)[AI_KEY]);
  }

  /**
   * Plaintext API key + model for server-side use. Returns null if no API key
   * is configured.
   */
  async getAiConfigSecrets(): Promise<AiConfigStored | null> {
    const row = await this.ensureRow();
    const persisted = this.parseAiPersisted(this.asRecord(row.settings)[AI_KEY]);
    const apiKey = this.cipher.decryptSafe(persisted.openaiApiKeyEnc);
    if (!apiKey?.trim()) return null;
    return {
      openaiApiKey: apiKey.trim(),
      openaiModel: persisted.openaiModel?.trim() || DEFAULT_OPENAI_MODEL,
    };
  }

  // ------------------------- Data source API keys -------------------------

  /** Public shape for /a/data-keys: which keys are set, never the values. */
  async getDataKeysMeta() {
    const row = await this.ensureRow();
    return dataKeysMeta(parseStoredDataKeys(this.asRecord(row.settings)[DATA_KEYS_KEY]));
  }

  async updateDataKeys(input: UpdateDataKeysInput) {
    const current = await this.ensureRow();
    const s = this.asRecord(current.settings);
    const next = mergeDataKeys(parseStoredDataKeys(s[DATA_KEYS_KEY]), input, (plain) =>
      this.cipher.encrypt(plain),
    );
    await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: { settings: { ...s, [DATA_KEYS_KEY]: next } as object },
    });
    return dataKeysMeta(next);
  }

  /** Plaintext key for server-side use; null when it is not set. Do not expose via HTTP. */
  async getDataKey(id: DataKeyId): Promise<string | null> {
    const row = await this.ensureRow();
    const entry = parseStoredDataKeys(this.asRecord(row.settings)[DATA_KEYS_KEY])[id];
    const value = this.cipher.decryptSafe(entry?.enc)?.trim();
    return value || null;
  }

  async recordDataKeyTest(ids: DataKeyId[], result: DataKeyTestResult) {
    const current = await this.ensureRow();
    const s = this.asRecord(current.settings);
    const next = withTestResult(parseStoredDataKeys(s[DATA_KEYS_KEY]), ids, result);
    await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: { settings: { ...s, [DATA_KEYS_KEY]: next } as object },
    });
    return dataKeysMeta(next);
  }

  // ------------------------- BernTicket (Puma) ----------------------------

  /** Public shape for the admin UI (no plaintext secrets). */
  async getBernTicketPumaMeta() {
    const row = await this.ensureRow();
    return this.metaFromBernTicketRaw(this.asRecord(row.settings)[BERNTICKET_KEY]);
  }

  async updateBernTicketPuma(dto: UpdateBernTicketPumaDto) {
    const current = await this.ensureRow();
    const s = this.asRecord(current.settings);
    const prev = this.parseBernTicketPersisted(s[BERNTICKET_KEY]);
    const next = this.mergeBernTicketInput(prev, dto);

    const updated = await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: {
        settings: { ...s, [BERNTICKET_KEY]: next } as object,
      },
    });
    return this.metaFromBernTicketRaw(this.asRecord(updated.settings)[BERNTICKET_KEY]);
  }

  /**
   * Puma access for the server: what the admin stored under Admin → BernTicket,
   * each field falling back to the BERN_TICKET_* variables of the former
   * bernticket.com gateway (.env).
   */
  async getBernTicketPumaConfig(): Promise<BernTicketPumaConfig> {
    const row = await this.ensureRow();
    const p = this.parseBernTicketPersisted(this.asRecord(row.settings)[BERNTICKET_KEY]);
    const env = bernTicketPumaEnv();
    return {
      baseUrl: p.baseUrl?.trim() || env.baseUrl || DEFAULT_PUMA_BASE_URL,
      username: p.username?.trim() || env.username,
      password: this.cipher.decryptSafe(p.passwordEnc)?.trim() || env.password,
      apiToken: this.cipher.decryptSafe(p.apiTokenEnc)?.trim() || env.apiToken,
      hostId: p.hostId?.trim() || env.hostId,
      useCycleTls: env.useCycleTls,
    };
  }

  /** The Puma login session kept across restarts (encrypted), or null. */
  async getBernTicketPumaSession(): Promise<BernTicketPumaSession | null> {
    const row = await this.ensureRow();
    const enc = this.asRecord(row.settings)[BERNTICKET_SESSION_KEY];
    if (typeof enc !== 'string' || !enc) return null;
    try {
      const plain = this.cipher.decryptSafe(enc);
      if (!plain) return null;
      const o = JSON.parse(plain) as BernTicketPumaSession;
      if (typeof o.token !== 'string' || typeof o.expiresAt !== 'number') return null;
      return {
        token: o.token,
        expiresAt: o.expiresAt,
        cookies: Array.isArray(o.cookies) ? o.cookies.filter((c) => typeof c === 'string') : [],
        hostId: typeof o.hostId === 'string' ? o.hostId : null,
      };
    } catch {
      return null;
    }
  }

  async saveBernTicketPumaSession(session: BernTicketPumaSession | null) {
    const current = await this.ensureRow();
    const s = { ...this.asRecord(current.settings) };
    if (session) {
      s[BERNTICKET_SESSION_KEY] = this.cipher.encrypt(JSON.stringify(session));
    } else {
      delete s[BERNTICKET_SESSION_KEY];
    }
    await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: { settings: s as object },
    });
  }

  /**
   * Full EMMA credentials for server-side automation. Decrypts the encrypted
   * fields. Returns null if no EMMA login has been configured yet.
   */
  async getEmmaHttpSession(): Promise<EmmaHttpSessionStored | null> {
    const row = await this.ensureRow();
    const s = this.asRecord(row.settings);
    const encKey = `${EMMA_HTTP_SESSION_KEY}Enc`;
    const encVal = s[encKey];
    const enc = typeof encVal === 'string' ? encVal : null;
    if (enc) {
      try {
        const plain = this.cipher.decryptSafe(enc);
        if (!plain) return null;
        const parsed = JSON.parse(plain) as EmmaHttpSessionStored;
        if (!Array.isArray(parsed.cookies) || typeof parsed.savedAt !== 'string') return null;
        return parsed;
      } catch {
        return null;
      }
    }
    const raw = s[EMMA_HTTP_SESSION_KEY];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    if (!Array.isArray(o.cookies) || typeof o.savedAt !== 'string') return null;
    return {
      cookies: o.cookies as EmmaHttpSessionStored['cookies'],
      savedAt: o.savedAt,
    };
  }

  async saveEmmaHttpSession(session: EmmaHttpSessionStored) {
    const current = await this.ensureRow();
    const s = this.asRecord(current.settings);
    const enc = this.cipher.encrypt(JSON.stringify(session));
    delete s[EMMA_HTTP_SESSION_KEY];
    await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: {
        settings: { ...s, [`${EMMA_HTTP_SESSION_KEY}Enc`]: enc } as object,
      },
    });
  }

  async clearEmmaHttpSession() {
    const current = await this.ensureRow();
    const s = { ...this.asRecord(current.settings) };
    delete s[EMMA_HTTP_SESSION_KEY];
    delete s[`${EMMA_HTTP_SESSION_KEY}Enc`];
    await this.prisma.hotelSettings.update({
      where: { id: current.id },
      data: { settings: s as object },
    });
  }

  async getEmmaLoginSecrets(): Promise<EmmaLoginStored | null> {
    const row = await this.ensureRow();
    const persisted = this.parseEmmaPersisted(this.asRecord(row.settings)[EMMA_KEY]);
    if (!persisted.adfsEmail?.trim() && !persisted.sapUser?.trim()) {
      return null;
    }
    return {
      adfsEmail: persisted.adfsEmail?.trim() || undefined,
      adfsPassword: this.cipher.decryptSafe(persisted.adfsPasswordEnc) ?? undefined,
      totpSecret: this.cipher.decryptSafe(persisted.totpSecretEnc) ?? undefined,
      sapUser: persisted.sapUser?.trim() || undefined,
      sapPassword: this.cipher.decryptSafe(persisted.sapPasswordEnc) ?? undefined,
      operatorCode: persisted.operatorCode?.trim() || undefined,
      operatorPassword:
        this.cipher.decryptSafe(persisted.operatorPasswordEnc) ?? undefined,
      tillName: persisted.tillName?.trim() || undefined,
      baseUrl: persisted.baseUrl?.trim() || undefined,
      hotelId: persisted.hotelId?.trim() || undefined,
      buildingId: persisted.buildingId?.trim() || undefined,
      sapClient: persisted.sapClient?.trim() || undefined,
    };
  }

  private parseEmmaRoomStatusSync(raw: unknown): EmmaRoomStatusSyncStored {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const o = raw as Record<string, unknown>;
    return {
      lastSyncedAt:
        typeof o.lastSyncedAt === 'string' ? o.lastSyncedAt : o.lastSyncedAt === null ? null : undefined,
      lastError: typeof o.lastError === 'string' ? o.lastError : o.lastError === null ? null : undefined,
      matched: typeof o.matched === 'number' ? o.matched : undefined,
      updated: typeof o.updated === 'number' ? o.updated : undefined,
    };
  }

  private asRecord(settings: unknown): Record<string, unknown> {
    if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
      return settings as Record<string, unknown>;
    }
    return {};
  }

  private parsePuzzel(raw: unknown): PuzzelLoginPersisted {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const o = raw as Record<string, unknown>;
    const pickStr = (k: string): string | undefined =>
      typeof o[k] === 'string' ? (o[k] as string) : undefined;
    return {
      email: pickStr('email'),
      passwordEnc: pickStr('passwordEnc'),
      totpSecretEnc: pickStr('totpSecretEnc'),
      password: pickStr('password'),
      totpSecret: pickStr('totpSecret'),
    };
  }

  /** Persisted form of plaintext credentials; the old plaintext fields are dropped. */
  private encryptPuzzel(plain: PuzzelLoginStored): PuzzelLoginPersisted {
    const out: PuzzelLoginPersisted = { email: plain.email };
    if (plain.password) out.passwordEnc = this.cipher.encrypt(plain.password);
    if (plain.totpSecret) out.totpSecretEnc = this.cipher.encrypt(plain.totpSecret);
    return out;
  }

  private mergePuzzelInput(prev: PuzzelLoginPersisted, dto: UpdatePuzzleLoginDto): PuzzelLoginPersisted {
    const current: PuzzelLoginStored = {
      email: prev.email,
      password: this.cipher.decryptSafe(prev.passwordEnc) ?? prev.password ?? '',
      totpSecret: this.cipher.decryptSafe(prev.totpSecretEnc) ?? prev.totpSecret ?? '',
    };
    if (dto.email !== undefined) {
      current.email = dto.email.trim();
    }
    if (dto.password !== undefined && dto.password.length > 0) {
      current.password = dto.password;
    }
    if (dto.totpSecret !== undefined) {
      const t = dto.totpSecret.trim().replace(/\s+/g, '');
      if (t.length > 0) {
        current.totpSecret = t;
      }
    }
    return this.encryptPuzzel(current);
  }

  private mergeHotelSettings(
    current: Record<string, unknown>,
    patch: Record<string, unknown>,
  ): Record<string, unknown> {
    const next: Record<string, unknown> = { ...current };
    for (const [key, val] of Object.entries(patch)) {
      if (key === PUZZEL_KEY) {
        // Encrypted Puzzel blob must go through /settings/puzzle-login.
        continue;
      } else if (key === EMMA_KEY) {
        // Encrypted EMMA blob is not patchable through the generic settings
        // endpoint — admins must use the dedicated /settings/emma-login route
        // so credentials get encrypted properly. Drop the patch silently.
        continue;
      } else if (key === AI_KEY) {
        // Same rule for the AI/OpenAI key — must go through /settings/ai-config.
        continue;
      } else if (
        key === BERNTICKET_KEY ||
        key === BERNTICKET_SESSION_KEY ||
        key === LEGACY_BERNTICKET_LOGIN_KEY
      ) {
        // Encrypted Puma access must go through /settings/bernticket-puma; the
        // session is the server's own.
        continue;
      } else if (key === DATA_KEYS_KEY) {
        // Data source keys must go through /data-keys so they get encrypted.
        continue;
      } else {
        next[key] = val;
      }
    }
    return next;
  }

  private sanitizeSettings(settings: unknown): Record<string, unknown> {
    const raw = this.asRecord(settings);
    const out = { ...raw };
    if (raw[PUZZEL_KEY] && typeof raw[PUZZEL_KEY] === 'object' && !Array.isArray(raw[PUZZEL_KEY])) {
      out[PUZZEL_KEY] = this.metaFromPuzzel(raw[PUZZEL_KEY]);
    }
    if (raw[EMMA_KEY] && typeof raw[EMMA_KEY] === 'object' && !Array.isArray(raw[EMMA_KEY])) {
      out[EMMA_KEY] = this.metaFromEmmaRaw(raw[EMMA_KEY]);
    }
    if (raw[AI_KEY] && typeof raw[AI_KEY] === 'object' && !Array.isArray(raw[AI_KEY])) {
      out[AI_KEY] = this.metaFromAiRaw(raw[AI_KEY]);
    }
    if (
      raw[BERNTICKET_KEY] &&
      typeof raw[BERNTICKET_KEY] === 'object' &&
      !Array.isArray(raw[BERNTICKET_KEY])
    ) {
      out[BERNTICKET_KEY] = this.metaFromBernTicketRaw(raw[BERNTICKET_KEY]);
    }
    delete out[BERNTICKET_SESSION_KEY];
    delete out[LEGACY_BERNTICKET_LOGIN_KEY];
    if (raw[DATA_KEYS_KEY] !== undefined) {
      out[DATA_KEYS_KEY] = dataKeysMeta(parseStoredDataKeys(raw[DATA_KEYS_KEY]));
    }
    return out;
  }

  private metaFromPuzzel(raw: unknown) {
    const pl = this.parsePuzzel(raw);
    return {
      email: pl.email?.trim() ? pl.email.trim() : null,
      hasPassword: Boolean(pl.passwordEnc || pl.password),
      hasTotpSecret: Boolean(pl.totpSecretEnc || pl.totpSecret),
    };
  }

  private metaFromSettings(settings: unknown) {
    return this.metaFromPuzzel(this.asRecord(settings)[PUZZEL_KEY]);
  }

  // ------------------------- EMMA helpers -----------------------------------

  private parseEmmaPersisted(raw: unknown): EmmaLoginPersisted {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const o = raw as Record<string, unknown>;
    const pickStr = (k: string): string | undefined =>
      typeof o[k] === 'string' ? (o[k] as string) : undefined;
    return {
      integrationEnabled: o.integrationEnabled === false ? false : undefined,
      adfsEmail: pickStr('adfsEmail'),
      adfsPasswordEnc: pickStr('adfsPasswordEnc'),
      totpSecretEnc: pickStr('totpSecretEnc'),
      sapUser: pickStr('sapUser'),
      sapPasswordEnc: pickStr('sapPasswordEnc'),
      operatorCode: pickStr('operatorCode'),
      operatorPasswordEnc: pickStr('operatorPasswordEnc'),
      tillName: pickStr('tillName'),
      baseUrl: pickStr('baseUrl'),
      hotelId: pickStr('hotelId'),
      buildingId: pickStr('buildingId'),
      sapClient: pickStr('sapClient'),
    };
  }

  private mergeEmmaInput(
    prev: EmmaLoginPersisted,
    dto: UpdateEmmaLoginDto,
  ): EmmaLoginPersisted {
    const next: EmmaLoginPersisted = { ...prev };
    if (dto.integrationEnabled !== undefined) {
      next.integrationEnabled = dto.integrationEnabled;
    }
    if (dto.adfsEmail !== undefined) next.adfsEmail = dto.adfsEmail.trim();
    if (dto.sapUser !== undefined) next.sapUser = dto.sapUser.trim();
    if (dto.operatorCode !== undefined) next.operatorCode = dto.operatorCode.trim();
    if (dto.tillName !== undefined) {
      const t = dto.tillName.trim();
      next.tillName = t.length > 0 ? t : undefined;
    }
    if (dto.baseUrl !== undefined) {
      const v = dto.baseUrl.trim();
      next.baseUrl = v.length > 0 ? v : undefined;
    }
    if (dto.hotelId !== undefined) {
      const v = dto.hotelId.trim();
      next.hotelId = v.length > 0 ? v : undefined;
    }
    if (dto.buildingId !== undefined) {
      const v = dto.buildingId.trim();
      next.buildingId = v.length > 0 ? v : undefined;
    }
    if (dto.sapClient !== undefined) {
      const v = dto.sapClient.trim();
      next.sapClient = v.length > 0 ? v : undefined;
    }
    if (dto.adfsPassword !== undefined && dto.adfsPassword.length > 0) {
      next.adfsPasswordEnc = this.cipher.encrypt(dto.adfsPassword);
    }
    if (dto.totpSecret !== undefined) {
      const t = dto.totpSecret.trim().replace(/\s+/g, '');
      if (t.length > 0) next.totpSecretEnc = this.cipher.encrypt(t);
    }
    if (dto.sapPassword !== undefined && dto.sapPassword.length > 0) {
      next.sapPasswordEnc = this.cipher.encrypt(dto.sapPassword);
    }
    if (dto.operatorPassword !== undefined && dto.operatorPassword.length > 0) {
      next.operatorPasswordEnc = this.cipher.encrypt(dto.operatorPassword);
    }
    return next;
  }

  private metaFromEmmaRaw(raw: unknown) {
    const p = this.parseEmmaPersisted(raw);
    return {
      integrationEnabled: p.integrationEnabled !== false,
      adfsEmail: p.adfsEmail?.trim() || null,
      sapUser: p.sapUser?.trim() || null,
      operatorCode: p.operatorCode?.trim() || null,
      tillName: p.tillName?.trim() || null,
      baseUrl: p.baseUrl?.trim() || null,
      hotelId: p.hotelId?.trim() || null,
      buildingId: p.buildingId?.trim() || null,
      sapClient: p.sapClient?.trim() || null,
      hasAdfsPassword: !!p.adfsPasswordEnc,
      hasTotpSecret: !!p.totpSecretEnc,
      hasSapPassword: !!p.sapPasswordEnc,
      hasOperatorPassword: !!p.operatorPasswordEnc,
    };
  }

  // ------------------------- AI helpers -----------------------------------

  private parseAiPersisted(raw: unknown): AiConfigPersisted {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const o = raw as Record<string, unknown>;
    return {
      openaiApiKeyEnc:
        typeof o.openaiApiKeyEnc === 'string' ? o.openaiApiKeyEnc : undefined,
      openaiModel:
        typeof o.openaiModel === 'string' ? o.openaiModel : undefined,
    };
  }

  private mergeAiInput(
    prev: AiConfigPersisted,
    dto: UpdateAiConfigDto,
  ): AiConfigPersisted {
    const next: AiConfigPersisted = { ...prev };
    if (dto.openaiApiKey !== undefined && dto.openaiApiKey.trim().length > 0) {
      next.openaiApiKeyEnc = this.cipher.encrypt(dto.openaiApiKey.trim());
    }
    if (dto.openaiModel !== undefined) {
      const m = dto.openaiModel.trim();
      next.openaiModel = m.length > 0 ? m : undefined;
    }
    return next;
  }

  private metaFromAiRaw(raw: unknown) {
    const p = this.parseAiPersisted(raw);
    return {
      hasOpenaiApiKey: !!p.openaiApiKeyEnc,
      openaiModel: p.openaiModel?.trim() || DEFAULT_OPENAI_MODEL,
    };
  }

  // ------------------------- BernTicket helpers ---------------------------

  private parseBernTicketPersisted(raw: unknown): BernTicketPumaPersisted {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const o = raw as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
    return {
      baseUrl: str(o.baseUrl),
      username: str(o.username),
      passwordEnc: str(o.passwordEnc),
      apiTokenEnc: str(o.apiTokenEnc),
      hostId: str(o.hostId),
    };
  }

  private mergeBernTicketInput(
    prev: BernTicketPumaPersisted,
    dto: UpdateBernTicketPumaDto,
  ): BernTicketPumaPersisted {
    const next: BernTicketPumaPersisted = { ...prev };
    if (dto.baseUrl !== undefined) next.baseUrl = dto.baseUrl.trim();
    if (dto.username !== undefined) next.username = dto.username.trim();
    if (dto.hostId !== undefined) next.hostId = dto.hostId.trim();
    if (dto.password !== undefined && dto.password.length > 0) {
      next.passwordEnc = this.cipher.encrypt(dto.password);
    }
    if (dto.clearApiToken) {
      delete next.apiTokenEnc;
    } else if (dto.apiToken !== undefined && dto.apiToken.trim().length > 0) {
      next.apiTokenEnc = this.cipher.encrypt(dto.apiToken.trim());
    }
    return next;
  }

  /** What the admin page shows: stored values, and which ones come from the .env instead. */
  private metaFromBernTicketRaw(raw: unknown) {
    const p = this.parseBernTicketPersisted(raw);
    const env = bernTicketPumaEnv();
    return {
      baseUrl: p.baseUrl?.trim() || null,
      username: p.username?.trim() || null,
      hasPassword: !!p.passwordEnc,
      hasApiToken: !!p.apiTokenEnc,
      hostId: p.hostId?.trim() || null,
      env: {
        baseUrl: env.baseUrl || null,
        username: env.username || null,
        hasPassword: !!env.password,
        hasApiToken: !!env.apiToken,
        hostId: env.hostId || null,
        useCycleTls: env.useCycleTls,
      },
      defaultBaseUrl: DEFAULT_PUMA_BASE_URL,
    };
  }
}
