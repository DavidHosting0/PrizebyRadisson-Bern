/**
 * What the extension shows inside EMMA, and how big: one switch and one size per
 * place. Kept per browser in chrome.storage.local; by default everything is on at 100 %.
 */
import { STORAGE_KEYS, storageSet } from './storage';

export const EMMA_PLACES = ['btReservation', 'btList', 'btRooms', 'printReservation', 'roomReservation', 'roomList', 'folioCharges', 'hrsReservation'] as const;

/**
 * btReservation = BernTicket in a reservation / check-in, btList = check-in list,
 * btRooms = room status (tiles and room detail),
 * printReservation = print button in a reservation / check-in,
 * roomReservation = room suggestion in a reservation / check-in,
 * roomList = check-in list incl. the "assign all" button,
 * folioCharges = parking and breakfast buttons in the folio management,
 * hrsReservation = billing address from HRS in a reservation / check-in.
 */
export type EmmaPlace = (typeof EMMA_PLACES)[number];

export type EmmaPlaceDisplay = { show: boolean; size: number };
export type EmmaDisplay = Record<EmmaPlace, EmmaPlaceDisplay>;

/** Percent. The upper end still fits EMMA's footer bar and table columns. */
export const EMMA_SIZE = { min: 80, max: 160, step: 10, normal: 100 } as const;

function parsePlace(raw: unknown): EmmaPlaceDisplay {
  const value = (raw && typeof raw === 'object' ? raw : {}) as { show?: unknown; size?: unknown };
  const size = typeof value.size === 'number' && Number.isFinite(value.size) ? value.size : EMMA_SIZE.normal;
  const stepped = Math.round(size / EMMA_SIZE.step) * EMMA_SIZE.step;
  return {
    show: value.show !== false,
    size: Math.min(EMMA_SIZE.max, Math.max(EMMA_SIZE.min, stepped)),
  };
}

/** Stored value → complete settings. Anything missing or broken falls back to "on, 100 %". */
export function parseEmmaDisplay(raw: unknown): EmmaDisplay {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(EMMA_PLACES.map((place) => [place, parsePlace(value[place])])) as EmmaDisplay;
}

export const DEFAULT_EMMA_DISPLAY: EmmaDisplay = parseEmmaDisplay(null);

export function isDefaultEmmaDisplay(display: EmmaDisplay): boolean {
  return EMMA_PLACES.every((place) => display[place].show && display[place].size === EMMA_SIZE.normal);
}

export function loadEmmaDisplay(): Promise<EmmaDisplay> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([STORAGE_KEYS.emmaDisplay], (result) => {
        resolve(parseEmmaDisplay(result?.[STORAGE_KEYS.emmaDisplay]));
      });
    } catch {
      resolve(DEFAULT_EMMA_DISPLAY);
    }
  });
}

export function saveEmmaDisplay(display: EmmaDisplay): Promise<void> {
  return storageSet({ [STORAGE_KEYS.emmaDisplay]: display });
}

export function watchEmmaDisplay(onChange: (display: EmmaDisplay) => void): () => void {
  const listener = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
    if (area !== 'local' || !changes[STORAGE_KEYS.emmaDisplay]) return;
    onChange(parseEmmaDisplay(changes[STORAGE_KEYS.emmaDisplay].newValue));
  };
  try {
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  } catch {
    return () => undefined;
  }
}

/* ---------- In EMMA (content script) ---------- */

/** Factor for the CSS of one place, e.g. `zoom:${emmaZoom('btList')}`. */
export function emmaZoom(place: EmmaPlace): string {
  return `var(--pb-emma-${place},1)`;
}

/** Selector prefix for rules that only count while a place is enlarged. */
export function emmaLarge(place: EmmaPlace): string {
  return `:root[data-pb-emma-large~="${place}"]`;
}

/** CSS variable per place; null = not set, so at 100 % EMMA looks exactly as without this setting. */
export function emmaDisplayVars(display: EmmaDisplay): Record<string, string | null> {
  return Object.fromEntries(
    EMMA_PLACES.map((place) => {
      const { size } = display[place];
      return [`--pb-emma-${place}`, size === EMMA_SIZE.normal ? null : String(size / 100)];
    }),
  );
}

let current: EmmaDisplay = DEFAULT_EMMA_DISPLAY;
const listeners = new Set<() => void>();

export function emmaShows(place: EmmaPlace): boolean {
  return current[place].show;
}

/** 1 at 100 %, 1.6 at 160 %. */
export function emmaScale(place: EmmaPlace): number {
  return current[place].size / EMMA_SIZE.normal;
}

/** Runs when a switch or size changed while EMMA is open. */
export function onEmmaDisplayChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function applyDisplay(display: EmmaDisplay) {
  current = display;
  const root = document.documentElement;
  for (const [name, value] of Object.entries(emmaDisplayVars(display))) {
    if (value === null) root.style.removeProperty(name);
    else root.style.setProperty(name, value);
  }
  const large = EMMA_PLACES.filter((place) => display[place].size > EMMA_SIZE.normal);
  if (large.length) root.dataset.pbEmmaLarge = large.join(' ');
  else delete root.dataset.pbEmmaLarge;
}

/** Call before the EMMA watchers start, so nothing that is switched off flashes up first. */
export async function startEmmaDisplay(): Promise<void> {
  watchEmmaDisplay((display) => {
    applyDisplay(display);
    for (const listener of listeners) listener();
  });
  applyDisplay(await loadEmmaDisplay());
}
