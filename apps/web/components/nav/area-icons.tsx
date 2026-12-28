import type { ComponentType } from 'react';
import type { ReceptionAreaId } from '@/lib/reception-areas';
import type { SupervisorAreaId } from '@/lib/supervisor-areas';

type IconProps = { className?: string };

/** Filled 24×24 icons for the reception and supervisor sidebar rails. */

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

export function AreaIconChat({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M4 3.5h16a2 2 0 012 2V16a2 2 0 01-2 2h-7.6l-4.8 3.4A1 1 0 016 20.6V18H4a2 2 0 01-2-2V5.5a2 2 0 012-2zm4 6.95a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6zm4 0a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6zm4 0a1.3 1.3 0 100 2.6 1.3 1.3 0 000-2.6z"
      />
    </svg>
  );
}

export function AreaIconMail({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M2.3 6.4A2 2 0 014 5h16a2 2 0 011.7 1.4L12 12.5 2.3 6.4z" />
      <path d="M2 8.8l9.5 5.9a1 1 0 001 0L22 8.8V17a2 2 0 01-2 2H4a2 2 0 01-2-2V8.8z" />
    </svg>
  );
}

export function AreaIconGuides({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M2.5 5.5a1 1 0 011-1c3 0 5.4.7 7.3 2v13.4a.8.8 0 01-1.2.7C8 19.8 6 19.4 3.5 19.4a1 1 0 01-1-1V5.5z" />
      <path d="M13.2 6.5c1.9-1.3 4.3-2 7.3-2a1 1 0 011 1v12.9a1 1 0 01-1 1c-2.5 0-4.5.4-6.1 1.2a.8.8 0 01-1.2-.7V6.5z" />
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

export function AreaIconArrivalCheck({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M9 2.5h6a1 1 0 011 1V4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2v-.5a1 1 0 011-1zm1 1.5v1.5h4V4h-4zm5.7 7.3a1 1 0 00-1.4 0L11 14.6l-1.3-1.3a1 1 0 00-1.4 1.4l2 2a1 1 0 001.4 0l4-4a1 1 0 000-1.4z"
      />
    </svg>
  );
}

export function AreaIconTicket({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M4 5h16a2 2 0 012 2v2.5a1 1 0 01-.8 1 1.5 1.5 0 000 3 1 1 0 01.8 1V17a2 2 0 01-2 2H4a2 2 0 01-2-2v-2.5a1 1 0 01.8-1 1.5 1.5 0 000-3 1 1 0 01-.8-1V7a2 2 0 012-2zm11 2.5a.75.75 0 00-.75.75v.5a.75.75 0 001.5 0v-.5A.75.75 0 0015 7.5zm0 3.5a.75.75 0 00-.75.75v.5a.75.75 0 001.5 0v-.5A.75.75 0 0015 11zm0 3.5a.75.75 0 00-.75.75v.5a.75.75 0 001.5 0v-.5a.75.75 0 00-.75-.75z"
      />
    </svg>
  );
}

/** Calendar page with columns: rooms per day. */
export function AreaIconForecast({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M7 2.5a1 1 0 011 1V4h8v-.5a1 1 0 012 0V4h1a2 2 0 012 2v13a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2h1v-.5a1 1 0 011-1zM7.6 12a1.1 1.1 0 00-1.1 1.1v3.3a1.1 1.1 0 002.2 0v-3.3A1.1 1.1 0 007.6 12zm4.4-3.5a1.1 1.1 0 00-1.1 1.1v6.8a1.1 1.1 0 002.2 0V9.6A1.1 1.1 0 0012 8.5zm4.4 2a1.1 1.1 0 00-1.1 1.1v4.8a1.1 1.1 0 002.2 0v-4.8a1.1 1.1 0 00-1.1-1.1z"
      />
    </svg>
  );
}

export const RECEPTION_AREA_ICONS: Record<ReceptionAreaId, ComponentType<IconProps>> = {
  start: AreaIconStart,
  chat: AreaIconChat,
  forecast: AreaIconForecast,
  guests: AreaIconGuests,
  arrivalCheck: AreaIconArrivalCheck,
  bernticket: AreaIconTicket,
  service: AreaIconService,
  rooms: AreaIconRooms,
  puzzle: AreaIconMail,
  shift: AreaIconShift,
  guides: AreaIconGuides,
  reviews: AreaIconReviews,
  backup: AreaIconBackup,
};

export function AreaIconBoard({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="9.5" y="4" width="5" height="11" rx="1.5" />
      <rect x="16" y="4" width="5" height="13.5" rx="1.5" />
    </svg>
  );
}

export function AreaIconCleaning({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M7 3a1 1 0 011-1h6.6a1 1 0 01.8.4l1.4 1.9a1 1 0 01-.8 1.7H8a1 1 0 01-1-1V3z" />
      <path d="M9 7h4v2.2H9z" />
      <path d="M8.2 10.2h5.6a2.2 2.2 0 012.2 2.2V20a1 1 0 01-1 1H7a1 1 0 01-1-1v-7.6a2.2 2.2 0 012.2-2.2z" />
      <circle cx="19.5" cy="2.8" r="1" />
      <circle cx="20.2" cy="6" r="1" />
      <circle cx="19.3" cy="9.1" r="0.9" />
    </svg>
  );
}

export function AreaIconSetup({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="3" y="5" width="18" height="2" rx="1" />
      <circle cx="9" cy="6" r="2.5" />
      <rect x="3" y="11" width="18" height="2" rx="1" />
      <circle cx="15.5" cy="12" r="2.5" />
      <rect x="3" y="17" width="18" height="2" rx="1" />
      <circle cx="7" cy="18" r="2.5" />
    </svg>
  );
}

export const SUPERVISOR_AREA_ICONS: Record<SupervisorAreaId, ComponentType<IconProps>> = {
  start: AreaIconStart,
  chat: AreaIconChat,
  forecast: AreaIconForecast,
  board: AreaIconBoard,
  cleaning: AreaIconCleaning,
  rooms: AreaIconRooms,
  service: AreaIconService,
  team: AreaIconGuests,
  setup: AreaIconSetup,
};
