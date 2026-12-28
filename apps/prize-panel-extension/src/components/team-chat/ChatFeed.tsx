import { useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { Avatar } from '@/components/Avatar';
import type { ChatUiStrings } from '@/lib/chat-ui';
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

const NAME_COLORS = [
  'text-rose-300',
  'text-amber-300',
  'text-emerald-300',
  'text-teal-300',
  'text-sky-300',
  'text-indigo-300',
  'text-fuchsia-300',
  'text-lime-300',
];

/** Same name → same colour, so people are easy to tell apart. */
export function nameColorFor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return NAME_COLORS[h % NAME_COLORS.length];
}

export function isRequestOpen(r: ReqRow): boolean {
  return r.status === 'CREATED' || r.status === 'OPEN' || r.status === 'CLAIMED' || r.status === 'IN_PROGRESS';
}

export function isDamageOpen(d: DmgRow): boolean {
  return d.status === 'REPORTED' || d.status === 'ACKNOWLEDGED';
}

type Tone = 'amber' | 'blue' | 'green' | 'red' | 'grey';

const PILL_TONE: Record<Tone, string> = {
  amber: 'bg-[#3A3222] text-[#F2D49B]',
  blue: 'bg-[#22344A] text-[#9CC3E6]',
  green: 'bg-[#22382F] text-[#A9DDBF]',
  red: 'bg-[#3A2B35] text-[#F0B4B4]',
  grey: 'bg-[#243044] text-[#B9C6D6]',
};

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
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-px text-[10.5px] font-medium leading-4',
        PILL_TONE[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Avatar · name · department … time, above someone else's message or card. */
export function AuthorLine({
  name,
  titlePrefix,
  avatarUrl,
  time,
}: {
  name: string;
  titlePrefix?: string | null;
  avatarUrl?: string | null;
  time: string;
}) {
  const dept = titleLabel(titlePrefix);
  return (
    <div className="mb-[3px] flex min-w-0 items-center gap-1.5">
      <Avatar name={name} url={avatarUrl} size={22} />
      <span className={clsx('max-w-[60%] shrink-0 truncate text-[12px] font-medium', nameColorFor(name))}>
        {name}
      </span>
      {dept && <span className="min-w-0 truncate text-[11px] text-[#7C8AA0]">{dept}</span>}
      <span className="ml-auto shrink-0 pl-1 text-[11px] tabular-nums text-[#7C8AA0]">{time}</span>
    </div>
  );
}

export function PhotoLightbox({ url, alt, onClose }: { url: string; alt: string; onClose: () => void }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <img src={url} alt={alt} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
    </div>,
    document.body,
  );
}

function CollapseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="-mr-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-sidebar-muted hover:bg-white/10 hover:text-white"
    >
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M6 15l6-6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** Compact damage card: 56px photo on the left, status control below. */
export function DamageCard({
  dmg,
  ui,
  canUpdate,
  pending,
  flash,
  onStatus,
  onCollapse,
}: {
  dmg: DmgRow;
  ui: ChatUiStrings;
  canUpdate: boolean;
  pending: boolean;
  flash?: boolean;
  onStatus: (status: DamageStatus) => void;
  onCollapse?: () => void;
}) {
  const [photoOpen, setPhotoOpen] = useState(false);
  return (
    <div
      className={clsx(
        'rounded-[12px] rounded-tl-[4px] border border-[#2F4766] bg-[#1F2C40] p-2.5 transition-shadow',
        flash && 'ring-2 ring-action/70',
      )}
    >
      <div className="flex gap-2">
        {dmg.photoUrl && (
          <button
            type="button"
            onClick={() => setPhotoOpen(true)}
            className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-white/5"
            aria-label={ui.photoAlt}
          >
            <img src={dmg.photoUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-[#F0B4B4]">
              <span className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] bg-[#3A2B35]">
                <Icon name="wrench" size={11} />
              </span>
              <span className="truncate">{ui.damageShort(dmg.room.roomNumber)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <Pill tone={damageTone(dmg.status)}>{damageStatusLabel(dmg.status, ui)}</Pill>
              {onCollapse && <CollapseButton onClick={onCollapse} label={ui.toggleDetails} />}
            </span>
          </div>
          <p className="mt-1 text-[13px] font-medium leading-snug text-white">{ui.damageType(dmg.damageType)}</p>
          {dmg.description.trim() && (
            <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-[#CBD5E1]">{dmg.description.trim()}</p>
          )}
        </div>
      </div>
      {canUpdate && (
        <div role="radiogroup" aria-label={ui.damageReport} className="mt-2 flex overflow-hidden rounded-[9px] border border-[#2F4766]">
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
                  'min-w-0 flex-1 truncate px-1 py-1 text-center text-[12px] transition-colors disabled:cursor-default',
                  i > 0 && 'border-l border-[#2F4766]',
                  active ? PILL_TONE[DAMAGE_TONE[s]] : 'text-sidebar-muted hover:bg-white/5 hover:text-white',
                )}
              >
                {damageStatusLabel(s, ui)}
              </button>
            );
          })}
        </div>
      )}
      {photoOpen && dmg.photoUrl && (
        <PhotoLightbox url={dmg.photoUrl} alt={ui.photoAlt} onClose={() => setPhotoOpen(false)} />
      )}
    </div>
  );
}

