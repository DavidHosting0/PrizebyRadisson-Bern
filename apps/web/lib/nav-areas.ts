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

/** The area whose pages match the current path best. */
export function findNavArea<A extends { hrefs: string[] }>(path: string, areas: A[], rootHref: string): A | undefined {
  const href = matchNavHref(path, areas.flatMap((area) => area.hrefs), rootHref);
  return areas.find((area) => href !== null && area.hrefs.includes(href));
}
