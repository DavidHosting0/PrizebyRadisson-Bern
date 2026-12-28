'use client';

import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import {
  intlLocale,
  type NotificationDto,
  type NotificationGroup,
  type SupportedLocale,
} from '@housekeeping/shared';
import { IconBell } from '@/components/icons';
import { DuoBell } from '@/components/nav/duotone-icons';
import { ChatNotificationSetting } from '@/components/notifications/ChatNotificationSetting';
import { useNotifications } from '@/lib/hooks/useNotifications';
import { useNotificationText } from '@/lib/hooks/useNotificationText';
import { useListKeyboard } from '@/lib/hooks/useOverlayKeyboard';
import { useLocale } from '@/lib/locale-context';

const MENU_WIDTH = 352;
const MENU_MIN_HEIGHT = 160;
const GAP = 4;
const VIEWPORT_PAD = 8;

const TABS = [
  { group: 'tasks', label: 'tabTasks' },
  { group: 'chat', label: 'tabChat' },
] as const satisfies { group: NotificationGroup; label: string }[];

const upTo99 = (count: number) => (count > 99 ? '99+' : count);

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
  const [tab, setTab] = useState<NotificationGroup>('tasks');
  const { notifications, isLoading, unread, markRead, markAllRead } = useNotifications(tab);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  // Arrow keys and Enter belong to the buttons above and below the list while one has the focus.
  const [onButton, setOnButton] = useState(false);
  const buttons = { onFocus: () => setOnButton(true), onBlur: () => setOnButton(false) };
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuStyle = useMenuPosition(open, buttonRef);

  useEffect(() => {
    if (open) setActiveIndex(0);
  }, [open, tab]);

  useEffect(() => {
    if (!open) return;
    function onEscape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener('keydown', onEscape, true);
    return () => document.removeEventListener('keydown', onEscape, true);
  }, [open]);

  function toggle() {
    // Tasks first, unless only the chat has something new.
    if (!open) setTab(unread.tasks === 0 && unread.chat > 0 ? 'chat' : 'tasks');
    setOnButton(false);
    setOpen(!open);
  }

  useEffect(() => {
    function onDocDown(e: MouseEvent) {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const activate = useCallback(
    (n: NotificationDto | undefined) => {
      if (!n) return;
      setOpen(false);
      if (n.linkPath) router.push(n.linkPath);
      if (!n.readAt) void markRead(n.id).catch(() => undefined);
    },
    [markRead, router],
  );

  useListKeyboard({
    open: open && !onButton,
    itemCount: notifications.length,
    activeIndex,
    setActiveIndex,
    onActivate: (index) => activate(notifications[index]),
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
      <div className="border-b border-border px-3 pt-2" {...buttons}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-ink">{t('title')}</span>
          {unread.count > 0 && (
            <button
              type="button"
              onClick={() => {
                // The button goes away, without telling that it lost the focus.
                setOnButton(false);
                void markAllRead();
              }}
              className="text-xs font-medium text-action hover:underline"
            >
              {t('markAllRead')}
            </button>
          )}
        </div>
        <div className="mt-1 flex gap-5">
          {TABS.map(({ group, label }) => (
            <button
              key={group}
              type="button"
              aria-pressed={group === tab}
              onClick={() => setTab(group)}
              className={clsx(
                '-mb-px flex min-h-[40px] items-center gap-1.5 border-b-2 text-sm font-medium transition',
                group === tab ? 'border-action text-ink' : 'border-transparent text-ink-muted hover:text-ink',
              )}
            >
              {t(label)}
              {unread[group] > 0 && (
                <span
                  className={clsx(
                    'flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold',
                    group === tab ? 'bg-action text-white' : 'bg-surface-muted text-ink-muted',
                  )}
                >
                  {upTo99(unread[group])}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <ul className="max-h-[min(20rem,45dvh)] overflow-y-auto" role="none">
        {notifications.length === 0 ? (
          <li className="px-3 py-6 text-center text-sm text-ink-muted">{isLoading ? '…' : t('empty')}</li>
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
                  onClick={() => activate(n)}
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
      <div {...buttons}>
        <ChatNotificationSetting />
      </div>
    </div>
  ) : null;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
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
        aria-label={`${t('title')}${unread.count > 0 ? `, ${t('unread', { count: unread.count })}` : ''}`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {variant === 'bar' ? <DuoBell className="h-5 w-5" /> : <IconBell className="h-[18px] w-[18px]" />}
        {unread.count > 0 && (
          <span
            className={
              variant === 'bar'
                ? 'fo-count'
                : 'absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-action px-1 text-[10px] font-bold text-white'
            }
          >
            {upTo99(unread.count)}
          </span>
        )}
      </button>

      {typeof document !== 'undefined' && menu ? createPortal(menu, document.body) : null}
    </div>
  );
}
