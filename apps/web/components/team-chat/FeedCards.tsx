'use client';

import { useEffect, useMemo, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { DamageDescription, type DescribedDamage } from '@/components/DamageDescription';
import { Avatar } from '@/components/ui/Avatar';
import { userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { useDamageTypeLabel } from '@/lib/damageReportTypes';
import { useLocale } from '@/lib/locale-context';
import { setOpenStrip, useOpenStrip } from '@/lib/open-strip';
import { requestNote, useRequestTypeLabel, type ServiceRequestRow } from '@/lib/service-requests';
import { CaretRight, DuoCheck, DuoService, DuoWrench, IconMinus } from '@/components/nav/duotone-icons';

/* Service requests and damage reports shown inside the team chat feed. */

export type FeedUser = {
  id?: string;
  name: string;
  titlePrefix?: string | null;
  chatTitlePrefix?: string | null;
  avatarUrl?: string | null;
};

export type ReqRow = ServiceRequestRow & { createdBy?: FeedUser | null };

export type DmgRow = DescribedDamage & {
  id: string;
  reportedAt: string;
  status: string;
  damageType: string;
  photoUrl: string | null;
  room: { roomNumber: string };
  reportedBy: FeedUser;
};

export const DAMAGE_STATUSES = ['REPORTED', 'ACKNOWLEDGED', 'RESOLVED'] as const;
export type DamageStatus = (typeof DAMAGE_STATUSES)[number];

export function isRequestOpen(r: ReqRow): boolean {
  return r.status === 'CREATED' || r.status === 'OPEN' || r.status === 'CLAIMED' || r.status === 'IN_PROGRESS';
}

export function isDamageOpen(d: DmgRow): boolean {
  return d.status === 'REPORTED' || d.status === 'ACKNOWLEDGED';
}

type ChatT = ReturnType<typeof useTranslations<'chat'>>;
type Tone = 'amber' | 'blue' | 'green' | 'red' | 'grey';

const DAMAGE_TONE: Record<DamageStatus, Tone> = {
  REPORTED: 'amber',
  ACKNOWLEDGED: 'blue',
  RESOLVED: 'green',
};

function damageTone(status: string): Tone {
  return DAMAGE_TONE[status as DamageStatus] ?? 'grey';
}

export function damageStatusLabel(status: string, t: ChatT): string {
  if (status === 'REPORTED') return t('damageStatus.reportedOption');
  if (status === 'ACKNOWLEDGED') return t('damageStatus.acknowledgedOption');
  if (status === 'RESOLVED') return t('damageStatus.resolvedOption');
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function requestTone(status: string): Tone {
  if (status === 'OPEN' || status === 'CREATED') return 'amber';
  if (status === 'CLAIMED' || status === 'IN_PROGRESS') return 'blue';
  if (status === 'RESOLVED') return 'green';
  return 'grey';
}

export function requestStatusLabel(status: string, t: ChatT): string {
  if (status === 'OPEN' || status === 'CREATED') return t('requestStatus.openShort');
  if (status === 'CLAIMED') return t('requestStatus.claimed');
  if (status === 'IN_PROGRESS') return t('requestStatus.inProgressShort');
  if (status === 'RESOLVED') return t('requestStatus.done');
  if (status === 'CANCELLED') return t('requestStatus.cancelled');
  return status.replace(/_/g, ' ');
}

/** "Übernommen von …" line, only while someone has the request. */
function requestClaimLine(r: ReqRow, t: ChatT): string | null {
  if (!r.claimedBy) return null;
  const who = { prefix: userTitlePrefixLabel(r.claimedBy.titlePrefix), name: r.claimedBy.name };
  if (r.status === 'CLAIMED') return t('requestStatus.claimedBy', who);
  if (r.status === 'IN_PROGRESS') return t('requestStatus.inProgressBy', who);
  return null;
}

export function Pill({ tone, tablet, children }: { tone: Tone; tablet?: boolean; children: ReactNode }) {
  return (
    <span
      className={clsx(
        'ch-pill', `is-${tone}`,
      )}
    >
      {children}
    </span>
  );
}

/** Left indent that lines bubbles up under the name, next to the avatar. */
export function feedIndent(tablet?: boolean) {
  return tablet ? 'ml-12' : 'ml-[42px]';
}

/** Name · department (· time), first line inside someone else's bubble or card; the avatar stands beside it. */
export function ChatAuthorLine({
  name,
  titlePrefix,
  avatarUrl,
  time,
  tablet,
}: {
  name: string;
  titlePrefix?: string | null;
  avatarUrl?: string | null;
  /** Cards show the time here, messages at their lower end. */
  time?: string;
  tablet?: boolean;
}) {
  const dept = userTitlePrefixLabel(titlePrefix);
  return (
    <div className="ch-author">
      <Avatar name={name} url={avatarUrl} size={tablet ? 36 : 32} className="ch-avatar" />
      <span className="ch-name">{name}</span>
      {dept && <span className="ch-role">{dept}</span>}
      {time && <span className="ch-time">{time}</span>}
    </div>
  );
}

function CollapseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="ch-fold"
    >
      <CaretRight className="fo-caret" />
    </button>
  );
}

export function DamageFeedCard({
  dmg,
  tablet,
  canUpdate,
  pending,
  flash,
  onStatus,
  onOpenPhoto,
  onCollapse,
  author,
}: {
  /** Who reported it and when, first row of the card. */
  author?: ReactNode;
  dmg: DmgRow;
  tablet?: boolean;
  canUpdate: boolean;
  pending: boolean;
  flash?: boolean;
  onStatus: (status: DamageStatus) => void;
  onOpenPhoto: (url: string, from: HTMLElement) => void;
  /** Set when a finished report was opened from its one-line form. */
  onCollapse?: () => void;
}) {
  const t = useTranslations('chat');
  const damageLabel = useDamageTypeLabel();
  const step = DAMAGE_STATUSES.indexOf(dmg.status as DamageStatus);
  return (
    <div
      className={clsx(
        'ch-card is-damage',
        flash && 'ring-2 ring-action/70',
      )}
    >
      <div className="ch-card-body">
        {author}
        <div className="ch-report">
          <div className="min-w-0 flex-1">
            <div className="ch-card-head">
              <span className="ch-tile"><DuoWrench className="fo-icon" /></span>
              <span className="ch-card-name">
                <span className="ch-title">{t('room', { roomNumber: dmg.room.roomNumber })} · {damageLabel(dmg.damageType)}</span>
                <span className="ch-sub">{t('damageReport')}</span>
              </span>
              {onCollapse && <CollapseButton onClick={onCollapse} label={t('toggleDetails')} />}
            </div>
            <DamageDescription dmg={dmg} max={220} className="ch-text" footClassName="ch-translated" />
          </div>
          {dmg.photoUrl && (
            <button type="button" data-photo className="ch-thumb" onClick={(e) => onOpenPhoto(dmg.photoUrl!, e.currentTarget)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={dmg.photoUrl} alt={t('photoAlt')} loading="lazy" decoding="async" />
            </button>
          )}
        </div>
        <div className="ch-progress">
          <div role="radiogroup" aria-label={t('damageReport')} className={clsx('ch-steps', `is-${damageTone(dmg.status)}`)}>
            {DAMAGE_STATUSES.map((s, i) => {
              const active = dmg.status === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={!canUpdate || pending || active}
                  onClick={() => onStatus(s)}
                  className={clsx(i <= step && 'is-reached')}
                >
                  {damageStatusLabel(s, t)}
                </button>
              );
            })}
          </div>
          {canUpdate && step < 2 && (
            <button type="button" className="ch-next" disabled={pending} onClick={() => onStatus(DAMAGE_STATUSES[step + 1])}>
              {step === 0 ? t('acknowledge') : t('markDone')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function RequestFeedCard({
  req,
  tablet,
  flash,
  actions,
  onCollapse,
  author,
}: {
  /** Who asked for it and when, first row of the card. */
  author?: ReactNode;
  req: ReqRow;
  tablet?: boolean;
  flash?: boolean;
  /** Claim / done buttons for housekeeping. */
  actions?: ReactNode;
  onCollapse?: () => void;
}) {
  const t = useTranslations('chat');
  const { locale } = useLocale();
  const typeLabel = useRequestTypeLabel();
  const claimLine = requestClaimLine(req, t);
  const note = requestNote(req, locale);
  return (
    <div
      className={clsx(
        'ch-card ch-card-body',
        flash && 'ring-2 ring-action/70',
      )}
    >
      {author}
      <div className="ch-card-head">
        <span className="ch-tile"><DuoService className="fo-icon" /></span>
        <span className="ch-card-info">
          <span className="ch-card-name">
            <span className="ch-title">{t('room', { roomNumber: req.room.roomNumber })} · {typeLabel(req.type)}</span>
            <span className="ch-sub">{claimLine ?? t('serviceRequest')}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {req.priority === 'URGENT' && isRequestOpen(req) && (
              <Pill tone="red" tablet={tablet}>
                {t('urgent')}
              </Pill>
            )}
            <Pill tone={requestTone(req.status)} tablet={tablet}>
              {requestStatusLabel(req.status, t)}
            </Pill>
          </span>
        </span>
        {onCollapse && <CollapseButton onClick={onCollapse} label={t('toggleDetails')} />}
      </div>
      {note && <p className="ch-text ch-note" title={req.description ?? undefined}>{note}</p>}
      {actions && <div className="ch-actions">{actions}</div>}
    </div>
  );
}

/** A finished request or damage report, shrunk to one line. Click to open it again. */
export function FeedSlimLine({
  label,
  status,
  done,
  tablet,
  flash,
  onClick,
}: {
  label: string;
  status: string;
  /** true = finished (green), false = cancelled (grey). */
  done: boolean;
  tablet?: boolean;
  flash?: boolean;
  onClick: () => void;
}) {
  const t = useTranslations('chat');
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={false}
      title={t('toggleDetails')}
      className={clsx(
        'ch-slim',
        flash && 'ring-2 ring-action/70',
      )}
    >
      <span className={clsx('ch-tile', done && 'is-done')}><DuoCheck className="h-[17px] w-[17px]" /></span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Pill tone={done ? 'green' : 'grey'} tablet={tablet}>{status}</Pill>
    </button>
  );
}

type OpenEntry =
  | { key: string; at: string; kind: 'req'; req: ReqRow }
  | { key: string; at: string; kind: 'dmg'; dmg: DmgRow };

export function useOpenSummary(requests: number, damages: number): string {
  const t = useTranslations('chat');
  return [
    requests > 0 ? t('openStripRequests', { count: requests }) : null,
    damages > 0 ? t('openStripDamages', { count: damages }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * "3 offene Anfragen · 1 Schaden" above the chat; opens a short list that jumps to each card.
 * Can be made small (OpenItemsButton), but not closed while something is open.
 */
export function OpenItemsStrip({
  requests,
  damages,
  tablet,
  onJump,
}: {
  requests: ReqRow[];
  damages: DmgRow[];
  tablet?: boolean;
  onJump: (feedKey: string) => void;
}) {
  const t = useTranslations('chat');
  const damageLabel = useDamageTypeLabel();
  const { locale } = useLocale();
  const typeLabel = useRequestTypeLabel();
  const { small, open } = useOpenStrip();
  const summary = useOpenSummary(requests.length, damages.length);
  useEffect(() => () => setOpenStrip({ open: false }), []);

  const entries = useMemo<OpenEntry[]>(
    () =>
      [
        ...requests.map((req) => ({ key: `r-${req.id}`, at: req.createdAt, kind: 'req' as const, req })),
        ...damages.map((dmg) => ({ key: `d-${dmg.id}`, at: dmg.reportedAt, kind: 'dmg' as const, dmg })),
      ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [requests, damages],
  );

  if (entries.length === 0 || (small && !open)) return null;

  return (
    // Same horizontal padding + max width as the message list, so the strip lines up with the avatars.
    <div
      className={clsx(
        'ch-strip-wrap shrink-0',
        tablet ? 'px-5 sm:px-8' : 'px-[14px] sm:px-5',
      )}
    >
      <div className={clsx('ch-strip mx-auto w-full', tablet ? 'max-w-4xl' : 'max-w-3xl')}>
        <div className="ch-strip-head">
          <button
            type="button"
            onClick={() => setOpenStrip({ open: !open, small: false })}
            aria-expanded={open}
            className="ch-strip-row"
          >
            <span className="ch-tile is-open"><DuoService className="fo-icon" /></span>
            <span className="ch-strip-sum">{summary}</span>
            <span className="ch-strip-more">{open ? t('openStripHide') : t('openStripShow')}<CaretRight className="fo-caret" /></span>
          </button>
          <button
            type="button"
            onClick={() => setOpenStrip({ open: false, small: true })}
            className="ch-strip-min"
            title={t('openStripMinimize')}
            aria-label={t('openStripMinimize')}
          >
            <IconMinus />
          </button>
        </div>
      {open && (
        <ul className="ch-strip-list max-h-[40vh] overflow-y-auto overscroll-contain">
          {entries.map((e) => (
            <li key={e.key}>
              <button
                type="button"
                onClick={() => {
                  setOpenStrip({ open: false });
                  onJump(e.key);
                }}
                className="ch-strip-item"
              >
                <span className={clsx('ch-tile', e.kind === 'dmg' && 'is-damage')}>
                  {e.kind === 'req' ? <DuoService className="fo-icon" /> : <DuoWrench className="fo-icon" />}
                </span>
                <span className="min-w-0 flex-1">
                  <b>
                    {e.kind === 'req'
                      ? `${t('room', { roomNumber: e.req.room.roomNumber })} · ${typeLabel(e.req.type)}`
                      : `${t('room', { roomNumber: e.dmg.room.roomNumber })} · ${damageLabel(e.dmg.damageType)}`}
                  </b>
                  <small>{e.kind === 'req' ? requestNote(e.req, locale) || t('serviceRequest') : t('damageReport')}</small>
                </span>
                {e.kind === 'req' ? (
                  <Pill tone={e.req.priority === 'URGENT' ? 'red' : requestTone(e.req.status)} tablet={tablet}>
                    {e.req.priority === 'URGENT' ? t('urgent') : requestStatusLabel(e.req.status, t)}
                  </Pill>
                ) : (
                  <Pill tone={damageTone(e.dmg.status)} tablet={tablet}>
                    {damageStatusLabel(e.dmg.status, t)}
                  </Pill>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}
