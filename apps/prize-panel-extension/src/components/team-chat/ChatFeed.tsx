import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, type MouseEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { Avatar } from '@/components/Avatar';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/auth-context';
import { chatUi, type ChatUiStrings } from '@/lib/chat-ui';
import { setOpenStrip, useOpenStrip } from '@/lib/open-strip';
import { openPhotos } from '@/lib/photos';
import { useI18n } from '@/i18n';
import { Icon } from '@/components/ui/Icon';

/* Building blocks of the team chat feed in the side panel (≈300px wide). */

export type ReqRow = {
  id: string;
  createdAt: string;
  status: string;
  priority: string;
  room: { roomNumber: string };
  type: { label: string };
  createdBy?: { id?: string; name: string; titlePrefix?: string | null; avatarUrl?: string | null } | null;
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
  reportedBy: { name: string; titlePrefix: string; avatarUrl?: string | null };
};

export const DAMAGE_STATUSES = ['REPORTED', 'ACKNOWLEDGED', 'RESOLVED'] as const;
export type DamageStatus = (typeof DAMAGE_STATUSES)[number];

const TITLE_LABELS: Record<string, string> = {
  CLEANER: 'Cleaner',
  HOUSEKEEPING_SUPERVISOR: 'Housekeeping Supervisor',
  RECEPTION: 'Reception',
  HTC_IN_TRAINING: 'HTC in Training',
  HTC: 'HTC',
  ADMIN: 'Admin',
  TECHNICIAN: 'Technician',
  KITCHEN: 'Kitchen',
};

export function titleLabel(titlePrefix?: string | null): string {
  if (!titlePrefix) return '';
  return TITLE_LABELS[titlePrefix] ?? titlePrefix.replace(/_/g, ' ');
}

export function formatAuthor(name: string, titlePrefix?: string | null) {
  const p = titleLabel(titlePrefix);
  return p ? `${p} · ${name}` : name;
}

export function isRequestOpen(r: ReqRow): boolean {
  return r.status === 'CREATED' || r.status === 'OPEN' || r.status === 'CLAIMED' || r.status === 'IN_PROGRESS';
}

export function isDamageOpen(d: DmgRow): boolean {
  return d.status === 'REPORTED' || d.status === 'ACKNOWLEDGED';
}

type Tone = 'amber' | 'blue' | 'green' | 'red' | 'grey';

const DAMAGE_TONE: Record<DamageStatus, Tone> = {
  REPORTED: 'amber',
  ACKNOWLEDGED: 'blue',
  RESOLVED: 'green',
};

function damageTone(status: string): Tone {
  return DAMAGE_TONE[status as DamageStatus] ?? 'grey';
}

export function damageStatusLabel(status: string, ui: ChatUiStrings): string {
  if (status === 'REPORTED') return ui.damageReportedOption;
  if (status === 'ACKNOWLEDGED') return ui.damageAcknowledgedOption;
  if (status === 'RESOLVED') return ui.damageResolvedOption;
  return status.replace(/_/g, ' ');
}

function requestTone(status: string): Tone {
  if (status === 'OPEN' || status === 'CREATED') return 'amber';
  if (status === 'CLAIMED' || status === 'IN_PROGRESS') return 'blue';
  if (status === 'RESOLVED') return 'green';
  return 'grey';
}

export function requestStatusLabel(status: string, ui: ChatUiStrings): string {
  if (status === 'OPEN' || status === 'CREATED') return ui.requestOpenShort;
  if (status === 'CLAIMED') return ui.requestClaimed;
  if (status === 'IN_PROGRESS') return ui.requestInProgressShort;
  if (status === 'RESOLVED') return ui.requestDone;
  if (status === 'CANCELLED') return ui.requestCancelled;
  return status.replace(/_/g, ' ');
}

function requestClaimLine(r: ReqRow, ui: ChatUiStrings): string | null {
  if (!r.claimedBy) return null;
  const who = formatAuthor(r.claimedBy.name, r.claimedBy.titlePrefix);
  if (r.status === 'CLAIMED') return ui.requestClaimedBy(who);
  if (r.status === 'IN_PROGRESS') return ui.requestInProgressBy(who);
  return null;
}

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={clsx('ch-pill', tone !== 'grey' && `is-${tone}`)}>{children}</span>;
}

/** First line inside a bubble or card: name and department, time at the right; the avatar stands beside it. */
export function AuthorLine({
  name,
  titlePrefix,
  avatarUrl,
  time,
}: {
  name: string;
  titlePrefix?: string | null;
  avatarUrl?: string | null;
  time?: string;
}) {
  const dept = titleLabel(titlePrefix);
  return (
    <span className="ch-author">
      <Avatar name={name} url={avatarUrl} size={26} className="ch-avatar" />
      <span className="ch-name">{name}</span>
      {dept && <span className="ch-role">{dept}</span>}
      {time && <span className="ch-time">{time}</span>}
    </span>
  );
}

