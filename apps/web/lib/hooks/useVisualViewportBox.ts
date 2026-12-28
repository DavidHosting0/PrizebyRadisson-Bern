'use client';

import { useEffect, useState } from 'react';

/**
 * The part of the screen that the on-screen keyboard leaves free. A chat that fills the whole
 * screen takes exactly this place, so its head and the newest message stay in sight.
 */
export function useVisualViewportBox(active: boolean): { top: number; height: number } | null {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);

  useEffect(() => {
    const view = window.visualViewport;
    if (!active || !view) {
      setBox(null);
      return;
    }
    const sync = () => {
      const next = { top: Math.round(view.offsetTop), height: Math.round(view.height) };
      setBox((old) => (old?.top === next.top && old.height === next.height ? old : next));
    };
    sync();
    view.addEventListener('resize', sync);
    view.addEventListener('scroll', sync);
    return () => {
      view.removeEventListener('resize', sync);
      view.removeEventListener('scroll', sync);
    };
  }, [active]);

  return box;
}
