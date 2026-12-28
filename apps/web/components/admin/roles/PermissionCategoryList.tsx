'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import clsx from 'clsx';
import { PermissionToggle } from '@/components/admin/PermissionToggle';
import { useLocale } from '@/lib/locale-context';
import { permissionDescription, permissionTitle } from '@/lib/permission-texts';

type Group = { id: string; label: string; codes: string[] };

export function PermissionCategoryList({
  groups,
  labels,
  descriptions,
  selected,
  onToggle,
}: {
  groups: Group[];
  labels: Record<string, string>;
  descriptions: Record<string, string>;
  selected: Set<string>;
  onToggle: (code: string) => void;
}) {
  const tGroup = useTranslations('permissions.groups');
  const { locale } = useLocale();
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((g) => [g.id, true])),
  );

  return (
    <div className="space-y-2">
      {groups.map((g) => {
        const isOpen = open[g.id] ?? true;
        const enabled = g.codes.filter((c) => selected.has(c)).length;
        return (
          <section
            key={g.id}
            className="overflow-hidden rounded-lg border border-sidebar-border/60 bg-white/5"
          >
            <button
              type="button"
              onClick={() => setOpen((prev) => ({ ...prev, [g.id]: !isOpen }))}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/10"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={clsx(
                    'text-xs text-sidebar-muted transition-transform',
                    isOpen && 'rotate-90',
                  )}
                  aria-hidden
                >
                  ▶
                </span>
                <span className="text-sm font-semibold text-white">{tGroup.has(g.id) ? tGroup(g.id) : g.label}</span>
              </div>
              <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-sidebar-muted">
                {enabled}/{g.codes.length}
              </span>
            </button>
            {isOpen && (
              <div className="border-t border-sidebar-border/40 bg-[#1A2332] px-1 pb-1">
                {g.codes.map((code) => (
                  <PermissionToggle
                    key={code}
                    title={permissionTitle(code, locale, { labels })}
                    description={permissionDescription(code, locale, { labels, descriptions })}
                    checked={selected.has(code)}
                    onChange={() => onToggle(code)}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
