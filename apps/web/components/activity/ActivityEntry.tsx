'use client';

import Link from 'next/link';
import clsx from 'clsx';
import { Avatar } from '@/components/ui/Avatar';
import { clock, dateTime } from './zurich';
import { objectLink, storedFields } from './object-link';
import type { ActivityLogRow, Person } from './types';

export function actorName(row: ActivityLogRow): string {
  if (row.source === 'SYSTEM' && !row.actorName) return 'System';
  return row.actorName || row.actorEmail || 'Unbekannt';
}

const pill = 'rounded-full px-2 py-0.5 text-[11px] leading-4';

/** One line of the timeline; opens in place to show the details. */
export function ActivityEntry({
  row,
  person,
  areaLabel,
  expanded,
  onToggle,
  onPerson,
  today,
}: {
  row: ActivityLogRow;
  person?: Person;
  areaLabel?: string;
  expanded: boolean;
  onToggle: () => void;
  onPerson?: (userId: string) => void;
  today: string;
}) {
  const name = actorName(row);
  const link = objectLink(row);
  const fields = expanded ? storedFields(row) : [];
  const canOpenPerson = !!row.actorUserId && !!onPerson;

  return (
    <li className={clsx('transition-colors', expanded ? 'bg-white/[0.04]' : 'hover:bg-white/[0.03]')}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-start gap-3 px-4 py-3 text-left"
      >
        {row.source === 'SYSTEM' && !row.actorUserId ? (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-medium text-sidebar-muted">
            SYS
          </span>
        ) : (
          <Avatar name={name} url={person?.avatarUrl} size={32} className="mt-0.5 shrink-0" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-snug text-slate-200">
            <span className="font-medium text-white">{name}</span>{' '}
            <span className={clsx(!row.summary && 'text-sidebar-muted')}>{row.summary ?? `· ${row.label}`}</span>
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sidebar-muted">
            {areaLabel && <span>{areaLabel}</span>}
            {row.device && (
              <>
                {areaLabel && <span aria-hidden>·</span>}
                <span>{row.device}</span>
              </>
            )}
            {row.kind === 'VIEW' && <span className={clsx(pill, 'bg-sky-400/10 text-sky-200/90')}>Geöffnet</span>}
            {row.importance === 'IMPORTANT' && (
              <span className={clsx(pill, 'bg-amber-400/10 text-amber-200/90')}>Wichtig</span>
            )}
            {row.importance === 'TECHNICAL' && <span className={clsx(pill, 'bg-white/5')}>Technisch</span>}
            {!row.success && <span className={clsx(pill, 'bg-red-400/10 text-red-300')}>Fehlgeschlagen</span>}
          </span>
        </span>
        <time dateTime={row.createdAt} className="shrink-0 pt-0.5 text-xs tabular-nums text-sidebar-muted">
          {clock(row.createdAt, today)}
        </time>
      </button>

      {expanded && (
        <div className="space-y-4 pb-4 pl-[60px] pr-4 text-sm">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-sidebar-muted">Wer</dt>
              <dd className="text-slate-200">
                {canOpenPerson ? (
                  <button
                    type="button"
                    onClick={() => onPerson!(row.actorUserId!)}
                    className="text-left text-white underline decoration-white/20 underline-offset-4 hover:decoration-white/60"
                  >
                    {name}
                  </button>
                ) : (
                  name
                )}
                {row.actorEmail && row.actorEmail !== name && (
                  <span className="text-sidebar-muted"> · {row.actorEmail}</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-sidebar-muted">Wann</dt>
              <dd className="tabular-nums text-slate-200">{dateTime(row.createdAt)}</dd>
            </div>
            {row.device && (
              <div>
                <dt className="text-xs text-sidebar-muted">Gerät</dt>
                <dd className="text-slate-200">{row.device}</dd>
              </div>
            )}
            {row.targetLabel && (
              <div>
                <dt className="text-xs text-sidebar-muted">Betrifft</dt>
                <dd className="text-slate-200">
                  {row.targetLabel}
                  {link && (
                    <Link
                      href={link.href}
                      className="ml-2 whitespace-nowrap text-sky-300/90 underline decoration-sky-300/30 underline-offset-4 hover:decoration-sky-300/80"
                    >
                      {link.label} →
                    </Link>
                  )}
                </dd>
              </div>
            )}
            {!row.success && row.errorMessage && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-sidebar-muted">Fehlermeldung</dt>
                <dd className="text-red-300/90">{row.errorMessage}</dd>
              </div>
            )}
          </dl>

          {fields.length > 0 && (
            <div>
              <p className="text-xs text-sidebar-muted">Angaben</p>
              <dl className="mt-1.5 space-y-1 rounded-lg bg-black/15 px-3 py-2">
                {fields.map((f, i) => (
                  <div key={`${f.label}-${i}`} className="flex gap-3">
                    <dt className="w-28 shrink-0 text-sidebar-muted">{f.label}</dt>
                    <dd className="min-w-0 whitespace-pre-wrap break-words text-slate-200">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <details className="text-xs text-sidebar-muted">
            <summary className="cursor-pointer select-none hover:text-slate-300">Technische Details</summary>
            <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <div>
                <dt>Aktion</dt>
                <dd className="font-mono text-slate-300">{row.action}</dd>
              </div>
              <div>
                <dt>Anfrage</dt>
                <dd className="break-all font-mono text-slate-300">
                  {row.method} {row.path} · {row.statusCode ?? '—'}
                  {row.durationMs != null && ` · ${row.durationMs} ms`}
                </dd>
              </div>
              {row.resourceId && (
                <div>
                  <dt>Objekt</dt>
                  <dd className="break-all font-mono text-slate-300">
                    {row.resourceType ?? 'resource'}:{row.resourceId}
                  </dd>
                </div>
              )}
              {row.ipAddress && (
                <div>
                  <dt>IP-Adresse</dt>
                  <dd className="font-mono text-slate-300">{row.ipAddress}</dd>
                </div>
              )}
              {row.sessionId && (
                <div>
                  <dt>Sitzung</dt>
                  <dd className="break-all font-mono text-slate-300">{row.sessionId}</dd>
                </div>
              )}
              {row.userAgent && (
                <div className="sm:col-span-2">
                  <dt>Browser</dt>
                  <dd className="break-all text-slate-300">{row.userAgent}</dd>
                </div>
              )}
              {row.metadata && Object.keys(row.metadata).length > 0 && (
                <div className="sm:col-span-2">
                  <dt>Gespeicherte Daten</dt>
                  <dd>
                    <pre className="mt-1 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-black/20 p-2 font-mono text-[11px] text-slate-300">
                      {JSON.stringify(row.metadata, null, 2)}
                    </pre>
                  </dd>
                </div>
              )}
            </dl>
          </details>
        </div>
      )}
    </li>
  );
}