/** A finished card closes with a click anywhere on it, just as its line opened with one. Marked text stays marked. */
function foldOnClick(onCollapse?: () => void) {
  if (!onCollapse) return undefined;
  return (e: MouseEvent<HTMLElement>) => {
    if ((e.target as Element).closest('button') || window.getSelection()?.toString()) return;
    onCollapse();
  };
}

function FoldButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="ch-fold">
      <Icon name="minus" size={13} />
    </button>
  );
}

/** Damage report: what it is, small photo, three steps and one button for the next step. */
export function DamageCard({
  dmg,
  ui,
  canUpdate,
  pending,
  flash,
  author,
  time,
  onStatus,
  onCollapse,
}: {
  dmg: DmgRow;
  ui: ChatUiStrings;
  canUpdate: boolean;
  pending: boolean;
  flash?: boolean;
  author?: ReactNode;
  time: string;
  onStatus: (status: DamageStatus) => void;
  onCollapse?: () => void;
}) {
  const step = Math.max(0, DAMAGE_STATUSES.indexOf(dmg.status as DamageStatus));
  const next = DAMAGE_STATUSES[step + 1];
  const openPhoto = (url: string, keyboard: boolean) =>
    void openPhotos({
      urls: [url],
      videos: [false],
      index: 0,
      name: dmg.reportedBy.name,
      avatarUrl: dmg.reportedBy.avatarUrl,
      time,
      alt: ui.photoAlt,
      labels: { close: ui.close, prev: ui.prevPhoto, next: ui.nextPhoto },
      keyboard,
    });
  return (
    <div className={clsx('ch-card', onCollapse && 'is-foldable', flash && 'is-flash')} onClick={foldOnClick(onCollapse)}>
      {author}
      <div className="flex items-start gap-2">
        <span className="ch-tile"><Icon name="wrench" size={18} /></span>
        <span className="min-w-0 flex-1">
          <span className="ch-title">{ui.damageType(dmg.damageType)}</span>
          <span className="ch-sub">{ui.damageShort(dmg.room.roomNumber)}</span>
        </span>
        {dmg.photoUrl && (
          <button type="button" onClick={(e) => openPhoto(dmg.photoUrl!, e.detail === 0)} className="h-11 w-11 shrink-0 overflow-hidden rounded-[9px] bg-p-tile" aria-label={ui.photoAlt}>
            <img src={dmg.photoUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          </button>
        )}
        {onCollapse && <FoldButton onClick={onCollapse} label={ui.toggleDetails} />}
      </div>
      {dmg.description.trim() && <p className="mt-2 text-[12.5px] leading-[17px] text-p-text">{dmg.description.trim()}</p>}
      <ol className="ch-steps" aria-label={ui.damageReport}>
        {DAMAGE_STATUSES.map((st, i) => (
          <li key={st} className={clsx(i <= step && 'is-done', i === step && 'is-now')}>{damageStatusLabel(st, ui)}</li>
        ))}
      </ol>
      {canUpdate && next && (
        <button type="button" disabled={pending} onClick={() => onStatus(next)} className="ch-next">
          {next === 'ACKNOWLEDGED' ? ui.acknowledge : ui.markDone}
        </button>
      )}
    </div>
  );
}

export function RequestCard({
  req,
  ui,
  flash,
  author,
  actions,
  onCollapse,
}: {
  req: ReqRow;
  ui: ChatUiStrings;
  flash?: boolean;
  author?: ReactNode;
  actions?: ReactNode;
  onCollapse?: () => void;
}) {
  const claimLine = requestClaimLine(req, ui);
  return (
    <div className={clsx('ch-card', onCollapse && 'is-foldable', flash && 'is-flash')} onClick={foldOnClick(onCollapse)}>
      {author}
      <div className="flex items-start gap-2">
        <span className="ch-tile"><Icon name="concierge" size={18} /></span>
        <span className="min-w-0 flex-1">
          <span className="ch-title">{req.type.label}</span>
          <span className="ch-sub">{ui.requestShort(req.room.roomNumber)}</span>
        </span>
        {onCollapse && <FoldButton onClick={onCollapse} label={ui.toggleDetails} />}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {req.priority === 'URGENT' && isRequestOpen(req) && <Pill tone="red">{ui.urgent}</Pill>}
        <Pill tone={requestTone(req.status)}>{requestStatusLabel(req.status, ui)}</Pill>
      </div>
      {claimLine && <p className="mt-1.5 text-[11.5px] leading-4 text-p-muted">{claimLine}</p>}
      {actions && <div className="mt-2 flex flex-wrap gap-1.5">{actions}</div>}
    </div>
  );
}

/** A finished request or damage report as one slim line; click opens the card again. */
export function SlimLine({
  label,
  status,
  done,
  flash,
  title,
  onClick,
}: {
  label: string;
  status: string;
  done: boolean;
  flash?: boolean;
  title: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} title={title} aria-expanded={false} className={clsx('ch-slim', flash && 'is-flash')}>
      <span className={clsx('ch-tile', done && 'is-done')}><Icon name={done ? 'done' : 'ban'} size={16} /></span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Pill tone={done ? 'green' : 'grey'}>{status}</Pill>
    </button>
  );
}

