'use client';

import { useEffect, useState } from 'react';

/** Ticks once a minute, so a date in the sidebar rolls over at midnight. */
export function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
