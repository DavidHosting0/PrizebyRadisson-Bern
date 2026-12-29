import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Icon, IconTile, type IconName } from '@/components/ui/panel-ui';
import type { DayInfoDto, WeatherKind } from '@housekeeping/shared';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { BERNESE, dayOfYear, isDark, isoWeek, nextEvent, sunTimes } from '@/lib/day-info';
import { dayUi } from '@/lib/day-ui';
import { funDay } from '@/lib/fun-days';
import { DaytimeIcon, type Daypart } from './DaytimeIcon';

const CLOUD = 'M160.06,40A88.1,88.1,0,0,0,81.29,88.67h0A87.48,87.48,0,0,0,72,127.73,8.18,8.18,0,0,1,64.57,136,8,8,0,0,1,56,128a103.66,103.66,0,0,1,5.34-32.92,4,4,0,0,0-4.75-5.18A64.09,64.09,0,0,0,8,152c0,35.19,29.75,64,65,64H160a88.09,88.09,0,0,0,87.93-91.48C246.11,77.54,207.07,40,160.06,40Z';

/** Weather and Aare; undefined with an older server or without a connection, and the card leaves those parts out. */
export function useDayInfo(): DayInfoDto | undefined {
  return useQuery({
    queryKey: ['day-info'],
    queryFn: () => api<DayInfoDto>('/day-info'),
    retry: false,
    staleTime: 10 * 60_000,
    refetchInterval: 15 * 60_000,
  }).data;
}

/** The time-of-day picture with today's weather in front of it. */
export function WeatherIcon({ part, weather = 'clear', size = 28 }: { part: Daypart; weather?: WeatherKind; size?: number }) {
  if (weather === 'clear') return <DaytimeIcon part={part} size={size * 0.94} />;
  const wet = weather === 'rain' || weather === 'storm';
  return (
    <span className="wx relative block shrink-0" style={{ width: size, height: size }} aria-hidden>
      <span className="absolute [--dt-moon:var(--dt-star)]" style={{ right: -size * 0.05, top: -size * 0.07 }}>
        <DaytimeIcon part={part} size={size * 0.82} />
      </span>
      <svg className="absolute inset-0" width={size} height={size} viewBox="0 0 28 28" fill="none">
        <path d={CLOUD} transform="translate(0.4 8.6) scale(0.068)" fill="var(--wx-cloud)" stroke="var(--p-canvas)" strokeWidth="20" paintOrder="stroke" />
        {wet && [5.5, 9.5, 13.5].map((x, i) => (
          <path key={x} className="wx-drop" style={{ animationDelay: `${i * 0.35}s` }} d={`M${x} 23.8l-1 2.6`} stroke="var(--wx-rain)" strokeWidth="1.7" strokeLinecap="round" />
        ))}
        {weather === 'storm' && <path d="M10.6 15l-2.6 4.4h2.6l-1.2 3.8 4-5.2h-2.7l1.4-3z" fill="var(--dt-sun)" stroke="var(--p-canvas)" strokeWidth="0.8" paintOrder="stroke" />}
        {weather === 'snow' && [5, 9.3, 13.6].map((x, i) => (
          <circle key={x} className="wx-flake" style={{ animationDelay: `${i * 0.8}s` }} cx={x} cy={25} r="1.15" fill="var(--wx-snow)" />
        ))}
        {weather === 'fog' && <path className="wx-fog" d="M3 24.6h12M7 27h11" stroke="var(--wx-cloud)" strokeWidth="1.6" strokeLinecap="round" />}
      </svg>
    </span>
  );
}

const SMALL: Record<WeatherKind, IconName> = {
  clear: 'sun',
  cloudy: 'cloud',
  rain: 'cloudRain',
  snow: 'cloudSnow',
  fog: 'cloudFog',
  storm: 'cloudLightning',
};

function Row({ icon, title, sub, onClick, label }: { icon: IconName; title: ReactNode; sub: ReactNode; onClick?: () => void; label?: string }) {
  const inner = (
    <>
      <IconTile name={icon} size={30} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-medium leading-[17px] text-p-text">{title}</span>
        <span className="line-clamp-2 text-[11px] leading-[15px] text-p-muted">{sub}</span>
      </span>
    </>
  );
  const cls = 'flex w-full items-center gap-2.5 px-2.5 py-[6px] text-left';
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={onClick} title={label} className={clsx(cls, 'transition hover:bg-p-hover')}>{inner}</button>
      ) : (
        <div className={cls}>{inner}</div>
      )}
    </li>
  );
}

/** Both ask to be named: MET Norway with its licence (CC BY 4.0), the Federal Office for the Environment with its station. */
const SOURCES = ['https://api.met.no/doc/License', 'https://www.hydrodaten.admin.ch/de/2135.html'];

const BITS = ['#e62e8a', '#f2c46d', '#5b9bd5', '#4bb27a', '#e8955a'];

