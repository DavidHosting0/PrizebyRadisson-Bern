'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { usePushNotifications } from '@/lib/hooks/usePushNotifications';
import { IconX } from '@/components/nav/duotone-icons';
import { closeHint, isHintClosed } from '@/lib/push-hint';

export function PushPermissionBanner() {
  const t = useTranslations('notifications');
  const tCommon = useTranslations('common');
  const { hint, blockedOn, busy, subscribe } = usePushNotifications();
  const [closed, setClosed] = useState(false);

  // There is no hint before the browser knows the user, so reading its storage here is safe.
  if (!hint || closed || isHintClosed(hint)) return null;

  const message = {
    install: t('pushIosInstallHint'),
    enable: t('pushBannerMessage'),
    blocked: t(
      blockedOn === 'ios' ? 'pushDeniedIosHint' : blockedOn === 'android' ? 'pushDeniedAndroidHint' : 'pushDeniedHint',
    ),
    server: t('pushServerUnavailable'),
  }[hint];

  return (
    <div data-push-hint className="border-b border-sidebar-border/60 bg-[#121a26] px-4 py-2">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-sidebar-muted">{message}</p>
          {hint === 'enable' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void subscribe()}
              className="shrink-0 rounded-lg bg-action px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {t('enableNotifications')}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            closeHint(hint);
            setClosed(true);
          }}
          aria-label={tCommon('close')}
          className="-my-2 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm text-sidebar-muted hover:text-white"
        >
          <IconX className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
