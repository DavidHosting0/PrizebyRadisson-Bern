import type { DirectMessageDto } from '@housekeeping/shared';
import { isDirectMedia } from '@/lib/direct-chats';

export type DraftFile = {
  id: string;
  file: File;
  /** Local picture of a photo or video, `null` for other files. */
  preview: string | null;
};

export type Draft = {
  text: string;
  files: DraftFile[];
  replyTo: DirectMessageDto | null;
};

export const EMPTY_DRAFT: Draft = { text: '', files: [], replyTo: null };

let next = 0;

export function draftFile(file: File): DraftFile {
  return { id: `f${next++}`, file, preview: isDirectMedia(file) ? URL.createObjectURL(file) : null };
}

/** Begun messages by person, until the page is loaded again. */
export const drafts = new Map<string, Draft>();
