import { createWriteStream, promises as fs } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

/**
 * Finds the current Swiss timetable (GTFS) on opendata.swiss. Each timetable year has its own
 * dataset ("timetable-2027-gtfs2020", earlier "fahrplan-2026-gtfs2020") with a new zip twice a
 * week. The dataset's validity ("temporals") tells which one covers today.
 */

const CKAN = 'https://ckan.opendata.swiss/api/3/action';

export type GtfsResource = {
  datasetName: string;
  resourceId: string;
  fileName: string;
  url: string;
  size: number | null;
  issued: string | null;
};

type CkanResource = {
  id: string;
  format?: string;
  name?: string | Record<string, string>;
  url?: string;
  download_url?: string;
  byte_size?: number;
  size?: number;
  issued?: string;
  created?: string;
};

type CkanPackage = {
  name: string;
  temporals?: Array<{ start_date?: string; end_date?: string }>;
  resources?: CkanResource[];
};

function resourceName(r: CkanResource): string {
  if (typeof r.name === 'string') return r.name;
  return r.name?.de ?? r.name?.en ?? Object.values(r.name ?? {})[0] ?? '';
}

/** True when the dataset's validity includes the day (YYYY-MM-DD). */
export function coversDay(pkg: CkanPackage, day: string): boolean {
  return (pkg.temporals ?? []).some(
    (t) => !!t.start_date && !!t.end_date && t.start_date.slice(0, 10) <= day && day <= t.end_date.slice(0, 10),
  );
}

/** Newest GTFS zip of a dataset (by publication time, then by the date in the file name). */
export function newestResource(pkg: CkanPackage): GtfsResource | null {
  const zips = (pkg.resources ?? [])
    .map((r) => ({ r, name: resourceName(r) }))
    .filter(({ r, name }) => /zip/i.test(r.format ?? '') || /\.zip$/i.test(name))
    .filter(({ name }) => /gtfs/i.test(name));
  if (zips.length === 0) return null;
  const stamp = ({ r, name }: { r: CkanResource; name: string }) =>
    `${r.issued ?? r.created ?? ''}|${/(\d{8})\.zip$/i.exec(name)?.[1] ?? ''}`;
  zips.sort((a, b) => (stamp(a) < stamp(b) ? 1 : -1));
  const { r, name } = zips[0];
  const url = r.download_url || r.url;
  if (!url) return null;
  return {
    datasetName: pkg.name,
    resourceId: r.id,
    fileName: name,
    url,
    size: r.byte_size ?? r.size ?? null,
    issued: r.issued ?? r.created ?? null,
  };
}

async function ckan<T>(action: string, query: string, userAgent: string): Promise<T | null> {
  const res = await fetch(`${CKAN}/${action}?${query}`, {
    headers: { 'User-Agent': userAgent, Accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`opendata.swiss antwortet mit HTTP ${res.status}.`);
  const body = (await res.json()) as { success?: boolean; result?: T };
  return body.success ? (body.result ?? null) : null;
}

/** The newest timetable zip valid on `day` (YYYY-MM-DD). */
export async function findCurrentGtfs(day: string, userAgent: string): Promise<GtfsResource> {
  const year = Number(day.slice(0, 4));
  const tried: CkanPackage[] = [];
  for (const y of [year + 1, year]) {
    for (const slug of [`timetable-${y}-gtfs2020`, `fahrplan-${y}-gtfs2020`]) {
      const pkg = await ckan<CkanPackage>('package_show', `id=${slug}`, userAgent);
      if (pkg) {
        tried.push(pkg);
        break;
      }
    }
  }
  if (!tried.some((p) => coversDay(p, day))) {
    // The naming changed before; fall back to a search.
    const found = await ckan<{ results: CkanPackage[] }>(
      'package_search',
      `q=${encodeURIComponent('gtfs2020')}&rows=10&sort=${encodeURIComponent('metadata_modified desc')}`,
      userAgent,
    );
    tried.push(...(found?.results ?? []));
  }
  for (const pkg of tried.filter((p) => coversDay(p, day))) {
    const resource = newestResource(pkg);
    if (resource) return resource;
  }
  throw new Error(`Kein Fahrplan (GTFS) für ${day} auf opendata.swiss gefunden.`);
}

/** Streams the zip to disk (about 130 MB); the server answers with a short-lived signed link. */
export async function downloadGtfs(resource: GtfsResource, target: string, userAgent: string): Promise<number> {
  const res = await fetch(resource.url, {
    headers: { 'User-Agent': userAgent },
    redirect: 'follow',
    signal: AbortSignal.timeout(15 * 60_000),
  });
  if (!res.ok || !res.body) throw new Error(`Fahrplan-Download: HTTP ${res.status}.`);
  const partial = `${target}.part`;
  await pipeline(Readable.fromWeb(res.body as unknown as WebReadableStream<Uint8Array>), createWriteStream(partial));
  const { size } = await fs.stat(partial);
  if (resource.size && Math.abs(size - resource.size) > 1024) {
    await fs.rm(partial, { force: true });
    throw new Error(`Fahrplan-Download unvollständig (${size} von ${resource.size} Bytes).`);
  }
  await fs.rename(partial, target);
  return size;
}
