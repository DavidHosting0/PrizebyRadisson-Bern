import { useEffect, useId, useState } from 'react';

export type Daypart = 'morning' | 'day' | 'evening' | 'night';

/** 05–11 morning, 11–18 day, 18–22 evening, 22–05 night. */
export function daypartOf(date: Date): Daypart {
  const h = date.getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 18) return 'day';
  if (h >= 18 && h < 22) return 'evening';
  return 'night';
}

/** Re-checks the clock every minute. */
export function useDaypart(): Daypart {
  const [part, setPart] = useState(() => daypartOf(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setPart(daypartOf(new Date())), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return part;
}

const SUN = 'var(--dt-sun)';
const SUNSET = 'var(--dt-set)';
const HORIZON = 'var(--dt-horizon)';

/**
 * Small animated time-of-day picture next to the greeting. It plays once when the
 * panel opens or the band changes (the key remounts it), then only moves very slowly.
 */
export function DaytimeIcon({ part, size = 24 }: { part: Daypart; size?: number }) {
  const clip = useId().replace(/:/g, '');
  return (
    <svg key={part} width={size} height={size} viewBox="0 0 24 24" fill="none" className="daytime-icon block shrink-0" aria-hidden>
      {part === 'morning' && (
        <>
          <defs>
            <clipPath id={clip}>
              <rect x="0" y="0" width="24" height="16.5" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clip})`}>
            <g className="gi dt-rise">
              <circle cx="12" cy="16.5" r="6" fill={SUN} />
              <path d="M12 8V6.5M5.4 10.6l-1-1M18.6 10.6l1-1" stroke={SUN} strokeWidth="1.6" strokeLinecap="round" className="dt-glow" />
            </g>
          </g>
          <path d="M3 16.5h18" stroke={HORIZON} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M8 19.5h8" stroke={HORIZON} strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
        </>
      )}
      {part === 'day' && (
        <g className="gi dt-pop">
          <g className="gi dt-spin">
            <path
              d="M12 3.5v2M18 6l-1.4 1.4M20.5 12h-2M18 18l-1.4-1.4M12 20.5v-2M6 18l1.4-1.4M3.5 12h2M6 6l1.4 1.4"
              stroke={SUN}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
          <circle cx="12" cy="12" r="4" fill={SUN} />
        </g>
      )}
      {part === 'evening' && (
        <>
          <defs>
            <clipPath id={clip}>
              <rect x="0" y="0" width="24" height="15.5" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clip})`}>
            <g className="gi dt-sink">
              <circle cx="12" cy="15.5" r="5.5" fill={SUNSET} />
            </g>
          </g>
          <path d="M3 15.5h18" stroke={HORIZON} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M8 18.5h8M10 21h4" stroke={SUNSET} strokeWidth="1.6" strokeLinecap="round" opacity="0.45" />
        </>
      )}
      {part === 'night' && (
        <>
          <g className="gi dt-pop">
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z" fill="var(--dt-moon)" transform="translate(0.5 5.5) scale(0.76)" />
          </g>
          <circle cx="18.5" cy="4.5" r="1" fill="var(--dt-star)" className="dt-twinkle" />
          <circle cx="21" cy="10" r="0.8" fill="var(--dt-star)" className="dt-twinkle" style={{ animationDelay: '1.1s' }} />
          <circle cx="14.5" cy="2.6" r="0.7" fill="var(--dt-star)" className="dt-twinkle" style={{ animationDelay: '2.2s' }} />
        </>
      )}
    </svg>
  );
}
