import { useCallback, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useI18n } from '@/i18n';
import { Avatar } from '@/components/Avatar';
import { CollapseButton } from '@/components/ui/panel-ui';
import { UserMenu } from './UserMenu';
import { DayCard, WeatherIcon, useDayInfo } from './DayCard';
import { useDaypart } from './DaytimeIcon';

/** Home header in one line: picture · greeting + first name · avatar (menu) · collapse. */
export function HomeHeader({ onEmmaDisplay }: { onEmmaDisplay: () => void }) {
  const { user } = useAuth();
  const { m } = useI18n();
  const part = useDaypart();
  const info = useDayInfo();
  const [dayOpen, setDayOpen] = useState(false);
  const closeDay = useCallback(() => setDayOpen(false), []);
  const [menuOpen, setMenuOpen] = useState(false);
  if (!user) return null;

  const greeting = {
    morning: m.panel.greetingMorning,
    day: m.panel.greetingDay,
    evening: m.panel.greetingEvening,
    night: m.panel.greetingNight,
  }[part];
  const firstName = user.name.trim().split(/\s+/)[0] ?? '';

  return (
    <header className="relative flex h-[54px] shrink-0 items-center gap-2 pl-3.5 pr-2">
      <button
        type="button"
        onClick={() => setDayOpen((v) => !v)}
        aria-expanded={dayOpen}
        aria-label={m.panel.dayCard}
        title={m.panel.dayCard}
        className="-ml-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-[11px] transition hover:bg-p-tile"
      >
        <WeatherIcon part={part} weather={info?.weather?.[0]?.kind} />
      </button>
      <p className="min-w-0 flex-1 truncate whitespace-nowrap text-[14.5px] leading-5 tracking-[-0.012em]" title={`${greeting}, ${user.name}`}>
        <span className="text-p-muted">{greeting}, </span>
        <span className="font-semibold text-p-text">{firstName}</span>
      </p>
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-label={m.panel.menu}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title={user.name}
        className="shrink-0 rounded-[10px] transition hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-p-focus"
      >
        <Avatar name={user.name} url={user.avatarUrl} size={32} square />
      </button>
      <CollapseButton />
      {dayOpen && <DayCard part={part} info={info} onClose={closeDay} />}
      {menuOpen && <UserMenu onClose={() => setMenuOpen(false)} onEmmaDisplay={onEmmaDisplay} />}
    </header>
  );
}
