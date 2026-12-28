import type { Me } from '@/lib/api';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return (parts[0] ?? '?').slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Photo of the signed-in person, or the initials; the frame around it sets size and corners. */
export function UserPhoto({ user, url = user.avatarUrl }: { user: Me; url?: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
  return url ? <img src={url} alt="" /> : <>{initials(user.name)}</>;
}
