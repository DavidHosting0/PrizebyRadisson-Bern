'use client';

import { useTranslations } from 'next-intl';
import type { Me } from '@/lib/api';
import { resolveChatTitlePrefix, userTitlePrefixLabel } from '@/lib/userTitlePrefix';
import { DuoSettings, DuoSignOut } from '@/components/nav/duotone-icons';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return (parts[0] ?? '?').slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Photo or initials, name and role; the buttons open the profile and sign out. */
export function UserRow({ user, onOpenProfile, onSignOut }: { user: Me; onOpenProfile: () => void; onSignOut: () => void }) {
  const t = useTranslations('common');
  const tProfile = useTranslations('profile');
  const role = userTitlePrefixLabel(resolveChatTitlePrefix(user));
  const profile = tProfile('openProfile');
  return (
    <div className="fo-user">
      <button type="button" className="fo-photo" onClick={onOpenProfile} title={profile} aria-label={profile}>
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img src={user.avatarUrl} alt="" />
        ) : (
          initials(user.name)
        )}
      </button>
      <span title={user.email}>
        {user.name}
        <small>{role || user.email}</small>
      </span>
      <button type="button" className="fo-ghost" onClick={onOpenProfile} title={profile} aria-label={profile}>
        <DuoSettings className="h-5 w-5" />
      </button>
      <button type="button" className="fo-ghost" onClick={onSignOut} title={t('signOut')} aria-label={t('signOut')}>
        <DuoSignOut className="h-5 w-5" />
      </button>
    </div>
  );
}
