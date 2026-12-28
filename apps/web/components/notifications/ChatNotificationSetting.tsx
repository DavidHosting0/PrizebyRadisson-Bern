'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  CHAT_NOTIFICATION_MODES,
  type ChatNotificationMode,
  type NotificationSettingsDto,
} from '@housekeeping/shared';
import { useToast } from '@/components/toast/ToastProvider';
import { api } from '@/lib/api';

const SETTINGS_KEY = ['notification-settings'] as const;

const LABELS = {
  ALL: 'chatSettingAll',
  MENTIONS: 'chatSettingMentions',
  OFF: 'chatSettingOff',
} as const satisfies Record<ChatNotificationMode, string>;

/** What this person hears from the team chat: all messages, only mentions, or nothing. */
export function ChatNotificationSetting() {
  const t = useTranslations('notifications');
  const toast = useToast();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => api<NotificationSettingsDto>('/notifications/settings'),
  });
  const save = useMutation({
    mutationFn: (chat: ChatNotificationMode) =>
      api<NotificationSettingsDto>('/notifications/settings', { method: 'PATCH', body: JSON.stringify({ chat }) }),
    onSuccess: (saved) => qc.setQueryData(SETTINGS_KEY, saved),
    onError: () => toast.push(t('chatSettingFailed'), 'warning'),
  });
  const current = save.isPending ? save.variables : data?.chat;

  return (
    <div className="nt-foot">
      <p id="chat-notifications">{t('chatSetting')}</p>
      <div role="group" aria-labelledby="chat-notifications" className="nt-seg">
        {CHAT_NOTIFICATION_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={mode === current}
            disabled={!data || save.isPending}
            onClick={() => mode !== current && save.mutate(mode)}
          >
            {t(LABELS[mode])}
          </button>
        ))}
      </div>
      <p>{t('chatSettingHint')}</p>
    </div>
  );
}
