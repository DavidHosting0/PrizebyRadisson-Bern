/**
 * The sidebar itself is now CategorySidebar. This path stays for the forecast page (pull request
 * 58), which imports the clock from here; delete it once that import points to the hook.
 */
export { useMinuteClock } from '@/lib/hooks/useMinuteClock';
