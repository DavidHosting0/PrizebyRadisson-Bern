import { Logger } from '@nestjs/common';
import { openBalanceFromFolios, type OpenBalance } from '@housekeeping/shared';
import type { EmmaCookieJar } from './emma-cookie-jar';
import { emmaHttpFetchCsrfToken, emmaHttpPostBatch } from './emma-http-auth';
import {
  buildODataBatchBody,
  EMMA_DEFAULT_SAP_CLIENT,
  EMMA_ODATA_RSRVS_SRV,
  parseODataBatchResponse,
  parseODataEntityJson,
  reservationOpenBalanceBatchPath,
} from './emma-odata-client';

const log = new Logger('EmmaOpenBalance');

/** Reservations per request. */
const BATCH = 20;

/**
 * What is open on the folios of these reservations. Read-only.
 * A reservation EMMA does not answer for is left out, so its last known amount stays.
 */
export async function fetchEmmaOpenBalancesFromJar(
  jar: EmmaCookieJar,
  baseUrl: string,
  opts: { hotelId: string; sapClient?: string; reservationIds: string[] },
): Promise<Map<string, OpenBalance>> {
  const sapClient = opts.sapClient?.trim() || EMMA_DEFAULT_SAP_CLIENT;
  const found = new Map<string, OpenBalance>();
  if (opts.reservationIds.length === 0) return found;

  const csrf = await emmaHttpFetchCsrfToken(jar, baseUrl, sapClient, EMMA_ODATA_RSRVS_SRV);
  for (let i = 0; i < opts.reservationIds.length; i += BATCH) {
    const ids = opts.reservationIds.slice(i, i + BATCH);
    const specs = ids.map((id) => reservationOpenBalanceBatchPath(opts.hotelId, id, sapClient));
    const { body, contentType } = buildODataBatchBody(specs, csrf);
    const raw = await emmaHttpPostBatch(jar, baseUrl, EMMA_ODATA_RSRVS_SRV, sapClient, csrf, body, contentType, {
      label: 'reservations.openBalances',
      parts: specs,
    });

    const asked = new Set(ids);
    const failed = new Set<number>();
    for (const part of parseODataBatchResponse(raw)) {
      if (part.status < 200 || part.status >= 300) {
        failed.add(part.status);
        continue;
      }
      const reservation = parseODataEntityJson(part.body);
      // Matched by the number in the answer, never by position: an amount must not land on another guest.
      const id = String(reservation?.ReservationId ?? '').trim();
      if (!reservation || !asked.has(id)) continue;
      const folios = (reservation.Folios as { results?: unknown } | undefined)?.results;
      const open = openBalanceFromFolios(
        reservation,
        Array.isArray(folios) ? folios.filter((f): f is Record<string, unknown> => !!f && typeof f === 'object') : [],
      );
      if (open) found.set(id, open);
    }
    if (failed.size > 0) log.warn(`[Open balances] EMMA refused some reads (HTTP ${[...failed].join(', ')})`);
  }
  return found;
}
