/** Colours of the circle with a person's initials, on the website and in a push. */
export const AVATAR_COLORS = [
  { background: '#fecdd3', color: '#881337' },
  { background: '#fde68a', color: '#78350f' },
  { background: '#a7f3d0', color: '#064e3b' },
  { background: '#99f6e4', color: '#134e4a' },
  { background: '#bae6fd', color: '#0c4a6e' },
  { background: '#c7d2fe', color: '#312e81' },
  { background: '#f5d0fe', color: '#701a75' },
  { background: '#d9f99d', color: '#365314' },
] as const;

/** Index into `AVATAR_COLORS`: the same person always has the same colour. */
export function avatarColorIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return hash % AVATAR_COLORS.length;
}

export function avatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
