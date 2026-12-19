/**
 * EMMA runs on emma.rhg.radissonhotels.com. Only the address counts, never what a
 * page looks like or has in its link: any website could imitate that and would then
 * get activation codes shown. www is Radisson's public booking site.
 */
export function isEmmaPage(hostname: string = window.location.hostname): boolean {
  const host = hostname.toLowerCase();
  return host.endsWith('.radissonhotels.com') && host !== 'www.radissonhotels.com';
}
