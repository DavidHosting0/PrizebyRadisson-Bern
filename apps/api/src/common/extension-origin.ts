/** EMMA pages: a content script of our extension sends the origin of the page it runs in. */
export function isRadissonPageOrigin(origin: string): boolean {
  if (!origin.startsWith('https://')) return false;
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === 'emma.rhg.radissonhotels.com' || host.endsWith('.radissonhotels.com');
  } catch {
    return false;
  }
}

export function isExtensionOrigin(origin: string): boolean {
  return /^(chrome|moz|safari-web)-extension:\/\//.test(origin) || isRadissonPageOrigin(origin);
}
