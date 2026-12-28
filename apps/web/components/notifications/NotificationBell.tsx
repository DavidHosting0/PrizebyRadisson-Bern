'use client';

import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { intlLocale, type NotificationDto, type SupportedLocale } from '@housekeeping/shared';
import { IconBell } from '@/components/icons';
import { DuoBell } from '@/components/nav/duotone-icons';
import { ChatNotificationSetting } from '@/components/notifications/ChatNotificationSetting';
import { useNotifications } from '@/lib/hooks/useNotifications';
import { useListKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { resolveNotificationText } from '@/lib/notification-text';
import { useLocale } from '@/lib/locale-context';

const MENU_WIDTH = 352;
const MENU_MIN_HEIGHT = 160;
const GAP = 4;
const VIEWPORT_PAD = 8;

function formatRelativeTime(
  iso: string,
  t: ReturnType<typeof useTranslations<'notifications'>>,
  locale: SupportedLocale,
): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return t('justNow');
  if (mins < 60) return t('minutesAgo', { count: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t('hoursAgo', { count: hrs });
  return d.toLocaleDateString(intlLocale(locale), { month: 'short', day: 'numeric' });
}

function useNotificationText() {
  const t = useTranslations('notifications');
  return (n: NotificationDto) => resolveNotificationText(n, (key, params) => t(key as 'teamChatMention', params));
}

function useMenuPosition(open: boolean, buttonRef: React.RefObject<HTMLButtonElement | null>) {
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });

  const update = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;

    const rect = btn.getBoundingClientRect();
    const width = Math.min(window.innerWidth - VIEWPORT_PAD * 2, MENU_WIDTH);
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PAD;
    const spaceAbove = rect.top - VIEWPORT_PAD;
    const openUp = spaceBelow < MENU_MIN_HEIGHT && spaceAbove > spaceBelow;

    let left = rect.right - width;
    left = Math.max(VIEWPORT_PAD, Math.min(left, window.innerWidth - width - VIEWPORT_PAD));

    if (openUp) {
      setStyle({
        position: 'fixed',
        left,
        bottom: window.innerHeight - rect.top + GAP,
        width,
        zIndex: 50,
        visibility: 'visible',
      });
    } else {
      setStyle({
        position: 'fixed',
        left,
        top: rect.bottom + GAP,
        width,
        zIndex: 50,
        visibility: 'visible',
      });
    }
  }, [buttonRef]);

  useLayoutEffect(() => {
    if (!open) return;
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, update]);

  return style;
}

export function NotificationBell({ variant = 'default' }: { variant?: 'default' | 'onDark' | 'bar' }) {
  const router = useRouter();
  const t = useTranslations('notifications');
  const { locale } = useLocale();
  const resolveText = useNotificationText();
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuStyle = useMenuPosition(open, buttonRef);

  useEffect(() => {
    if (open) setActiveIndex(0);
  }, [open]);

  useEffect(() => {
    function onDocDown(e: MouseEvent) {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  async function onItemClick(n: NotificationDto) {
    if (!n.readAt) await markRead(n.id);
    setOpen(false);
    if (n.linkPath) router.push(n.linkPath);
  }

  const activate = useCallback(
    (index: number) => {
      const n = notifications[index];
      if (!n) return;
      void (async () => {
        if (!n.readAt) await markRead(n.id);
        setOpen(false);
        if (n.linkPath) router.push(n.linkPath);
      })();
    },
    [notifications, markRead, router],
  );

  // Arrow keys and Enter belong to the setting below the list while it has the focus.
  const [inSetting, setInSetting] = useState(false);
  useListKeyboard({
    open: open && !inSetting,
    itemCount: notifications.length,
    activeIndex,
    setActiveIndex,
    onActivate: activate,
    onEscape: () => {
      setOpen(false);
      buttonRef.current?.focus();
    },
    force: true,
  });

  useEffect(() => {
    if (!open) return;
    itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const menu = open ? (
    <div
      ref={menuRef}
      role="menu"
      aria-label={t('title')}
      style={menuStyle}
      className="overflow-hidden rounded-xl border border-border bg-surface shadow-lift"
    >
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-sm font-semibold text-ink">{t('title')}</span>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="text-xs font-medium text-action hover:underline"
          >
            {t('markAllRead')}
          </button>
        )}
      </div>
      <ul className="max-h-[min(20rem,45dvh)] overflow-y-auto" role="none">
        {notifications.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-ink-muted">{t('empty')}</li>
        ) : (
          notifications.map((n, i) => {
            const { title, body } = resolveText(n);
            return (
              <li key={n.id} role="none">
                <button
                  ref={(el) => {
                    itemRefs.current[i] = el;
                  }}
                  type="button"
                  role="menuitem"
                  onClick={() => void onItemClick(n)}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={clsx(
                    'w-full border-b border-border/60 px-3 py-2.5 text-left transition',
                    i === activeIndex ? 'bg-surface-muted' : 'hover:bg-surface-muted',
                    !n.readAt && 'bg-action-muted/20',
                  )}
                >
                  <p className="text-sm font-medium text-ink">{title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{body}</p>
                  <p className="mt-1 text-[10px] text-ink-muted">{formatRelativeTime(n.createdAt, t, locale)}</p>
                </button>
              </li>
            );
          })
        )}
      </ul>
      <div onFocus={() => setInSetting(true)} onBlur={() => setInSetting(false)}>
        <ChatNotificationSetting />
      </div>
    </div>
  ) : null;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={
          variant === 'bar'
            ? 'fo-tool'
            : clsx(
                'relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors duration-panel',
                variant === 'onDark'
                  ? 'bg-white/5 text-sidebar-muted hover:bg-white/10 hover:text-white'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
              )
        }
        aria-label={`${t('title')}${unreadCount > 0 ? `, ${t('unread', { count: unreadCount })}` : ''}`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {variant === 'bar' ? <DuoBell className="h-5 w-5" /> : <IconBell className="h-[18px] w-[18px]" />}
        {unreadCount > 0 && (
          <span
            className={
              variant === 'bar'
                ? 'fo-count'
                : 'absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-action px-1 text-[10px] font-bold text-white'
            }
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {typeof document !== 'undefined' && menu ? createPortal(menu, document.body) : null}
    </div>
  );
}
