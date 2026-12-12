'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type WakeLockSentinelLike = {
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
};

type NavigatorWithWakeLock = Navigator & {
  wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
};

/**
 * Keeps the screen awake while the page is visible (Screen Wake Lock API).
 * The on/off choice is remembered in localStorage under `storageKey`; default is on.
 * Browsers drop the lock when the tab is hidden, so it is requested again on return.
 */
export function useWakeLock(storageKey: string) {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [active, setActive] = useState(false);
  const sentinel = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    const ok = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
    setSupported(ok);
    if (ok) setEnabled(window.localStorage.getItem(storageKey) !== '0');
  }, [storageKey]);

  useEffect(() => {
    if (!supported || !enabled) return;
    let cancelled = false;

    const request = async () => {
      if (sentinel.current || document.visibilityState !== 'visible') return;
      try {
        const lock = await (navigator as NavigatorWithWakeLock).wakeLock.request('screen');
        if (cancelled) {
          void lock.release().catch(() => undefined);
          return;
        }
        sentinel.current = lock;
        setActive(true);
        lock.addEventListener('release', () => {
          if (sentinel.current === lock) sentinel.current = null;
          setActive(false);
        });
      } catch {
        setActive(false);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void request();
    };

    void request();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      const lock = sentinel.current;
      sentinel.current = null;
      setActive(false);
      void lock?.release().catch(() => undefined);
    };
  }, [supported, enabled]);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      window.localStorage.setItem(storageKey, next ? '1' : '0');
      return next;
    });
  }, [storageKey]);

  return { supported, enabled, active, toggle };
}
