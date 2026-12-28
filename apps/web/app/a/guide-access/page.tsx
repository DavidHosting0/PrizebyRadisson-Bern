'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import type { GuideDocumentAccessDto, GuideDocumentAccessGuideDto } from '@housekeeping/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/toast/ToastProvider';
import { Button } from '@/components/ui/Button';
import { AppPageChrome, AppPageBody, APP_DARK_CARD, APP_DARK_INPUT } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';

type Rule = { everyone: boolean; roleIds: string[] };
type Guide = GuideDocumentAccessGuideDto;
type Role = GuideDocumentAccessDto['roles'][number];
/** A column of the grid: "everyone" or a role id. */
type Column = 'everyone' | string;

const QUERY_KEY = ['guides', 'documents', 'access'] as const;

function sameRule(a: Rule, b: Rule): boolean {
  if (a.everyone !== b.everyone) return false;
  if (a.everyone) return true;
  const x = [...a.roleIds].sort();
  const y = [...b.roleIds].sort();
  return x.length === y.length && x.every((id, i) => id === y[i]);
}

function defaultRule(g: Guide): Rule {
  return { everyone: !g.adminGuide, roleIds: [] };
}

function isOn(rule: Rule, column: Column): boolean {
  if (column === 'everyone') return rule.everyone;
  return rule.everyone || rule.roleIds.includes(column);
}

/** The rule after switching one cell. Unticking a role on an «Alle» guide keeps every other role. */
function withCell(rule: Rule, column: Column, on: boolean, roles: Role[]): Rule {
  if (column === 'everyone') {
    return on ? { everyone: true, roleIds: [] } : { everyone: false, roleIds: roles.map((r) => r.id) };
  }
  const current = rule.everyone ? roles.map((r) => r.id) : rule.roleIds;
  const next = on ? Array.from(new Set([...current, column])) : current.filter((id) => id !== column);
  return { everyone: false, roleIds: next };
}

function parseApiError(raw: string): string {
  try {
    const j = JSON.parse(raw) as { message?: string | string[] };
    if (Array.isArray(j.message)) return j.message.join(', ');
    if (typeof j.message === 'string') return j.message;
  } catch {
    /* plain text */
  }
  return raw || 'Speichern fehlgeschlagen';
}