type OpenEntry =
  | { key: string; at: string; kind: 'req'; req: ReqRow }
  | { key: string; at: string; kind: 'dmg'; dmg: DmgRow };

/** "3 offene Anfragen · 1 Schaden" at the top; opens a list that jumps to each card. */
export function OpenStrip({
  requests,
  damages,
  ui,
  onJump,
}: {
  requests: ReqRow[];
  damages: DmgRow[];
  ui: ChatUiStrings;
  onJump: (feedKey: string) => void;
}) {
  const { small, open } = useOpenStrip();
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

  const lines = [
    requests.length > 0 ? ui.openRequests(requests.length) : null,
    damages.length > 0 ? ui.openDamages(damages.length) : null,
  ]
    .filter(Boolean);

  return (
    <div className="ch-strip">
      <div className="flex">
      <button type="button" onClick={() => setOpenStrip({ open: !open, small: false })} aria-expanded={open} className="ch-strip-row">
        <span className="ch-tile is-open"><Icon name="concierge" size={17} /></span>
        <span className="min-w-0 flex-1 leading-[15px]">
          <span className="block truncate">{lines[0]}</span>
          {lines[1] && <span className="block truncate text-[11px] font-medium leading-[14px] text-p-muted">{lines[1]}</span>}
        </span>
        <span className="shrink-0 text-[11.5px] font-medium text-p-muted">{open ? ui.hide : ui.show}</span>
      </button>
      <button type="button" onClick={() => setOpenStrip({ open: false, small: true })} className="ch-strip-min" title={ui.minimize} aria-label={ui.minimize}><Icon name="minus" size={13} /></button>
      </div>
      {open && (
        <ul className="max-h-[45vh] divide-y divide-p-line overflow-y-auto overscroll-contain border-t border-p-line">
          {entries.map((e) => (
            <li key={e.key}>
              <button
                type="button"
                onClick={() => {
                  setOpenStrip({ open: false });
                  onJump(e.key);
                }}
                className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-p-hover"
              >
                <span className="ch-tile !h-7 !w-7"><Icon name={e.kind === 'req' ? 'concierge' : 'wrench'} size={16} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium leading-4 text-p-text">{e.kind === 'req' ? e.req.type.label : ui.damageType(e.dmg.damageType)}</span>
                  <span className="block truncate text-[11px] leading-[14px] text-p-muted">{e.kind === 'req' ? ui.requestShort(e.req.room.roomNumber) : ui.damageShort(e.dmg.room.roomNumber)}</span>
                </span>
                {e.kind === 'req' ? (
                  <Pill tone={e.req.priority === 'URGENT' ? 'red' : requestTone(e.req.status)}>
                    {e.req.priority === 'URGENT' ? ui.urgent : requestStatusLabel(e.req.status, ui)}
                  </Pill>
                ) : (
                  <Pill tone={damageTone(e.dmg.status)}>{damageStatusLabel(e.dmg.status, ui)}</Pill>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The same bar in its small size: the number of open requests and damage reports next to the switch. */
export function OpenStripButton({ onOpen }: { onOpen?: () => void }) {
  const { locale } = useI18n();
  const ui = chatUi(locale);
  const { small, open } = useOpenStrip();
  const canReadDamage = usePermission('DAMAGE_REPORT_READ');
  // The same lists as in the chat, so nothing is loaded twice.
  const { data: requests = [] } = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => api<ReqRow[]>('/service-requests'),
    enabled: small,
    refetchInterval: 8_000,
  });
  const { data: damages = [] } = useQuery({
    queryKey: ['damage-reports'],
    queryFn: () => api<DmgRow[]>('/damage-reports'),
    enabled: small && canReadDamage,
    refetchInterval: 8_000,
  });
  const openRequests = requests.filter(isRequestOpen);
  const openDamages = damages.filter(isDamageOpen);
  const count = openRequests.length + openDamages.length;
  if (!small || open || count === 0) return null;

  const summary = [
    openRequests.length > 0 ? ui.openRequests(openRequests.length) : null,
    openDamages.length > 0 ? ui.openDamages(openDamages.length) : null,
  ]
    .filter(Boolean)
    .join(' · ');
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
      <span className={clsx('ch-tile is-open', openRequests.some((r) => r.priority === 'URGENT') && 'is-urgent')}><Icon name="concierge" size={16} /></span>
      <span key={count} className="ch-mini-count">{count}</span>
    </button>
  );
}
