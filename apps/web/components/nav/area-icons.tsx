import type { ComponentType } from 'react';
import type { ReceptionAreaId } from '@/lib/reception-areas';

type IconProps = { className?: string };

/** Filled 24×24 icons for the reception sidebar rail. */

export function AreaIconStart({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M11.3 2.6a1 1 0 011.4 0l8.2 7.5a1 1 0 01-.7 1.7H19V20a1 1 0 01-1 1h-4v-6h-4v6H6a1 1 0 01-1-1v-8.2H3.8a1 1 0 01-.7-1.7l8.2-7.5z" />
    </svg>
  );
}

export function AreaIconGuests({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="9" cy="7.5" r="3.5" />
      <path d="M2.5 19c0-3.4 2.9-5.8 6.5-5.8s6.5 2.4 6.5 5.8a1 1 0 01-1 1h-11a1 1 0 01-1-1z" />
      <circle cx="17" cy="8.5" r="2.7" />
      <path d="M16.6 13.3c3 .1 4.9 2.1 4.9 4.8a.9.9 0 01-.9.9h-3.3c.1-.3.2-.7.2-1.1 0-1.8-.6-3.4-1.7-4.6h.8z" />
    </svg>
  );
}

export function AreaIconService({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2.5a1 1 0 011 1v.6a6 6 0 015 5.9v3.6l1.6 2.6a1 1 0 01-.9 1.5H5.3a1 1 0 01-.9-1.5L6 13.6V10a6 6 0 015-5.9v-.6a1 1 0 011-1z" />
      <path d="M9.5 19.2h5a2.5 2.5 0 01-5 0z" />
    </svg>
  );
}

export function AreaIconRooms({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M3 5a1 1 0 011 1v6h7V9a1 1 0 011-1h6a3 3 0 013 3v8a1 1 0 01-2 0v-2H4v2a1 1 0 01-2 0V6a1 1 0 011-1z" />
      <circle cx="7.5" cy="9.3" r="2" />
    </svg>
  );
}

export function AreaIconInbox({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M5 4h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zm0 2v7h3.6a1 1 0 01.9.6 2.7 2.7 0 005 0 1 1 0 01.9-.6H19V6H5z"
      />
    </svg>
  );
}

export function AreaIconShift({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M7 2.5a1 1 0 011 1V4h8v-.5a1 1 0 012 0V4h1a2 2 0 012 2v13a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2h1v-.5a1 1 0 011-1zm8.7 8.8a1 1 0 00-1.4 0L11 14.6l-1.3-1.3a1 1 0 00-1.4 1.4l2 2a1 1 0 001.4 0l4-4a1 1 0 000-1.4z"
      />
    </svg>
  );
}

export function AreaIconReviews({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2.8a1 1 0 01.9.6l2.2 4.6 5 .7a1 1 0 01.6 1.7l-3.7 3.6.9 5a1 1 0 01-1.5 1.1L12 17.7l-4.4 2.4a1 1 0 01-1.5-1.1l.9-5-3.7-3.6a1 1 0 01.6-1.7l5-.7 2.2-4.6a1 1 0 01.9-.6z" />
    </svg>
  );
}

export function AreaIconBackup({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M12 3a9 9 0 110 18 9 9 0 010-18zm0 5a4 4 0 100 8 4 4 0 000-8zM8.8 5.4a7 7 0 00-3.4 3.4l2.7 1.2a4 4 0 011.9-1.9L8.8 5.4zm6.4 0L14 8.1a4 4 0 011.9 1.9l2.7-1.2a7 7 0 00-3.4-3.4zM5.4 15.2a7 7 0 003.4 3.4l1.2-2.7a4 4 0 01-1.9-1.9l-2.7 1.2zm13.2 0l-2.7-1.2a4 4 0 01-1.9 1.9l1.2 2.7a7 7 0 003.4-3.4z"
      />
    </svg>
  );
}

export const RECEPTION_AREA_ICONS: Record<ReceptionAreaId, ComponentType<IconProps>> = {
  start: AreaIconStart,
  guests: AreaIconGuests,
  service: AreaIconService,
  rooms: AreaIconRooms,
  inbox: AreaIconInbox,
  shift: AreaIconShift,
  reviews: AreaIconReviews,
  backup: AreaIconBackup,
};
