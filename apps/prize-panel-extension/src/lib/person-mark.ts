/** Initials and colours of a person without a picture, the same as on the website. */

const COLORS = [
  ['#fecdd3', '#881337'],
  ['#fde68a', '#78350f'],
  ['#a7f3d0', '#064e3b'],
  ['#99f6e4', '#134e4a'],
  ['#bae6fd', '#0c4a6e'],
  ['#c7d2fe', '#312e81'],
  ['#f5d0fe', '#701a75'],
  ['#d9f99d', '#365314'],
] as const;

export function personMark(name: string): { initials: string; background: string; color: string } {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const [background, color] = COLORS[hash % COLORS.length]!;
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = (word = '', count = 1) => Array.from(word).slice(0, count).join('');
  const initials = words.length > 1 ? letters(words[0]) + letters(words[words.length - 1]) : letters(words[0], 2);
  return { initials: initials.toUpperCase() || '?', background, color };
}
