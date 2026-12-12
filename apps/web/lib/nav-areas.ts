/**
 * The most specific nav href that matches the current path. The section root (`/r`, `/s`)
 * only matches exactly, so it does not swallow every other page of the section.
 */
export function matchNavHref(path: string, hrefs: string[], rootHref: string): string | null {
  let best: string | null = null;
  for (const href of hrefs) {
    const hit = href === rootHref ? path === rootHref : path === href || path.startsWith(`${href}/`);
    if (hit && (!best || href.length > best.length)) best = href;
  }
  return best;
}
