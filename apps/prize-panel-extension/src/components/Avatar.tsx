import { useRef } from 'react';
import clsx from 'clsx';
import { personMark } from '@/lib/person-mark';

type Props = {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
};

export function Avatar({ name, url, size = 32, className }: Props) {
  const stableRef = useRef(url || '');
  if (url) {
    const base = url.split('?')[0];
    if (!stableRef.current || stableRef.current.split('?')[0] !== base) {
      stableRef.current = url;
    }
  } else {
    stableRef.current = '';
  }
  const src = url ? stableRef.current : null;
  const { initials, background, color } = personMark(name);

  return (
    <span
      className={clsx(
        'inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold',
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.36)),
        ...(!src && { background, color }),
      }}
      aria-label={name}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" draggable={false} /> : <span>{initials}</span>}
    </span>
  );
}