export function RequestCard({
  req,
  ui,
  flash,
  actions,
  onCollapse,
}: {
  req: ReqRow;
  ui: ChatUiStrings;
  flash?: boolean;
  actions?: ReactNode;
  onCollapse?: () => void;
}) {
  const claimLine = requestClaimLine(req, ui);
  return (
    <div
      className={clsx(
        'rounded-[12px] rounded-tl-[4px] border border-[#2F4766] bg-[#1F2C40] p-2.5 transition-shadow',
        flash && 'ring-2 ring-action/70',
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-[#9CC3E6]">
          <span className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] bg-[#22344A]">
            <Icon name="concierge" size={11} />
          </span>
          <span className="truncate">{ui.requestShort(req.room.roomNumber)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {req.priority === 'URGENT' && isRequestOpen(req) && <Pill tone="red">{ui.urgent}</Pill>}
          <Pill tone={requestTone(req.status)}>{requestStatusLabel(req.status, ui)}</Pill>
          {onCollapse && <CollapseButton onClick={onCollapse} label={ui.toggleDetails} />}
        </span>
      </div>
      <p className="mt-1 text-[13px] font-medium leading-snug text-white">{req.type.label}</p>
      {claimLine && <p className="mt-0.5 text-[12px] text-sidebar-muted">{claimLine}</p>}
      {actions && <div className="mt-1.5 flex flex-wrap gap-1.5">{actions}</div>}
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
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-expanded={false}
      className={clsx(
        'flex w-full items-center gap-2 rounded-[10px] border border-[#243044] px-2.5 py-1.5 text-left text-[12px] text-sidebar-muted transition-colors hover:bg-white/[0.04]',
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
    requests.length > 0 ? ui.openRequests(requests.length) : null,
    damages.length > 0 ? ui.openDamages(damages.length) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="shrink-0 border-b border-[#4A3D25] bg-[#2B2519]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-2.5 py-[7px] text-left text-[12px]"
      >
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#E0B25C]" />
        <span className="min-w-0 flex-1 truncate text-[#F2D49B]">{summary}</span>
        <span className="shrink-0 font-medium text-[#9CC3E6]">{open ? ui.hide : ui.show}</span>
      </button>
      {open && (
        <ul className="max-h-[45vh] overflow-y-auto overscroll-contain border-t border-[#4A3D25]/70 bg-sidebar py-0.5">
          {entries.map((e) => (
            <li key={e.key}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onJump(e.key);
                }}
                className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-[12px] hover:bg-white/5"
              >
                <span className={clsx('h-1.5 w-1.5 shrink-0 rounded-full', e.kind === 'req' ? 'bg-[#9CC3E6]' : 'bg-[#F0B4B4]')} />
                <span className="min-w-0 flex-1 truncate text-white">
                  {e.kind === 'req'
                    ? `${ui.requestShort(e.req.room.roomNumber)} · ${e.req.type.label}`
                    : `${ui.damageShort(e.dmg.room.roomNumber)} · ${ui.damageType(e.dmg.damageType)}`}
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
