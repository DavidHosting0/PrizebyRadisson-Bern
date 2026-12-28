import { BadRequestException } from '@nestjs/common';

export function normalizeEmoji(raw: string): string {
  const emoji = raw.trim();
  if (!emoji || emoji.length > 32) {
    throw new BadRequestException('Invalid emoji');
  }
  // Block obvious non-emoji payloads (urls, long ascii words).
  if (/https?:\/\//i.test(emoji) || /^[a-zA-Z0-9_\-.]{3,}$/.test(emoji)) {
    throw new BadRequestException('Invalid emoji');
  }
  return emoji;
}
