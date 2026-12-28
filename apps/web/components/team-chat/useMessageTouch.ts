'use client';

import { useEffect, useRef, type TouchEvent } from 'react';

const HOLD_MS = 480;

/** A short buzz where the phone can do it. */
export function buzz() {
  try {
    navigator.vibrate?.(12);
  } catch {
    // Not allowed here; the menu is there all the same.
  }
}

/**
 * Finger on a message or a row: hold it for its menu, or swipe it to the right.
 * Spread the result for an entry on its element.
 */
export function useMessageTouch<T extends { id: string }>(on: {
  onHold: (entry: T, x: number, y: number) => void;
  onSwipeRight?: (entry: T) => void;
}) {
  const start = useRef<{ x: number; y: number; id: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  return (entry: T) => ({
    onTouchStart: (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0]!;
      start.current = { x, y, id: entry.id };
      held.current = false;
      stop();
      timer.current = setTimeout(() => {
        held.current = true;
        on.onHold(entry, x, y);
        buzz();
      }, HOLD_MS);
    },
    onTouchMove: (e: TouchEvent) => {
      const from = start.current;
      if (!from) return;
      const { clientX, clientY } = e.touches[0]!;
      if (Math.abs(clientX - from.x) > 12 || Math.abs(clientY - from.y) > 12) stop();
    },
    onTouchEnd: (e: TouchEvent) => {
      stop();
      const from = start.current;
      start.current = null;
      if (held.current) {
        // Otherwise lifting the finger counts as a click and closes the menu again.
        if (e.cancelable) e.preventDefault();
        held.current = false;
        return;
      }
      if (from?.id !== entry.id) return;
      const { clientX, clientY } = e.changedTouches[0]!;
      if (clientX - from.x > 64 && Math.abs(clientY - from.y) < 55) on.onSwipeRight?.(entry);
    },
    onTouchCancel: stop,
  });
}
