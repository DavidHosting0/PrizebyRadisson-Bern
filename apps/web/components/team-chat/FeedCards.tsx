'use client';

import { useMemo, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { Avatar, nameColorFor } from '@/components/ui/Avatar';
import { userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { useDamageTypeLabel } from '@/lib/damageReportTypes';

/* Service requests and damage reports shown inside the team chat feed. */

export type FeedUser = {
  id?: string;
  name: string;
  titlePrefix?: string | null;
  chatTitlePrefix?: string | null;
  avatarUrl?: string | null;
};

export type ReqRow = {
  id: string;
  createdAt: string;
  status: string;
  priority: string;
  room: { roomNumber: string };
  type: { label: string };
  createdBy?: FeedUser | null;
  claimedBy: { id: string; name: string; titlePrefix: string } | null;
};

export type DmgRow = {
  id: string;
  reportedAt: string;
  status: string;
  damageType: string;
  description: string;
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

const PILL_TONE: Record<Tone, string> = {
  amber: 'bg-[rgba(224,160,74,0.18)] text-[#F5C27A]',
  blue: 'bg-action/25 text-[#8DB4DA]',
  green: 'bg-[rgba(61,154,106,0.2)] text-[#7FC79E]',
  red: 'bg-[rgba(194,65,58,0.22)] text-[#F09595]',
  grey: 'bg-white/10 text-sidebar-muted',
};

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

function truncate(s: string, max: number) {
  const v = s.trim();
  return v.length <= max ? v : `${v.slice(0, max)}…`;
}

export function Pill({ tone, tablet, children }: { tone: Tone; tablet?: boolean; children: ReactNode }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-medium',
        tablet ? 'px-2.5 py-0.5 text-sm' : 'px-2 py-px text-[11px]',
        PILL_TONE[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Left indent that lines bubbles up under the name, next to the avatar. */
export function feedIndent(tablet?: boolean) {
  return tablet ? 'ml-10' : 'ml-7';
}

/** Avatar · name · department … time — shown above someone else's messages. */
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
  time: string;
  tablet?: boolean;
}) {
  const dept = userTitlePrefixLabel(titlePrefix);
  return (
    <div className={clsx('mb-1 flex min-w-0 items-center', tablet ? 'gap-2' : 'gap-1.5')}>
      <Avatar name={name} url={avatarUrl} size={tablet ? 30 : 22} />
      <span
        className={clsx(
          'max-w-[65%] shrink-0 truncate font-medium',
          nameColorFor(name),
          tablet ? 'text-[15px]' : 'text-[12px]',
        )}
      >
        {name}
      </span>
      {dept && (
        <span className={clsx('min-w-0 truncate text-[#7C8AA0]', tablet ? 'text-[13px]' : 'text-[11px]')}>
          {dept}
        </span>
      )}
      <span
        className={clsx(
          'ml-auto shrink-0 pl-2 tabular-nums text-[#7C8AA0]',
          tablet ? 'text-[13px]' : 'text-[11px]',
        )}
      >
        {time}
      </span>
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
      className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sidebar-muted hover:bg-white/10 hover:text-white"
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M6 15l6-6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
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
}: {
  dmg: DmgRow;
  tablet?: boolean;
  canUpdate: boolean;
  pending: boolean;
  flash?: boolean;
  onStatus: (status: DamageStatus) => void;
  onOpenPhoto: (url: string) => void;
  /** Set when a finished report was opened from its one-line form. */
  onCollapse?: () => void;
}) {
  const t = useTranslations('chat');
  const damageLabel = useDamageTypeLabel();
  return (
    <div
      className={clsx(
        'overflow-hidden rounded-[14px] rounded-tl-[4px] border border-[#5A2E34] bg-[#221B25] transition-shadow',
        flash && 'ring-2 ring-action/70',
      )}
    >
      {dmg.photoUrl && (
        <button type="button" className="block w-full bg-white/5" onClick={() => onOpenPhoto(dmg.photoUrl!)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={dmg.photoUrl}
            alt={t('photoAlt')}
            loading="lazy"
            decoding="async"
            className={clsx('w-full object-cover', tablet ? 'h-48' : 'h-28')}
          />
        </button>
      )}
      <div className={tablet ? 'px-4 py-3' : 'px-2.5 pb-2.5 pt-2'}>
        <div className="flex items-center justify-between gap-2">
          <span className={clsx('font-medium text-[#F09595]', tablet ? 'text-sm' : 'text-[11px]')}>
            {t('damageReport')}
          </span>
          <span className="flex items-center gap-1">
            <Pill tone={damageTone(dmg.status)} tablet={tablet}>
              {damageStatusLabel(dmg.status, t)}
            </Pill>
            {onCollapse && <CollapseButton onClick={onCollapse} label={t('toggleDetails')} />}
          </span>
        </div>
        <p className={clsx('mt-1 font-medium text-white', tablet ? 'text-lg' : 'text-[14px]')}>
          {t('room', { roomNumber: dmg.room.roomNumber })} · {damageLabel(dmg.damageType)}
        </p>
        {dmg.description.trim() && (
          <p className={clsx('mt-0.5 leading-snug text-[#CBD5E1]', tablet ? 'text-base' : 'text-[13px]')}>
            {truncate(dmg.description, 220)}
          </p>
        )}
        {canUpdate && (
          <div
            role="radiogroup"
            aria-label={t('damageReport')}
            className="mt-2 flex overflow-hidden rounded-[9px] border border-[#3A3F4E]"
          >
            {DAMAGE_STATUSES.map((s, i) => {
              const active = dmg.status === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={pending || active}
                  onClick={() => onStatus(s)}
                  className={clsx(
                    'flex-1 text-center transition-colors disabled:cursor-default',
                    tablet ? 'min-h-11 text-sm' : 'py-1.5 text-[12px]',
                    i > 0 && 'border-l border-[#3A3F4E]',
                    active ? PILL_TONE[DAMAGE_TONE[s]] : 'text-sidebar-muted hover:bg-white/5 hover:text-white',
                  )}
                >
                  {damageStatusLabel(s, t)}
                </button>
              );
            })}
          </div>
        )}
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
}: {
  req: ReqRow;
  tablet?: boolean;
  flash?: boolean;
  /** Claim / done buttons for housekeeping. */
  actions?: ReactNode;
  onCollapse?: () => void;
}) {
  const t = useTranslations('chat');
  const claimLine = requestClaimLine(req, t);
  return (
    <div
      className={clsx(
        'rounded-[14px] rounded-tl-[4px] border border-[#2B4560] bg-[#1A2534] transition-shadow',
        tablet ? 'px-4 py-3' : 'px-2.5 py-2',
        flash && 'ring-2 ring-action/70',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={clsx('font-medium text-[#8DB4DA]', tablet ? 'text-sm' : 'text-[11px]')}>
          {t('serviceRequest')}
        </span>
        <span className="flex items-center gap-1">
          {req.priority === 'URGENT' && isRequestOpen(req) && (
            <Pill tone="red" tablet={tablet}>
              {t('urgent')}
            </Pill>
          )}
          <Pill tone={requestTone(req.status)} tablet={tablet}>
            {requestStatusLabel(req.status, t)}
          </Pill>
          {onCollapse && <CollapseButton onClick={onCollapse} label={t('toggleDetails')} />}
        </span>
      </div>
      <p className={clsx('mt-1 font-medium text-white', tablet ? 'text-lg' : 'text-[14px]')}>
        {t('room', { roomNumber: req.room.roomNumber })} · {req.type.label}
      </p>
      {claimLine && (
        <p className={clsx('mt-0.5 text-sidebar-muted', tablet ? 'text-base' : 'text-[12px]')}>{claimLine}</p>
      )}
      {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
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
        'flex w-full items-center gap-2 rounded-[10px] border border-sidebar-border text-left text-sidebar-muted transition-colors hover:bg-white/5',
        tablet ? 'px-3 py-2 text-sm' : 'px-2.5 py-1.5 text-[12px]',
        flash && 'ring-2 ring-action/70',
      )}
    >
      <span className={clsx('h-[7px] w-[7px] shrink-0 rounded-full', done ? 'bg-[#3D9A6A]' : 'bg-[#64748B]')} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className={clsx('shrink-0', done ? 'text-[#7FC79E]' : 'text-sidebar-muted')}>{status}</span>
    </button>
  );
}

type OpenEntry =
  | { key: string; at: string; kind: 'req'; req: ReqRow }
  | { key: string; at: string; kind: 'dmg'; dmg: DmgRow };

/** "3 offene Anfragen · 1 Schaden" above the chat; opens a short list that jumps to each card. */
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
  const [open, setOpen] = useState(false);

  const entries = useMemo<OpenEntry[]>(
    () =>
      [
        ...requests.map((req) => ({ key: `r-${req.id}`, at: req.createdAt, kind: 'req' as const, req })),
        ...damages.map((dmg) => ({ key: `d-${dmg.id}`, at: dmg.reportedAt, kind: 'dmg' as const, dmg })),
      ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [requests, damages],
  );

  if (entries.length === 0) return null;

  const summary = [
    requests.length > 0 ? t('openStripRequests', { count: requests.length }) : null,
    damages.length > 0 ? t('openStripDamages', { count: damages.length }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    // Same horizontal padding + max width as the message list, so the strip lines up with the avatars.
    <div
      className={clsx(
        'shrink-0 border-b border-sidebar-border bg-[#1E2836]',
        tablet ? 'px-5 sm:px-8' : 'px-3 sm:px-5',
      )}
    >
      <div className={clsx('mx-auto w-full', tablet ? 'max-w-4xl' : 'max-w-3xl')}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={clsx(
          'flex w-full items-center gap-2 text-left',
          tablet ? 'py-3 text-base' : 'py-[7px] text-[12px]',
        )}
      >
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#E0A04A]" />
        <span className="min-w-0 flex-1 truncate text-[#F5D9A8]">{summary}</span>
        <span className="shrink-0 text-[#85B7EB]">{open ? t('openStripHide') : t('openStripShow')}</span>
      </button>
      {open && (
        <ul className="-mx-2 max-h-[40vh] w-[calc(100%+1rem)] overflow-y-auto overscroll-contain border-t border-sidebar-border/60 py-1">
          {entries.map((e) => (
            <li key={e.key}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onJump(e.key);
                }}
                className={clsx(
                  'flex w-full items-center gap-2 rounded-md px-2 text-left hover:bg-white/5',
                  tablet ? 'py-2.5 text-base' : 'py-2 text-[12px]',
                )}
              >
                <span
                  className={clsx(
                    'shrink-0 font-medium',
                    e.kind === 'req' ? 'text-[#8DB4DA]' : 'text-[#F09595]',
                  )}
                >
                  {e.kind === 'req' ? t('serviceRequest') : t('damageReport')}
                </span>
                <span className="min-w-0 flex-1 truncate text-white">
                  {e.kind === 'req'
                    ? `${t('room', { roomNumber: e.req.room.roomNumber })} · ${e.req.type.label}`
                    : `${t('room', { roomNumber: e.dmg.room.roomNumber })} · ${damageLabel(e.dmg.damageType)}`}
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
