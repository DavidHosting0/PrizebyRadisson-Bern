import { useEffect, useState } from 'react';

/**
 * Whether the panel is really in front of the person: the page is visible and the panel is not
 * folded away. The fold is measured, because the stored state is the same for all pages and
 * says nothing about this one.
 */
export function usePanelSeen(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  const [unfolded, setUnfolded] = useState(false);

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === 'visible');
    const observer = new IntersectionObserver(
      (entries) => setUnfolded((entries[entries.length - 1]?.intersectionRatio ?? 0) > 0.4),
      { threshold: [0, 0.5] },
    );
    observer.observe(document.documentElement);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return visible && unfolded;
}
