'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

const OUTLINE_MS = 3_000;

/**
 * A notification opens its page with `?show=<id>`. Returns that id until the page says that it
 * is done with it.
 */
export function useAskedEntry(): [id: string | null, done: () => void] {
  const param = useSearchParams().get('show');
  const [id, setId] = useState<string | null>(null);

  useEffect(() => {
    if (!param) return;
    setId(param);
    // Without this, a second click on the same notification would change nothing.
    const url = new URL(window.location.href);
    url.searchParams.delete('show');
    window.history.replaceState(null, '', url.pathname + url.search);
  }, [param]);

  return [id, useCallback(() => setId(null), [])];
}

/**
 * For lists: scrolls to the entry a notification leads to and outlines it for a moment.
 * Spread `mark(id)` on each entry of the list.
 *
 * `loaded` is everything the server sent, `ready` that it is up to date, and `listed` what the
 * page shows of it. An entry that is loaded but not listed, e.g. a finished request, is returned
 * as `unlisted`, so the page can show it separately. `missing`: the server did not send it.
 */
export function useShownEntry<T extends { id: string }>(loaded: T[], ready: boolean, listed: T[] = loaded) {
  const [asked, done] = useAskedEntry();
  const [outlined, setOutlined] = useState<string | null>(null);
  const [unlistedId, setUnlistedId] = useState<string | null>(null);

  const isIn = (list: T[], id: string | null) => list.some((e) => e.id === id);
  const found = !!asked && ready && isIn(loaded, asked);
  const isListed = found && isIn(listed, asked);

  useEffect(() => {
    if (!found) return;
    setUnlistedId(isListed ? null : asked);
    setOutlined(asked);
    done();
  }, [asked, done, found, isListed]);

  useEffect(() => {
    if (!outlined) return;
    document
      .querySelector(`[data-entry="${CSS.escape(outlined)}"]`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const timer = window.setTimeout(() => setOutlined(null), OUTLINE_MS);
    return () => window.clearTimeout(timer);
  }, [outlined]);

  return {
    mark: (id: string) => ({ 'data-entry': id, className: id === outlined ? 'is-shown-entry' : undefined }),
    missing: !!asked && ready && !found,
    unlisted: isIn(listed, unlistedId) ? null : (loaded.find((e) => e.id === unlistedId) ?? null),
    closeUnlisted: () => setUnlistedId(null),
  };
}
