import clsx from 'clsx';
import { Icon } from '@/components/ui/panel-ui';
import { useI18n } from '@/i18n';

/** One tick: sent. Two in blue: read. */
export function Ticks({ read, onBlue }: { read: boolean; onBlue?: boolean }) {
  const { m } = useI18n();
  const label = read ? m.direct.read : m.direct.sent;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={clsx('inline-flex shrink-0', read ? (onBlue ? 'text-[#8fd0ff]' : 'text-[color:var(--t-sky)]') : 'text-current')}
    >
      <Icon name={read ? 'checks' : 'check'} size={13} />
    </span>
  );
}
