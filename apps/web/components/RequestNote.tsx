'use client';

import clsx from 'clsx';
import { useLocale } from '@/lib/locale-context';
import { requestNote, type ServiceRequestRow } from '@/lib/service-requests';

/** What reception wrote about a service request, in the language of the reader. */
export function RequestNote({ req, className }: { req: ServiceRequestRow; className?: string }) {
  const { locale } = useLocale();
  const note = requestNote(req, locale);
  if (!note) return null;
  return (
    <p
      // The words as they were written, in case a translation reads oddly.
      title={req.description ?? undefined}
      className={clsx(
        'w-fit max-w-full whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg bg-white/5 px-2.5 py-1.5 text-sm text-slate-100',
        className,
      )}
    >
      {note}
    </p>
  );
}
