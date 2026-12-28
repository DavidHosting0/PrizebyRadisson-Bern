'use client';

import { useTranslations } from 'next-intl';
import { useTheme } from '@/lib/theme-context';
import { DuoMoon, DuoSun } from '@/components/nav/duotone-icons';

/** Switches between the dark and the light look; the icon shows what a click leads to. */
export function ThemeToggle({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const { theme, setTheme } = useTheme();
  const t = useTranslations('common');
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = t(next === 'light' ? 'themeLight' : 'themeDark');
  const Icon = next === 'light' ? DuoSun : DuoMoon;
  return (
    <button type="button" className={className} onClick={() => setTheme(next)} title={label} aria-label={label}>
      <Icon className="h-5 w-5" />
      {withLabel && <span>{t(next === 'light' ? 'themeLightShort' : 'themeDarkShort')}</span>}
    </button>
  );
}
