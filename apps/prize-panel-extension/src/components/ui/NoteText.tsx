import { Fragment, type ReactNode } from 'react';
import clsx from 'clsx';

const ROOM = /((?:zimmer|zi\.|room)\s?\d{3}\b|(?<!(?:chf|eur|usd|nr\.?|€|\$)\s?|[\d.,:])[1-7]\d{2}\b(?!\s?(?:chf|eur|franken|fr\.|gäste|personen)|[.,:]\d))/gi;
const TIME = /(\b\d{1,2}(?:[:.]\d{2})?\s?Uhr\b|\b\d{1,2}:\d{2}\b)/gi;

/** A note as it was written; rooms and times stand out so that they are found at a glance. */
export function NoteText({ children, className, quiet }: { children: string; className?: string; quiet?: boolean }) {
  const parts = (text: string, on: RegExp, mark: (hit: string) => ReactNode, rest: (t: string) => ReactNode) =>
    text.split(on).map((part, i) => <Fragment key={i}>{i % 2 ? mark(part) : rest(part)}</Fragment>);
  return (
    <p className={clsx('whitespace-pre-wrap break-words', className)}>
      {quiet
        ? children
        : parts(
            children,
            ROOM,
            (room) => <span className="t-sky whitespace-nowrap rounded-[6px] px-[5px] py-[1px] font-semibold">{room}</span>,
            (t) => parts(t, TIME, (time) => <span className="whitespace-nowrap font-semibold">{time}</span>, (x) => x),
          )}
    </p>
  );
}
