'use client';

import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import { setOpenStrip, useOpenStrip } from '@/lib/open-strip';
import { DuoService } from '@/components/nav/duotone-icons';
import { isDamageOpen, isRequestOpen, useOpenSummary, type DmgRow, type ReqRow } from './FeedCards';

/** The bar with the open requests in its small size: their number next to the switch or in the head of the chat. */
export function OpenItemsButton({ withWord, onOpen }: { withWord?: boolean; onOpen?: () => void }) {
  const t = useTranslations('chat');
  const { small, open } = useOpenStrip();
  const canReadDamage = usePermission('DAMAGE_REPORT_READ');
  // The same lists as in the chat, so nothing is loaded twice.
  const { data: requests = [] } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ReqRow[]>('/service-requests'),
    enabled: small,
  });
  const { data: damages = [] } = useQuery({
    queryKey: ['damage-reports'],
    queryFn: () => api<DmgRow[]>('/damage-reports'),
    enabled: small && canReadDamage,
  });
  const openRequests = requests.filter(isRequestOpen);
  const openDamages = damages.filter(isDamageOpen);
  const summary = useOpenSummary(openRequests.length, openDamages.length);
  const count = openRequests.length + openDamages.length;
  if (!small || open || count === 0) return null;

  const urgent = openRequests.some((r) => r.priority === 'URGENT');
  return (
    <button
      type="button"
      className="ch-mini"
      title={summary}
      aria-label={summary}
      aria-expanded={false}
      onClick={() => {
        setOpenStrip({ open: true });
        onOpen?.();
      }}
    >
      <span className={clsx('ch-tile is-open', urgent && 'is-urgent')}><DuoService className="fo-icon" /></span>
      <span key={count} className="ch-mini-count">
        {withWord ? t('openStripSmall', { count }) : count}
      </span>
    </button>
  );
}
