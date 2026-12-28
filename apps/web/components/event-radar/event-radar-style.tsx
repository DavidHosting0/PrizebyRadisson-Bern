import type { EventRadarCategory, EventRadarCity, EventRadarSize, EventRadarStatus } from '@housekeeping/shared';

/** Strong, solid colours per size: red = very large … green = small, slate = holidays. */
export const SIZE_STYLE: Record<EventRadarSize, { solid: string; text: string; dot: string; badge: string }> = {
  XL: { solid: 'bg-red-600', text: 'text-white', dot: 'bg-red-500', badge: 'bg-red-600 text-white' },
  L: { solid: 'bg-orange-600', text: 'text-white', dot: 'bg-orange-500', badge: 'bg-orange-600 text-white' },
  M: { solid: 'bg-blue-600', text: 'text-white', dot: 'bg-blue-500', badge: 'bg-blue-600 text-white' },
  S: { solid: 'bg-green-600', text: 'text-white', dot: 'bg-green-500', badge: 'bg-green-600 text-white' },
  INFO: {
    solid: 'bg-slate-600/80 ring-1 ring-inset ring-slate-400/30',
    text: 'text-slate-100',
    dot: 'bg-slate-400',
    badge: 'bg-slate-600 text-slate-100',
  },
};

/** Hex of the same colours for the pressure row. */
export const SIZE_HEX: Record<EventRadarSize, string> = {
  XL: '#DC2626',
  L: '#EA580C',
  M: '#2563EB',
  S: '#16A34A',
  INFO: '#64748B',
};

/** Translation keys under eventRadar.* */
export const SIZE_KEY: Record<EventRadarSize, string> = {
  XL: 'size.XL',
  L: 'size.L',
  M: 'size.M',
  S: 'size.S',
  INFO: 'size.INFO',
};

export const CITY_KEY: Record<EventRadarCity, string> = {
  BERN: 'city.BERN',
  THUN: 'city.THUN',
  FRIBOURG: 'city.FRIBOURG',
  INTERLAKEN: 'city.INTERLAKEN',
  CH: 'city.CH',
};

export const STATUS_KEY: Record<EventRadarStatus, string> = {
  CONFIRMED: 'status.CONFIRMED',
  TENTATIVE: 'status.TENTATIVE',
  SOLD_OUT: 'status.SOLD_OUT',
  CANCELLED: 'status.CANCELLED',
};

type IconProps = { className?: string };

function Svg({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

const ICONS: Record<EventRadarCategory, (p: IconProps) => JSX.Element> = {
  FAIR: (p) => (
    <Svg {...p}>
      <path d="M3 21V9l9-5 9 5v12" />
      <path d="M7 21v-7h10v7M3 21h18" />
    </Svg>
  ),
  CONGRESS: (p) => (
    <Svg {...p}>
      <rect x="3" y="4" width="18" height="12" rx="1.5" />
      <path d="M8 20h8M12 16v4M7 12l3-3 2 2 4-4" />
    </Svg>
  ),
  SPORT: (p) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7l4 3-1.5 4.5h-5L8 10z" />
      <path d="M12 3v4M21 10.5l-5-.5M18 19l-3.5-4.5M6 19l3.5-4.5M3 10.5l5-.5" />
    </Svg>
  ),
  CONCERT: (p) => (
    <Svg {...p}>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </Svg>
  ),
  POLITICS: (p) => (
    <Svg {...p}>
      <path d="M3 21h18M4 10h16M12 3l8 4H4z" />
      <path d="M6 10v8M10 10v8M14 10v8M18 10v8" />
    </Svg>
  ),
  FESTIVAL: (p) => (
    <Svg {...p}>
      <path d="M4 21l4-14 4 14M12 21l4-14 4 14" />
      <path d="M2 7c3 2 6 2 10 0s7-2 10 0" />
    </Svg>
  ),
  CULTURE: (p) => (
    <Svg {...p}>
      <path d="M4 5h16v6a8 8 0 01-16 0z" />
      <path d="M9 10h.01M15 10h.01M9 14c1.5 1.5 4.5 1.5 6 0" />
    </Svg>
  ),
  HOLIDAY: (p) => (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18M12 13l1 2h2l-1.6 1.3.6 2.2-2-1.3-2 1.3.6-2.2L9 15h2z" />
    </Svg>
  ),
  SCHOOL_HOLIDAY: (p) => (
    <Svg {...p}>
      <path d="M17 14a5 5 0 10-10 0" />
      <path d="M12 4v2M4.9 7.1l1.4 1.4M19.1 7.1l-1.4 1.4M3 18h18M6 21h12" />
    </Svg>
  ),
  OTHER: (p) => (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </Svg>
  ),
};

export function CategoryIcon({ category, className }: { category: EventRadarCategory; className?: string }) {
  const Icon = ICONS[category] ?? ICONS.OTHER;
  return <Icon className={className} />;
}

export function IconExternal({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
    </Svg>
  );
}

export function IconSparkles({ className }: IconProps) {
  return (
    <Svg className={className}>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
      <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
    </Svg>
  );
}

/**
 * Occupancy bars: brighter = fuller, in the light theme darker = fuller (kept apart from the
 * red…green event sizes). The bar colours are in app/light-theme.css.
 */
export function occupancyColor(percent: number): { bar: string; text: string } {
  if (percent >= 95) return { bar: 'var(--occupancy-full)', text: 'text-cyan-200' };
  if (percent >= 80) return { bar: 'var(--occupancy-high)', text: 'text-sky-300' };
  if (percent >= 50) return { bar: 'var(--occupancy-half)', text: 'text-sky-400/90' };
  return { bar: 'var(--occupancy-low)', text: 'text-slate-400' };
}
