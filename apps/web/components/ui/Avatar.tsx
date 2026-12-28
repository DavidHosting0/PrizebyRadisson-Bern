'use client';

import { useRef } from 'react';
import clsx from 'clsx';
import { AVATAR_COLORS, avatarColorIndex, avatarInitials } from '@housekeeping/shared';

/**
 * Displays a user's profile picture when available, otherwise draws a colored
 * circle with their initials. Color is derived deterministically from the name
 * so the same person stays visually stable across the UI.
 */
type Props = {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
  ring?: boolean;
};

/** Text colors in the same order as AVATAR_COLORS, for names shown next to an avatar. */
const NAME_COLORS = [
  'text-rose-300',
  'text-amber-300',
  'text-emerald-300',
  'text-teal-300',
  'text-sky-300',
  'text-indigo-300',
  'text-fuchsia-300',
  'text-lime-300',
];

/** Same hue as the person's initials avatar, as a text color (e.g. their name in the chat). */
export function nameColorFor(name: string): string {
  return NAME_COLORS[avatarColorIndex(name)];
}

export function Avatar({ name, url, size = 36, className, ring }: Props) {
  const dim = { width: size, height: size } as const;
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

  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold select-none',
        ring && 'ring-2 ring-white shadow-card',
        className,
      )}
      style={{
        ...dim,
        ...(src ? undefined : AVATAR_COLORS[avatarColorIndex(name)]),
        fontSize: Math.max(10, Math.round(size * 0.4)),
      }}
      aria-label={name}
    >
      {src ? (
        <img src={src} alt={name} className="h-full w-full object-cover" draggable={false} />
      ) : (
        <span>{avatarInitials(name)}</span>
      )}
    </span>
  );
}
