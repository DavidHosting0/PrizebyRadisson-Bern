import type { ComponentPropsWithoutRef, ComponentType, ReactNode } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { CaretRight } from '@/components/nav/duotone-icons';
import './task-list.css';

export type TaskTone = 'red' | 'amber' | 'green';

/** Heading with the number of entries, and one card with a row per entry. */
export function TaskSection({
  title,
  count,
  hint,
  children,
}: {
  title: string;
  count?: number;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="tl-section">
      <h2>
        {title}
        {!!count && <span className="tl-count">{count}</span>}
      </h2>
      {hint && <p className="tl-hint">{hint}</p>}
      <ul className="tl-card">{children}</ul>
    </section>
  );
}

/** One entry: icon, name, details, labels and what can be done. With `href` the whole row is a link. */
export function TaskRow({
  icon: Icon,
  tone,
  title,
  details,
  labels,
  note,
  side,
  actions,
  href,
  ...rest
}: {
  icon: ComponentType<{ className?: string }>;
  tone?: TaskTone;
  title: string;
  details?: (string | null | undefined | false)[];
  labels?: ReactNode;
  note?: ReactNode;
  /** Button at the right. */
  side?: ReactNode;
  /** Buttons over the whole width below. */
  actions?: ReactNode;
  href?: string;
} & Omit<ComponentPropsWithoutRef<'li'>, 'title'>) {
  const line = details?.filter(Boolean).join(' · ');
  const body = (
    <>
      <span className={clsx('tl-tile', tone && `is-${tone}`)}>
        <Icon />
      </span>
      <div className="tl-main">
        <p className="tl-title">{title}</p>
        {line && <p className="tl-line">{line}</p>}
        {labels && <div className="tl-labels">{labels}</div>}
      </div>
      {href ? <CaretRight className="tl-caret" /> : side}
      {note}
      {actions && <div className="tl-actions">{actions}</div>}
    </>
  );
  return (
    <li {...rest}>
      {href ? (
        <Link href={href} className="tl-row">
          {body}
        </Link>
      ) : (
        <div className="tl-row">{body}</div>
      )}
    </li>
  );
}

export function TaskLabel({ tone, children }: { tone?: TaskTone; children: ReactNode }) {
  return <span className={clsx('tl-label', tone && `is-${tone}`)}>{children}</span>;
}

/** Nothing to do, or still loading. */
export function TaskEmpty({ icon: Icon, children }: { icon: ComponentType<{ className?: string }>; children: ReactNode }) {
  return (
    <li className="tl-row is-empty">
      <span className="tl-tile">
        <Icon />
      </span>
      <p className="tl-main">{children}</p>
    </li>
  );
}
