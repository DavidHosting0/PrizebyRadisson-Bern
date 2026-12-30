import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { SupportedLocale } from '@housekeeping/shared';
import { type ShiftHandoverNote, UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { PrismaService } from '../prisma/prisma.service';
import { type TranslateOptions, TranslationService } from '../translation/translation.service';

type Texts = Partial<Record<SupportedLocale, string>>;

/** What a note says in one language; without a translation as it was typed. */
export function noteText(note: Pick<ShiftHandoverNote, 'body' | 'texts'>, locale: SupportedLocale): string {
  return (note.texts as Texts)[locale] ?? note.body;
}

export function mayDeleteNote(note: Pick<ShiftHandoverNote, 'createdByUserId'>, user: AuthenticatedUser): boolean {
  return note.createdByUserId === user.id || user.role === UserRole.ADMIN;
}

/** Notes on special events of a shift. After the handover they belong to it and cannot be changed. */
@Injectable()
export class HandoverNotesService {
  private readonly log = new Logger(HandoverNotesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly translation: TranslationService,
  ) {}

  ofRunningShift(): Promise<ShiftHandoverNote[]> {
    return this.prisma.shiftHandoverNote.findMany({ where: { handoverId: null }, orderBy: { createdAt: 'asc' } });
  }

  async add(body: string, user: AuthenticatedUser): Promise<void> {
    const note = await this.prisma.shiftHandoverNote.create({ data: { body, createdByUserId: user.id } });
    void this.translate(note);
  }

  /** `gone` is what the person reads when the note was handed over or deleted in the meantime. */
  async remove(id: string, user: AuthenticatedUser, gone: string): Promise<void> {
    const note = await this.prisma.shiftHandoverNote.findUnique({ where: { id } });
    if (!note || !mayDeleteNote(note, user)) throw new NotFoundException(gone);
    const { count } = await this.prisma.shiftHandoverNote.deleteMany({ where: { id, handoverId: null } });
    if (!count) throw new NotFoundException(gone);
  }

  /** In English for the printed sheet; asks once more for what is not translated yet. */
  async inEnglish(handoverId: string): Promise<{ text: string; userId: string; at: Date }[]> {
    const notes = await this.prisma.shiftHandoverNote.findMany({ where: { handoverId }, orderBy: { createdAt: 'asc' } });
    return Promise.all(
      notes.map(async (note) => ({
        text: (note.texts as Texts).en ?? (await this.translate(note, { only: ['en'], once: true })).en ?? note.body,
        userId: note.createdByUserId,
        at: note.createdAt,
      })),
    );
  }

  /** Never rejects: without a translation people see the note as typed. */
  private async translate(note: ShiftHandoverNote, options?: TranslateOptions): Promise<Texts> {
    try {
      const { sourceLocale, byLocale } = await this.translation.translateChatBodyToAllLocales(note.body, options);
      const texts: Texts = { ...(sourceLocale && { [sourceLocale]: note.body }), ...Object.fromEntries(byLocale) };
      // Gone when the note was deleted in the meantime.
      await this.prisma.shiftHandoverNote.updateMany({ where: { id: note.id }, data: { texts: { ...(note.texts as Texts), ...texts } } });
      return texts;
    } catch (error) {
      this.log.warn(`Handover note not translated: ${error instanceof Error ? error.message : String(error)}`);
      return {};
    }
  }
}
