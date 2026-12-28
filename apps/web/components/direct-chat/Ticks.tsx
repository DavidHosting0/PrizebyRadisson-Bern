import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { IconCheck, IconChecks } from '@/components/nav/duotone-icons';

/** One tick: sent. Two in blue: read. */
export function Ticks({ read }: { read: boolean }) {
  const t = useTranslations('directChat');
  const label = t(read ? 'read' : 'sent');
  return (
    <span className={clsx('dm-tick', read && 'is-read')} role="img" aria-label={label} title={label}>
      {read ? <IconChecks /> : <IconCheck />}
    </span>
  );
}
