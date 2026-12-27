'use client';

import { createContext, useContext, type ComponentType } from 'react';

/**
 * Areas with the new top bar provide this in their layout (so far the reception, `/r`).
 * AppPageChrome then draws PageBar instead of the older title row, and AppChromeTools draws
 * nothing, because PageBar has search, language, theme and notifications itself.
 */
export type PageBarSettings = {
  /** Icon of the area the page belongs to. */
  icon: ComponentType<{ className?: string }>;
  onEnterMobile: () => void;
};

const Ctx = createContext<PageBarSettings | null>(null);

export const PageBarProvider = Ctx.Provider;

export function usePageBar() {
  return useContext(Ctx);
}
