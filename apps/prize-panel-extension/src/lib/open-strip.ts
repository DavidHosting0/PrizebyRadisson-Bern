import { useSyncExternalStore } from 'react';
import { STORAGE_KEYS, storageGetBoolean, storageSet } from './storage';

/** Size of the bar with the open requests: large, or only their number next to the switch. */
export type OpenStripState = { small: boolean; open: boolean };

let state: OpenStripState = { small: false, open: false };
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

void storageGetBoolean(STORAGE_KEYS.chatOpenSmall).then((small) => {
  if (!small) return;
  state = { ...state, small };
  tell();
});

export function setOpenStrip(next: Partial<OpenStripState>) {
  state = { ...state, ...next };
  if (next.small !== undefined) void storageSet({ [STORAGE_KEYS.chatOpenSmall]: next.small });
  tell();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useOpenStrip = () => useSyncExternalStore(subscribe, () => state);
