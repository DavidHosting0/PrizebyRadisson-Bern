'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';

/** Longer titles without a description take two lines. */
const LONG_TITLE = 18;

/** Title for the header of the phone view, with the description if it fits in one line. */
function PhoneTitle({ title, description }: { title: string; description?: string }) {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const check = () => setFits(el.scrollWidth <= el.clientWidth);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [description]);

  return (
    <>
      <h1 title={title} className={clsx((!description || !fits) && title.length > LONG_TITLE && 'is-long')}>
        {title}
      </h1>
      {description ? (
        <p ref={textRef} className={clsx(!fits && 'is-cut')}>
          {description}
        </p>
      ) : null}
    </>
  );
}

/** PageBar in the phone view: the title goes into the header, status, buttons and filters stay on the page. */
export function PhonePageBar({
  slot,
  title,
  status,
  description,
  actions,
  toolbar,
}: {
  slot: HTMLElement | null;
  title: string;
  status?: ReactNode;
  description?: string;
  actions?: ReactNode;
  toolbar?: ReactNode;
}) {
  return (
    <>
      {slot && createPortal(<PhoneTitle title={title} description={description} />, slot)}
      <div className="fo-page-actions">
        {status ? <span className="fo-page-status">{status}</span> : null}
        {actions}
      </div>
      {toolbar ? <div className="fo-page-toolbar">{toolbar}</div> : null}
    </>
  );
}
