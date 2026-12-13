'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useChatAnnouncements, type ChatAnnouncement } from '@/lib/team-chat-announcements';
import { AnnouncementDialog } from './AnnouncementDialog';
import {
  ANNOUNCEMENT_RED,
  ANNOUNCEMENT_RED_BORDER,
  IconMegaphone,
  useRemainingLabel,
} from './AnnouncementParts';

const MAX_BARS = 3;

/** Red bars with the titles of active announcements, at the top of the chat. */
export function AnnouncementBanner({ tablet = false }: { tablet?: boolean }) {
  const { user } = useAuth();
  const { active } = useChatAnnouncements(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = active.find((a) => a.id === openId) ?? null;

  if (!active.length) return null;

  return (
    <>
      <div className="shrink-0">
        {active.slice(0, MAX_BARS).map((a) => (
          <AnnouncementBar key={a.id} announcement={a} tablet={tablet} onOpen={() => setOpenId(a.id)} />
        ))}
      </div>
      {open && (
        <AnnouncementDialog
          announcement={open}
          mode="view"
          isAdmin={user?.role === 'ADMIN'}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function AnnouncementBar({
  announcement,
  tablet,
  onOpen,
}: {
  announcement: ChatAnnouncement;
  tablet: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations('chat.announcement');
  const remaining = useRemainingLabel(announcement.expiresAt);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={clsx(
        'block w-full border-b text-left text-white transition-colors hover:bg-[#8A2533]',
        ANNOUNCEMENT_RED,
        ANNOUNCEMENT_RED_BORDER,
        tablet ? 'px-5 sm:px-8' : 'px-3 sm:px-5',
      )}
    >
      {/* Same width as the message list, so the bar lines up with the avatars. */}
      <span
        className={clsx(
          'mx-auto flex w-full items-center gap-2',
          tablet ? 'max-w-4xl py-3 text-base' : 'max-w-3xl py-2 text-[13px]',
        )}
      >
        <IconMegaphone size={tablet ? 20 : 17} className="shrink-0 text-[#FECDD3]" />
        <span className="min-w-0 flex-1 truncate font-semibold">{announcement.title}</span>
        {announcement.poll && (
          <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-[#FFE4E6]">
            {t('pollBadge')}
          </span>
        )}
        <span className="hidden shrink-0 text-[12px] text-[#FECDD3] min-[400px]:inline">{remaining}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0 text-[#FECDD3]" aria-hidden>
          <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </button>
  );
}
