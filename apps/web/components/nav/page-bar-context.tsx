'use client';

import { createContext, useContext, type ComponentType } from 'react';

/**
 * Areas with the new top bar provide this in their layout (the reception, `/r`, and the phone view
 * of `/r` and `/s`). AppPageChrome then draws PageBar instead of the older title row, and
 * AppChromeTools draws nothing, because the bar or the phone menu has search, language, theme and
 * notifications itself.
 */
export type PageBarSettings =
  | {
      /** Icon of the area the page belongs to. */
      icon: ComponentType<{ className?: string }>;
      onEnterMobile: () => void;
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
