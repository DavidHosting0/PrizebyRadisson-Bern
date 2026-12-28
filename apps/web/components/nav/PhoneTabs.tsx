'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ComponentType, type CSSProperties, type PointerEvent, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { Count, type NavBadge } from '@/components/nav/CategorySidebar';
import { buzz } from '@/components/team-chat/useMessageTouch';
import { chatSearch, showChatSide, useChatView } from '@/lib/chat-view';
import { useDirectChatBadge } from '@/lib/hooks/useDirectChatBadge';
import { isChatPath } from '@/lib/notification-page';

export type PhoneTab = { href: string; label: string; icon: ComponentType<{ className?: string }>; badge?: NavBadge | null };

/** Bar at the bottom of the phone views with the most used pages. Styles in phone-shell.css. */
export function PhoneTabs({ tabs, activeHref }: { tabs: PhoneTab[]; activeHref: string | null }) {
  const t = useTranslations('nav.phone');
  return (
    <nav className="fo-tabs" aria-label={t('main')} data-mobile-bottom-nav>
      {tabs.map((tab) => {
        const { href, label, icon: Icon, badge } = tab;
        if (isChatPath(href)) return <ChatTab key={href} tab={tab} active={href === activeHref} />;
        return (
          <Link key={href} href={href} aria-current={href === activeHref ? 'page' : undefined}>
            <i>
              <Icon className="h-[22px] w-[22px]" />
              {badge && badge.tone !== 'info' && <Count badge={badge} />}
            </i>
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

const HOLD_MS = 420;
/** The sign follows the finger this far, and this much of it changes the side. */
const PULL_MAX_PX = 22;
const PULL_DONE_PX = 26;

/** The chat: a tap opens it, holding or swiping the sign changes between team and private. */
function ChatTab({ tab: { href, label, icon: Icon }, active }: { tab: PhoneTab; active: boolean }) {
  const t = useTranslations('directChat');
  const router = useRouter();
  const { side } = useChatView();
  const badge = useDirectChatBadge();
  const [pull, setPull] = useState(0);
  const from = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The finger has already changed the side, so lifting it is no tap. */
  const done = useRef(false);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    from.current = null;
    setPull(0);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const change = () => {
    stop();
    done.current = true;
    buzz();
    if (active) showChatSide(side === 'team' ? 'private' : 'team');
    else router.push(href + chatSearch('private'));
  };

  const onPointerDown = (e: PointerEvent) => {
    done.current = false;
    if (e.button !== 0) return;
    from.current = { x: e.clientX, y: e.clientY };
    timer.current = setTimeout(change, HOLD_MS);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!from.current) return;
    const dx = e.clientX - from.current.x;
    const dy = e.clientY - from.current.y;
    if (Math.hypot(dx, dy) < 8) return;
    if (timer.current) clearTimeout(timer.current);
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 14) stop();
    else if (Math.abs(dx) >= PULL_DONE_PX) change();
    else setPull(Math.max(-PULL_MAX_PX, Math.min(PULL_MAX_PX, dx)));
  };

  return (
    <Link
      href={href}
      className={clsx('is-chat', pull !== 0 && 'is-pulled')}
      style={{ '--pull': `${pull}px` } as CSSProperties}
      aria-current={active ? 'page' : undefined}
      title={t('switchHint')}
      draggable={false}
      onPointerDown={(e) => {
        // The finger may leave the sign while it swipes.
        e.currentTarget.setPointerCapture(e.pointerId);
        onPointerDown(e);
      }}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // A tap on the open chat stays on its side.
        if (done.current || active) e.preventDefault();
        done.current = false;
      }}
    >
      <i>
        <Icon className="h-[22px] w-[22px]" />
        <em className="fo-sides" data-side={active ? side : undefined} />
        {badge && <Count badge={badge} />}
      </i>
      <span>{label}</span>
    </Link>
  );
}
