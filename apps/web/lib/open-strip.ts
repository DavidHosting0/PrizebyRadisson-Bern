import { useSyncExternalStore } from 'react';

/**
 * The bar with the open requests above the team chat has two sizes. `small` is remembered on this
 * device: then only a button with their number is left. `open` is the list under the bar. It cannot
 * be closed for good while something is open.
 */
export type OpenStripState = { small: boolean; open: boolean };

const KEY = 'hk_chat_open_small';
const START: OpenStripState = { small: false, open: false };
let state: OpenStripState | null = null;
const listeners = new Set<() => void>();

function read(): OpenStripState {
  if (!state) {
    let small = false;
    try {
      small = window.localStorage.getItem(KEY) === '1';
    } catch {
      /* storage blocked: large, as before */
    }
    state = { small, open: false };
  }
  return state;
}

export function setOpenStrip(next: Partial<OpenStripState>) {
  state = { ...read(), ...next };
  try {
    if (state.small) window.localStorage.setItem(KEY, '1');
    else window.localStorage.removeItem(KEY);
  } catch {
    /* lasts until the page is reloaded */
  }
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

export function useOpenStrip(): OpenStripState {
  return useSyncExternalStore(subscribe, read, () => START);
}
