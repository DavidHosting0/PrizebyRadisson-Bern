'use client';

import clsx from 'clsx';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { DuoTranslate } from '@/components/nav/duotone-icons';
import {
  useChatAnnouncementActions,
  type ChatAnnouncement,
} from '@/lib/team-chat-announcements';

/** Red tones of the announcement bar and popup header. */
export const ANNOUNCEMENT_RED = 'bg-[#7A1F2B]';
export const ANNOUNCEMENT_RED_BORDER = 'border-[#8A2A36]';

export function IconMegaphone({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M3.5 10.5v3a1 1 0 001 1h2.2L14 18.5v-13L6.7 9.5H4.5a1 1 0 00-1 1z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M7 14.5l1.4 4.5h2.3l-1-3.6" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M17.5 9.2a3.5 3.5 0 010 5.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** "noch 3 Tage" / "noch 5 Stunden" / "noch 20 Minuten", refreshed every 30 s. */
export function useRemainingLabel(expiresAt: string) {
  const t = useTranslations('chat.announcement');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const ms = Math.max(0, new Date(expiresAt).getTime() - now);
  const hour = 60 * 60 * 1000;
  if (ms >= 48 * hour) return t('remainingDays', { count: Math.round(ms / (24 * hour)) });
  if (ms >= hour) return t('remainingHours', { count: Math.ceil(ms / hour) });
  return t('remainingMinutes', { count: Math.max(1, Math.ceil(ms / 60_000)) });
}

export function AnnouncementMeta({ announcement }: { announcement: ChatAnnouncement }) {
  const t = useTranslations('chat.announcement');
  const locale = useLocale();
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(announcement.createdAt),
  );
  return (
    <p className="text-[12px] text-sidebar-muted">
      {t('byAuthor', { name: announcement.author.name })} · {when}
    </p>
  );
}

/** Says that the announcement is translated; the words of the author are one tap away. */
export function AnnouncementTranslated({ showOriginal, onToggle }: { showOriginal: boolean; onToggle: () => void }) {
  const t = useTranslations('chat');
  return (
    <div className="mt-1 flex items-center gap-1.5 text-[12px] text-sidebar-muted">
      <DuoTranslate className="h-4 w-4 shrink-0" />
      <span className="min-w-0 truncate">{showOriginal ? t('originalText') : t('aiTranslated')}</span>
      <button type="button" className="-my-2 shrink-0 py-2 pl-2 font-semibold text-white hover:underline" onClick={onToggle}>
        {showOriginal ? t('showTranslation') : t('showOriginal')}
      </button>
    </div>
  );
}

/** Answer options; results show after voting (admins always see them, with names). */
export function AnnouncementPoll({
  announcement,
  isAdmin,
}: {
  announcement: ChatAnnouncement;
  isAdmin: boolean;
}) {
  const t = useTranslations('chat.announcement');
  const { vote } = useChatAnnouncementActions();
  const poll = announcement.poll;
  if (!poll) return null;

  const mine = new Set(poll.myOptionIds);
  const showResults = mine.size > 0 || isAdmin;
  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);

  const pick = (optionId: string) => {
    let next: string[];
    if (poll.multiple) {
      next = mine.has(optionId)
        ? poll.myOptionIds.filter((id) => id !== optionId)
        : [...poll.myOptionIds, optionId];
    } else {
      // Tapping your own answer again takes the vote back.
      next = mine.has(optionId) ? [] : [optionId];
    }
    vote.mutate({ id: announcement.id, optionIds: next });
  };

  return (
    <div className="mt-4">
      <p className="mb-2 text-[12px] font-medium text-sidebar-muted">
        {t('pollLabel')}
        {poll.multiple ? ` · ${t('pollMultipleHint')}` : ''}
      </p>
      <ul className="space-y-2">
        {poll.options.map((o) => {
          const selected = mine.has(o.id);
          const pct = totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0;
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={vote.isPending}
                onClick={() => pick(o.id)}
                aria-pressed={selected}
                className={clsx(
                  'relative flex min-h-[44px] w-full items-center gap-3 overflow-hidden rounded-[10px] border px-3 py-2 text-left text-[15px] text-white transition-colors disabled:cursor-wait',
                  selected
                    ? 'border-action/70 bg-action/10'
                    : 'border-sidebar-border bg-white/[0.03] hover:border-action/40',
                )}
              >
                {showResults && (
                  <span
                    aria-hidden
                    className={clsx(
                      'absolute inset-y-0 left-0 transition-[width] duration-300',
                      selected ? 'bg-action/25' : 'bg-white/[0.07]',
                    )}
                    style={{ width: `${pct}%` }}
                  />
                )}
                <span
                  aria-hidden
                  className={clsx(
                    'relative flex h-[18px] w-[18px] shrink-0 items-center justify-center border-[1.5px]',
                    poll.multiple ? 'rounded-[5px]' : 'rounded-full',
                    selected ? 'border-action bg-action' : 'border-sidebar-muted/70',
                  )}
                >
                  {selected && (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path d="M5 12.5l4.5 4.5L19 7.5" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className="relative min-w-0 flex-1 break-words">{o.label}</span>
                {showResults && (
                  <span className="relative shrink-0 text-[13px] tabular-nums text-sidebar-muted">
                    {pct}%
                  </span>
                )}
              </button>
              {isAdmin && o.voters && o.voters.length > 0 && (
                <p className="mt-1 px-1 text-[12px] leading-snug text-sidebar-muted">{o.voters.join(', ')}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[12px] text-sidebar-muted">
        {t('voters', { count: poll.totalVoters })}
        {vote.isError ? ` · ${t('voteFailed')}` : ''}
      </p>
    </div>
  );
}
