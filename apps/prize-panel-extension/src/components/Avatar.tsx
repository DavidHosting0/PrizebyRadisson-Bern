import { useRef } from 'react';
import clsx from 'clsx';
import { personMark } from '@/lib/person-mark';

type Props = {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
  /** The signed-in person in the header and the menu: a tile like in the website's sidebar. */
  square?: boolean;
};

export function Avatar({ name, url, size = 32, className, square }: Props) {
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
        'inline-flex shrink-0 select-none items-center justify-center overflow-hidden font-semibold',
        square && 'border border-p-line bg-p-surface text-p-text',
        className,
      )}
      style={{
        width: size,
        height: size,
        borderRadius: square ? Math.round(size * 0.31) : '50%',
        fontSize: Math.max(9.5, Math.round(size * 0.37)),
        ...(!src && !square && { background, color }),
      }}
      aria-label={name}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" draggable={false} /> : <span>{initials}</span>}
    </span>
  );
}