function Check({
  checked,
  indeterminate = false,
  label,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  label: string;
  onChange: (on: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      title={label}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-[18px] w-[18px] cursor-pointer accent-action"
    />
  );
}

export default function GuideAccessPage() {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<Record<string, Rule>>({});
  const [search, setSearch] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: QUERY_KEY,
    enabled: me?.role === 'ADMIN',
    queryFn: () => api<GuideDocumentAccessDto>('/guides/documents/access'),
  });
  const roles = useMemo(() => data?.roles ?? [], [data]);
  const guides = useMemo(() => data?.guides ?? [], [data]);

  const saved = useMemo(
    () => Object.fromEntries(guides.map((g) => [g.code, { everyone: g.everyone, roleIds: g.roleIds }])) as Record<string, Rule>,
    [guides],
  );
  useEffect(() => setDraft(saved), [saved]);

  const changed = useMemo(
    () => guides.filter((g) => draft[g.code] && !sameRule(draft[g.code], saved[g.code])).map((g) => g.code),
    [guides, draft, saved],
  );

  const topics = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, { key: string; name: string; color: string | null; order: number; guides: Guide[] }>();
    for (const g of guides) {
      const hay = `${g.code} ${g.title} ${g.topicName} ${g.audience ?? ''}`.toLowerCase();
      if (q && !q.split(/\s+/).every((w) => hay.includes(w))) continue;
      const t = map.get(g.topic) ?? { key: g.topic, name: g.topicName, color: g.color, order: g.topicOrder, guides: [] };
      t.guides.push(g);
      map.set(g.topic, t);
    }
    return [...map.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }, [guides, search]);

  const columns: { id: Column; name: string; color: string | null; hint: string }[] = useMemo(
    () => [
      { id: 'everyone', name: 'Alle', color: null, hint: 'auch neue Rollen' },
      ...roles.map((r) => ({
        id: r.id,
        name: r.name,
        color: r.color,
        hint: r.memberCount === 1 ? '1 Person' : `${r.memberCount} Personen`,
      })),
    ],
    [roles],
  );

  const setCell = (codes: string[], column: Column, on: boolean) =>
    setDraft((prev) => {
      const next = { ...prev };
      for (const code of codes) {
        const current = prev[code] ?? saved[code];
        // Rows that already match keep their rule, so an «Alle» guide stays open to new roles.
        if (current && isOn(current, column) !== on) next[code] = withCell(current, column, on, roles);
      }
      return next;
    });

  const saveMut = useMutation({
    mutationFn: () =>
      api<GuideDocumentAccessDto>('/guides/documents/access', {
        method: 'PUT',
        body: JSON.stringify({ items: changed.map((code) => ({ code, ...draft[code] })) }),
      }),
    onSuccess: (next) => {
      qc.setQueryData(QUERY_KEY, next);
      qc.invalidateQueries({ queryKey: ['guides', 'documents'], exact: true });
      toast.push('Gespeichert', 'success');
    },
    onError: (e: Error) => toast.push(parseApiError(e.message), 'warning'),
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title="Anleitungen: Zugriff"
        description="Lege fest, welche Rollen welche gedruckte Anleitung (PDF) auf der Seite Anleitungen sehen."
        actions={
          <>
            <AppChromeTools />
            {changed.length > 0 && (
              <span className="text-sm text-amber-300">
                {changed.length === 1 ? '1 Änderung' : `${changed.length} Änderungen`}
              </span>
            )}
            <Button
              type="button"
              variant="secondary"
              className="min-h-[40px] border border-sidebar-border bg-transparent text-white hover:bg-white/10"
              disabled={changed.length === 0 || saveMut.isPending}
              onClick={() => setDraft(saved)}
            >
              Verwerfen
            </Button>
            <Button
              type="button"
              variant="action"
              className="min-h-[40px]"
              disabled={changed.length === 0 || saveMut.isPending}
              onClick={() => saveMut.mutate()}
            >
              {saveMut.isPending ? 'Speichert…' : 'Speichern'}
            </Button>
          </>
        }
      />
      <AppPageBody>
        <div className="space-y-4 p-4 md:p-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Anleitung suchen"
              aria-label="Anleitung suchen"
              className={clsx(APP_DARK_INPUT, 'h-10 w-full max-w-xs')}
            />
            <p className="max-w-3xl text-sm leading-relaxed text-sidebar-muted">
              Admins sehen immer alle Anleitungen. <span className="text-slate-200">Alle</span> heisst: jede Person mit
              Zugriff auf die Anleitungen, auch in Rollen, die später dazukommen. Anleitungen für Admins sind zu Beginn
              nur für Admins sichtbar.
            </p>
          </div>

          <div className={APP_DARK_CARD + ' overflow-hidden p-0'}>
            {isLoading && <p className="p-6 text-sm text-sidebar-muted">Lädt…</p>}
            {isError && <p className="p-6 text-sm text-red-300">Die Einstellungen konnten nicht geladen werden.</p>}
            {data && guides.length === 0 && (
              <p className="p-6 text-sm text-sidebar-muted">Auf dem Server liegen noch keine gedruckten Anleitungen.</p>
            )}
            {data && guides.length > 0 && topics.length === 0 && (
              <p className="p-6 text-sm text-sidebar-muted">Keine Anleitung passt zur Suche.</p>
            )}
            {topics.length > 0 && (
              <div className="max-h-[calc(100vh-15rem)] overflow-auto">
                <table className="w-full border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="sticky left-0 top-0 z-30 min-w-[190px] sm:min-w-[300px] border-b border-sidebar-border/60 bg-[#1A2332] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-sidebar-muted"
                      >
                        Anleitung
                      </th>
                      {columns.map((c) => (
                        <th
                          key={c.id}
                          scope="col"
                          className={clsx(
                            'sticky top-0 z-20 w-[104px] min-w-[104px] border-b border-sidebar-border/60 bg-[#1A2332] px-2 py-3 text-center align-bottom',
                            c.id === 'everyone' && 'border-r border-sidebar-border/60',
                          )}
                        >
                          <span className="flex items-center justify-center gap-1.5 text-xs font-semibold leading-tight text-white">
                            {c.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />}
                            <span className="break-words">{c.name}</span>
                          </span>
                          <span className="mt-0.5 block text-[11px] font-normal text-sidebar-muted">{c.hint}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {topics.map((t) => {
                      const codes = t.guides.map((g) => g.code);
                      return (
                        <Fragment key={t.key}>
                          <tr className="bg-white/[0.03]">
                            <th
                              scope="rowgroup"
                              className="sticky left-0 z-10 border-b border-sidebar-border/40 bg-[#1F2938] px-4 py-2.5 text-left"
                            >
                              <span className="flex items-center gap-2 text-sm font-semibold text-white">
                                <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color ?? '#64748b' }} />
                                {t.name}
                                <span className="text-xs font-normal text-sidebar-muted">{t.guides.length}</span>
                              </span>
                            </th>
                            {columns.map((c) => {
                              const on = codes.filter((code) => draft[code] && isOn(draft[code], c.id)).length;
                              return (
                                <td
                                  key={c.id}
                                  className={clsx(
                                    'border-b border-sidebar-border/40 bg-[#1F2938] text-center',
                                    c.id === 'everyone' && 'border-r border-sidebar-border/60',
                                  )}
                                >
                                  <Check
                                    checked={on === codes.length}
                                    indeterminate={on > 0 && on < codes.length}
                                    label={`${t.name}: ${c.name}`}
                                    onChange={(v) => setCell(codes, c.id, v)}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                          {t.guides.map((g) => {
                            const rule = draft[g.code] ?? defaultRule(g);
                            const custom = !sameRule(rule, defaultRule(g));
                            const dirty = changed.includes(g.code);
                            return (
                              <tr key={g.code} className="group hover:bg-white/[0.04]">
                                <th
                                  scope="row"
                                  className="sticky left-0 z-10 border-b border-sidebar-border/30 bg-[#1A2332] px-4 py-2 text-left font-normal group-hover:bg-[#202A3A]"
                                >
                                  <div className="flex w-[160px] items-start justify-between gap-3 sm:w-auto">
                                    <div className="min-w-0">
                                      <p className="flex min-w-0 items-center gap-2 text-sm text-white">
                                        <span className="shrink-0 font-mono text-xs text-sidebar-muted">{g.code}</span>
                                        <span className="sm:truncate">{g.title}</span>
                                        {dirty && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" title="Nicht gespeichert" />}
                                      </p>
                                      <p className="mt-0.5 text-xs text-sidebar-muted sm:truncate">
                                        {g.adminGuide ? 'Für Admins' : g.audience ? `Für ${g.audience}` : ' '}
                                      </p>
                                    </div>
                                    {custom && (
                                      <button
                                        type="button"
                                        onClick={() => setDraft((prev) => ({ ...prev, [g.code]: defaultRule(g) }))}
                                        className="shrink-0 rounded px-1.5 py-0.5 text-xs text-sidebar-muted hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
                                        title={g.adminGuide ? 'Wieder nur für Admins' : 'Wieder für alle'}
                                      >
                                        Standard
                                      </button>
                                    )}
                                  </div>
                                </th>
                                {columns.map((c) => (
                                  <td
                                    key={c.id}
                                    className={clsx(
                                      'border-b border-sidebar-border/30 text-center',
                                      c.id === 'everyone' && 'border-r border-sidebar-border/60',
                                    )}
                                  >
                                    <Check
                                      checked={isOn(rule, c.id)}
                                      label={`${g.code} ${g.title}: ${c.name}`}
                                      onChange={(v) => setCell([g.code], c.id, v)}
                                    />
                                  </td>
                                ))}
                              </tr>
                            );
                          })}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </AppPageBody>
    </div>
  );
}
