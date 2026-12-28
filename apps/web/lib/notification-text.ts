import type { NotificationDto } from '@housekeeping/shared';

/** Texts are keys below `notifications`, or full ones with a dot such as `requestTypes.towels`. */
type NotifyT = {
  (key: string, params?: Record<string, string>): string;
  has: (key: string) => boolean;
};

type Params = Record<string, string>;

type NotificationMeta = {
  messageKey?: string;
  messageParams?: Params;
  bodyKey?: string;
  bodyParams?: Params;
  mentionedNameList?: string[];
};

function formatNameList(t: NotifyT, names: string[]): string {
  const cleaned = names.map((n) => n.trim()).filter(Boolean);
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0]!;
  const and = t('listAnd');
  if (cleaned.length === 2) return `${cleaned[0]} ${and} ${cleaned[1]}`;
  return `${cleaned.slice(0, -1).join(', ')} ${and} ${cleaned[cleaned.length - 1]}`;
}

/** Names of types in the language of the page instead of the one the notification was saved in. */
function localParams(t: NotifyT, params: Params = {}): Params {
  const out = { ...params };
  if (out.damageTypeKey) out.damageType = t(`damage.${out.damageTypeKey}`);
  if (out.typeKey) out.typeLabel = t(`requestTypes.${out.typeKey}`);
  return out;
}

/** Title and text in the language of the page, or as they were saved. */
export function resolveNotificationText(n: NotificationDto, t: NotifyT): {
  title: string;
  body: string;
} {
  const meta = (n.metadata as NotificationMeta | null) ?? {};
  const { messageKey, bodyKey } = meta;
  // Saved by another version of the app: the saved text is complete, the key means nothing here.
  if (!messageKey || !t.has(messageKey) || (bodyKey && !t.has(bodyKey))) {
    return { title: n.title, body: n.body };
  }

  const messageParams = localParams(t, meta.messageParams);
  if (messageKey === 'teamChatMentionOther' && Array.isArray(meta.mentionedNameList)) {
    messageParams.mentionedNames = formatNameList(t, meta.mentionedNameList);
  }
  return {
    title: t(messageKey, messageParams),
    body: bodyKey ? t(bodyKey, localParams(t, meta.bodyParams)) : n.body,
  };
}
