'use client';

import { useEffect, useState } from 'react';

/**
 * `window.matchMedia` as state. Reads the real value on the first client render so layouts do not
 * flash; `fallback` is used on the server. Only use it below a client-only gate (e.g. after auth has
 * loaded), otherwise server and client markup can differ.
 */
export function useMediaQuery(query: string, fallback = false): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window === 'undefined' ? fallback : window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, [query]);

  return matches;
}
