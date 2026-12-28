'use client';

import { createContext, useContext, type ComponentType } from 'react';

/**
 * The layouts of the front office, the supervisor and the administration provide this. AppPageChrome
 * then draws PageBar instead of the plain title row, and AppChromeTools draws nothing, because the
 * bar or the phone menu has search, language, theme and notifications itself.
 */
export type PageBarSettings =
  | {
      /** Icon of the page or its area. */
      icon: ComponentType<{ className?: string }>;
      /** Missing in areas without a phone mode. */
      onEnterMobile?: () => void;
    }
  | {
      /** Phone view: element in the header that takes the title (see PhoneShell). */
      phoneTitle: HTMLElement | null;
    };

const Ctx = createContext<PageBarSettings | null>(null);

export const PageBarProvider = Ctx.Provider;

export function usePageBar() {
  return useContext(Ctx);
}
