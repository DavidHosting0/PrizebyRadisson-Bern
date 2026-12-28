'use client';

import { useMediaQuery } from '@/lib/hooks/useMediaQuery';

/** Smaller side of the screen below which a device is a phone, also when it is held sideways. */
const PHONE_SIDE = 600;

/**
 * Whether to show the phone view where nobody chooses it (administration): on phones and in narrow
 * windows. Turning a phone does not change it, so forms keep what was typed. Like useMediaQuery,
 * only for pages behind a client-only gate.
 */
export function useIsPhone(): boolean {
  const narrow = useMediaQuery('(max-width: 767px)');
  return narrow || (typeof window !== 'undefined' && Math.min(window.screen.width, window.screen.height) < PHONE_SIDE);
}