/** Behind the picture next to the greeting: time, date, weather and a few things to smile about. */
export function DayCard({ part, info, onClose }: { part: Daypart; info: DayInfoDto | undefined; onClose: () => void }) {
  const { locale, intl } = useI18n();
  const t = useMemo(() => dayUi(locale), [locale]);
  const [now, setNow] = useState(() => new Date());
  const [word, setWord] = useState(() => dayOfYear(new Date()) % BERNESE.length);
  const [party, setParty] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const today = now.toDateString();
  const sun = useMemo(() => {
    const at = new Date(today);
    const here = sunTimes(at);
    const next = sunTimes(new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1));
    const more = (next.set.getTime() - next.rise.getTime() - here.set.getTime() + here.rise.getTime()) / 60_000;
    return { ...here, more: (more < 0 ? -1 : 1) * Math.max(1, Math.round(Math.abs(more))) };
  }, [today]);

  const time = (d: Date, timeZone?: string) => d.toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit', timeZone });
  const degrees = (temp: number) => `${temp < 0 ? '−' : ''}${Math.abs(temp)}°`;
  const [current, ...later] = info?.weather ?? [];
  const [sky, tip] = current ? t.sky[current.kind === 'clear' && isDark(now) ? 'clearNight' : current.kind] : [];
  const day = funDay(now, t.german);
  const event = nextEvent(now);
  const [bernese, german, english] = BERNESE[word];
  const row = '[&>li+li]:relative [&>li+li]:before:absolute [&>li+li]:before:left-[50px] [&>li+li]:before:right-3 [&>li+li]:before:top-0 [&>li+li]:before:h-px [&>li+li]:before:bg-p-line';

  return (
    <>
      <button type="button" tabIndex={-1} aria-hidden className="fixed inset-0 z-40 cursor-default" onClick={onClose} />
      <div
        role="dialog"
        aria-label={t.today}
        className="day-card panel-scroll-hidden absolute inset-x-2.5 top-[50px] z-50 max-h-[calc(100vh-60px)] overflow-y-auto overflow-x-hidden rounded-[16px] border border-p-line bg-p-surface shadow-lift [--p-canvas:var(--p-surface)]"
      >
        <div className="flex items-center gap-3 px-3.5 pb-2 pt-3">
          <div className="min-w-0 flex-1">
            <p className="text-[27px] font-semibold leading-[30px] tracking-[-0.03em] tabular-nums text-p-text">{time(now)}</p>
            <p className="mt-0.5 truncate text-[12.5px] font-medium leading-[17px] text-p-text">
              {now.toLocaleDateString(intl, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <p className="truncate text-[11px] leading-[15px] text-p-muted">
              {t.week(isoWeek(now), dayOfYear(now), dayOfYear(new Date(now.getFullYear(), 11, 31)))}
            </p>
          </div>
          <WeatherIcon part={part} weather={current?.kind} size={54} />
        </div>
        {current && (
          <div className="mx-2.5 mb-1.5 rounded-[12px] bg-p-hover px-1 pb-1.5 pt-2">
            <p className="truncate px-2 text-[12px] font-semibold leading-4 text-p-text">Bern: {sky}</p>
            <p className="truncate px-2 text-[11px] leading-[15px] text-p-muted">{tip}</p>
            <ul className="mt-1.5 grid auto-cols-fr grid-flow-col text-center">
              {[current, ...later].map(({ at, kind, temp }, i) => {
                const when = new Date(at);
                const label = i === 0 ? t.now : when.toDateString() !== today && i === later.length ? t.tomorrow : t.hour(when.getHours());
                return (
                  <li key={at} className="flex min-w-0 flex-col items-center gap-0.5">
                    <span className="max-w-full truncate text-[10.5px] leading-[13px] text-p-muted">{label}</span>
                    <Icon name={kind === 'clear' && isDark(when) ? 'moonStars' : SMALL[kind]} size={20} className="text-[color:var(--p-icon)]" />
                    <span className="text-[12px] font-semibold leading-4 tabular-nums text-p-text">{degrees(temp)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <ul className={clsx('relative pb-1.5', row)}>
          {day && <Row icon="confetti" title={day} sub={t.celebrated} label={t.confetti} onClick={() => setParty((n) => n + 1)} />}
          {info?.aare != null && (
            <Row
              icon="waves"
              title={t.aare(info.aare.toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}
              sub={t.aareSub(info.aare)}
            />
          )}
          <Row
            icon="quotes"
            title={`«${bernese}»`}
            sub={t.bernese(t.german ? german : english)}
            label={t.nextWord}
            onClick={() => setWord((n) => (n + 1) % BERNESE.length)}
          />
          <Row icon="sunset" title={t.sun(time(sun.rise, 'Europe/Zurich'), time(sun.set, 'Europe/Zurich'))} sub={t.daylight(sun.more)} />
          <Row icon="hourglass" title={t.until(event.days, event.event)} sub={t.joy} />
          {party > 0 && (
            <li key={party} aria-hidden className="pointer-events-none !absolute left-6 top-4 before:!hidden">
              {Array.from({ length: 22 }, (_, i) => (
                <i
                  key={i}
                  className="bit"
                  style={{
                    background: BITS[i % 5],
                    ['--x' as string]: `${((i * 47) % 230) - 10}px`,
                    ['--y' as string]: `${-40 - ((i * 31) % 90)}px`,
                    ['--r' as string]: `${(i * 97) % 540}deg`,
                    animationDelay: `${(i % 6) * 0.03}s`,
                  }}
                />
              ))}
            </li>
          )}
        </ul>
        <p className="flex justify-center gap-1.5 px-3.5 pb-2 text-[10px] leading-3 text-p-muted empty:hidden">
          {[current && 0, info?.aare != null && 1].map(
            (i) =>
              typeof i === 'number' && (
                <a key={i} href={SOURCES[i]} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {t.sources[i]}
                </a>
              ),
          )}
        </p>
      </div>
    </>
  );
}
