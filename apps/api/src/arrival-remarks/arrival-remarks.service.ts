import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ReceptionHandoverShift, type ArrivalRemark } from '@prisma/client';
import { hotelTodayIso, RECEPTION_HANDOVER_SHIFTS, type ArrivalRemarksStatusDto } from '@housekeeping/shared';
import { AiError, ClaudeService } from '../ai/claude.service';
import { SecretCipherService } from '../common/crypto/secret-cipher.service';
import { PrismaService } from '../prisma/prisma.service';
import { decryptSensitivePayload } from '../reservations/reservation-sensitive';
import {
  buildRemarksPrompt,
  rawRemarkNote,
  readRemarksAnswer,
  REMARKS_AI_BATCH,
  REMARKS_AI_MAX_ATTEMPTS,
  REMARKS_AI_SCHEMA,
  REMARKS_AI_SYSTEM,
  type RemarkAiAnswer,
  type RemarkText,
} from './arrival-remarks-ai';
import { filterRemarks, type RemarkFilterInput } from './remark-filter';
import { buildNoteAddition, buildNoteBody, type NoteEntry, type RemarkKind } from './remark-note';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** Rows are only needed while the arrival check can still run for that day. */
const KEEP_DAYS = 14;
/** Lost/declined, no-show, cancelled: such reservations are on EMMA's arrivals list too. */
const NOT_COMING = new Set(['04', '05', '06']);

export type ReservationRemarks = RemarkFilterInput & {
  hotelId: string;
  reservationId: string;
  /** YYYY-MM-DD */
  arrivalDate: string;
  /** Reservations.Status in EMMA. */
  emmaStatus: string | null;
  createdByUserId: string;
};

type Found = { kind: RemarkKind; noteKey: string; detail: string | null; text: RemarkText | null };

type WaitingText = { noteKey: string; arrivalDate: string; text: RemarkText; attempts: number };

/**
 * Brings the EMMA remarks of the arrivals into the handover of the arrival day. The arrival
 * check hands over every reservation it reads (record). Fixed agency sentences are entered
 * at once, texts written by people wait for Claude (evaluateWaiting, every minute).
 */
@Injectable()
export class ArrivalRemarksService {
  private readonly log = new Logger(ArrivalRemarksService.name);
  /** Notes are written one after the other: the run and the AI may want the same one. */
  private queue: Promise<unknown> = Promise.resolve();
  private evaluating = false;
  private pausedUntil = 0;
  private aiProblem = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SecretCipherService,
    private readonly claude: ClaudeService,
  ) {}

  /** Never throws: remarks must not stop the arrival check. */
  async record(source: ReservationRemarks): Promise<void> {
    try {
      await this.inQueue(() => this.store(source));
    } catch (e) {
      this.log.warn(`Bemerkungen ${source.reservationId}: ${(e as Error).message}`);
    }
  }

  async status(): Promise<ArrivalRemarksStatusDto> {
    const waiting = await this.prisma.arrivalRemark.findMany({
      where: this.waitingWhere(),
      distinct: ['noteKey'],
      select: { noteKey: true },
    });
    if (!waiting.length) return { waiting: 0, problem: null };
    if (!(await this.claude.isConfigured('arrivalRemarks'))) return { waiting: waiting.length, problem: 'NO_KEY' };
    return { waiting: waiting.length, problem: this.aiProblem ? 'AI_ERROR' : null };
  }

  /** Lets Claude read the waiting texts; without a key they simply wait. */
  async evaluateWaiting(now = Date.now()): Promise<void> {
    if (this.evaluating || now < this.pausedUntil) return;
    this.evaluating = true;
    try {
      const waiting = await this.waitingTexts();
      if (!waiting.length || !(await this.claude.isConfigured('arrivalRemarks'))) return;
      // A text that spoilt an answer is asked alone, so it cannot spoil the others again.
      const batches: WaitingText[][] = waiting.filter((w) => w.attempts > 0).map((w) => [w]);
      const fresh = waiting.filter((w) => w.attempts === 0);
      for (let i = 0; i < fresh.length; i += REMARKS_AI_BATCH) batches.push(fresh.slice(i, i + REMARKS_AI_BATCH));
      for (const batch of batches) await this.evaluate(batch);
      this.aiProblem = false;
    } catch (e) {
      this.aiProblem = true;
      const keyProblem = e instanceof AiError && (e.kind === 'auth' || e.kind === 'not_configured');
      const wait = keyProblem ? 10 * MINUTE_MS : 5 * MINUTE_MS;
      this.pausedUntil = now + Math.max(wait, e instanceof AiError ? (e.retryAfterMs ?? 0) : 0);
      this.log.warn(`Bemerkungen-KI pausiert: ${(e as Error).message}`);
    } finally {
      this.evaluating = false;
    }
  }

  async cleanUp(): Promise<void> {
    await this.prisma.arrivalRemark.deleteMany({
      where: { arrivalDate: { lt: new Date(dateOnly(hotelTodayIso()).getTime() - KEEP_DAYS * DAY_MS) } },
    });
  }

  // ---------------------------------------------------------------- recording

  private async store(source: ReservationRemarks): Promise<void> {
    const { hotelId, reservationId, arrivalDate, createdByUserId } = source;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(arrivalDate)) return;

    const found = NOT_COMING.has(source.emmaStatus ?? '') ? [] : this.find(source);
    const existing = await this.prisma.arrivalRemark.findMany({ where: { hotelId, reservationId } });
    const touched = new Set<string>();

    for (const row of existing) {
      if (found.some((f) => f.kind === row.kind)) continue;
      await this.prisma.arrivalRemark.delete({ where: { id: row.id } });
      touched.add(row.noteKey);
    }
    for (const { kind, noteKey, detail, text } of found) {
      const row = existing.find((r) => r.kind === kind);
      // Unchanged since the last run. For TEXT the key holds the text; detail comes from the AI.
      if (row?.noteKey === noteKey && (kind === 'TEXT' || row.detail === detail)) continue;

      let state: Pick<ArrivalRemark, 'status' | 'detail' | 'textEnc'> = { status: 'READY', detail, textEnc: null };
      if (text) {
        const read = await this.prisma.arrivalRemark.findFirst({
          where: { noteKey, status: { in: ['READY', 'DONE', 'IGNORED'] }, NOT: { reservationId } },
          select: { status: true, detail: true, shiftNoteId: true },
        });
        // A group has the same note on every room: Claude reads it once. A note someone deleted
        // does not come back with the next room.
        if (read) {
          const unwanted = read.status === 'IGNORED' || (read.status === 'DONE' && !read.shiftNoteId);
          state = { status: unwanted ? 'IGNORED' : 'READY', detail: read.detail, textEnc: null };
        }
        else state = { status: 'WAITING', detail: null, textEnc: this.cipher.encrypt(JSON.stringify(text)) };
      }
      const data = { ...state, noteKey, arrivalDate: dateOnly(arrivalDate), attempts: 0, shiftNoteId: null, createdByUserId };
      await this.prisma.arrivalRemark.upsert({
        where: { hotelId_reservationId_kind: { hotelId, reservationId, kind } },
        create: { hotelId, reservationId, kind, ...data },
        update: data,
      });
      touched.add(noteKey);
      if (row) touched.add(row.noteKey);
    }
    for (const noteKey of touched) await this.writeNote(noteKey);
  }

  private find(source: ReservationRemarks): Found[] {
    const f = filterRemarks(source);
    const day = `${source.hotelId}|${source.arrivalDate}`;
    const found: Found[] = [];
    if (f.lateArrival) found.push({ kind: 'LATE', noteKey: `${day}|LATE`, detail: f.lateArrival, text: null });
    if (f.roomsTogether) found.push({ kind: 'TOGETHER', noteKey: `${day}|TOGETHER`, detail: null, text: null });
    if (f.earlyCheckIn) found.push({ kind: 'EARLY', noteKey: `${day}|EARLY`, detail: null, text: null });
    if (f.guestText || f.hotelText) {
      const text: RemarkText = { guest: f.guestText, hotel: f.hotelText };
      const hash = createHash('sha256').update(JSON.stringify([text.guest, text.hotel])).digest('hex').slice(0, 24);
      found.push({ kind: 'TEXT', noteKey: `${day}|TEXT|${hash}`, detail: null, text });
    }
    return found;
  }

  // ---------------------------------------------------------------- AI

  private waitingWhere() {
    // Yesterday too: the night shift works past midnight.
    return { status: 'WAITING', arrivalDate: { gte: new Date(dateOnly(hotelTodayIso()).getTime() - DAY_MS) } };
  }

  private async waitingTexts(): Promise<WaitingText[]> {
    const rows = await this.prisma.arrivalRemark.findMany({
      where: this.waitingWhere(),
      distinct: ['noteKey'],
      orderBy: [{ arrivalDate: 'asc' }, { createdAt: 'asc' }],
    });
    const out: WaitingText[] = [];
    for (const row of rows) {
      const text = this.readText(row.textEnc);
      if (text) out.push({ noteKey: row.noteKey, arrivalDate: isoDate(row.arrivalDate), text, attempts: row.attempts });
      else this.log.warn(`Bemerkung ${row.reservationId}: gespeicherter Text nicht lesbar`);
    }
    return out;
  }

  private readText(textEnc: string | null): RemarkText | null {
    try {
      const plain = textEnc ? this.cipher.decrypt(textEnc) : null;
      return plain ? (JSON.parse(plain) as RemarkText) : null;
    } catch {
      return null;
    }
  }

  private async evaluate(batch: WaitingText[]): Promise<void> {
    const { user, restore } = buildRemarksPrompt(
      batch.map((w, i) => ({ id: `b${i + 1}`, arrivalDate: w.arrivalDate, guest: w.text.guest, hotel: w.text.hotel })),
    );
    let answers = new Map<string, RemarkAiAnswer>();
    try {
      const { data } = await this.claude.json('arrivalRemarks', {
        system: REMARKS_AI_SYSTEM,
        user,
        schema: REMARKS_AI_SCHEMA as unknown as Record<string, unknown>,
        maxTokens: 6000,
        effort: 'low',
        thinking: false,
      });
      answers = readRemarksAnswer(data, restore);
    } catch (e) {
      // Bad answers count against the texts; everything else (key, limit, outage) pauses.
      if (!(e instanceof AiError) || !['refused', 'truncated', 'invalid_output'].includes(e.kind)) throw e;
      this.log.warn(`Bemerkungen-KI ohne brauchbare Antwort (${batch.length} Texte): ${e.message}`);
    }
    for (const [i, w] of batch.entries()) await this.inQueue(() => this.applyAnswer(w, answers.get(`b${i + 1}`)));
  }

  private async applyAnswer(w: WaitingText, answer: RemarkAiAnswer | undefined): Promise<void> {
    const where = { noteKey: w.noteKey, status: 'WAITING' };
    if (!answer && w.attempts + 1 < REMARKS_AI_MAX_ATTEMPTS) {
      await this.prisma.arrivalRemark.updateMany({ where, data: { attempts: { increment: 1 } } });
      return;
    }
    const detail = answer ? answer.note : rawRemarkNote(w.text);
    await this.prisma.arrivalRemark.updateMany({
      where,
      data: { status: detail ? 'READY' : 'IGNORED', detail: detail || null, textEnc: null },
    });
    if (detail) await this.writeNote(w.noteKey);
  }

  // ---------------------------------------------------------------- handover

  /** Brings the handover note of this key in line with its rows. */
  private async writeNote(noteKey: string): Promise<void> {
    const rows = await this.prisma.arrivalRemark.findMany({
      where: {
        noteKey,
        // A finished row without a note: someone deleted the note, so it stays away.
        OR: [{ status: 'READY' }, { status: 'DONE', shiftNoteId: { not: null } }],
      },
      orderBy: { createdAt: 'asc' },
    });
    const note = await this.prisma.shiftNote.findUnique({ where: { sourceKey: noteKey } });
    const untouched = note != null && note.body === note.autoBody;
    const fresh = rows.filter((r) => r.status === 'READY');

    if (!rows.length) {
      if (note && untouched && !note.completedAt) await this.prisma.shiftNote.delete({ where: { id: note.id } });
      return;
    }
    // Someone rewrote the note: their text stays, only new reservations are added below.
    if (note && !untouched && !fresh.length) return;

    const kind = rows[0]!.kind as RemarkKind;
    const names = await this.guestNames(rows);
    const entries = (list: ArrivalRemark[]) =>
      list.map((r): NoteEntry => ({ reservationId: r.reservationId, detail: r.detail, ...names(r) }));

    await this.prisma.$transaction(async (tx) => {
      let noteId = note?.id;
      if (note) {
        const body = untouched ? buildNoteBody(kind, entries(rows)) : `${note.body}\n${buildNoteAddition(kind, entries(fresh))}`;
        await tx.shiftNote.update({
          where: { id: note.id },
          data: {
            body,
            ...(untouched ? { autoBody: body } : {}),
            // Ticked off already, but now there is another reservation to look at.
            ...(fresh.length ? { completedAt: null, completedByUserId: null } : {}),
          },
        });
      } else {
        const body = buildNoteBody(kind, entries(rows));
        const created = await tx.shiftNote.create({
          data: {
            forDate: rows[0]!.arrivalDate,
            shifts: [...RECEPTION_HANDOVER_SHIFTS] as ReceptionHandoverShift[],
            body,
            autoBody: body,
            sourceKey: noteKey,
            createdByUserId: (fresh[0] ?? rows[0]!).createdByUserId,
          },
        });
        noteId = created.id;
      }
      await tx.arrivalRemark.updateMany({
        where: { id: { in: fresh.map((r) => r.id) } },
        data: { status: 'DONE', shiftNoteId: noteId },
      });
    });
  }

  private async guestNames(rows: ArrivalRemark[]) {
    const snapshots = await this.prisma.reservationSnapshot.findMany({
      where: { hotelId: rows[0]!.hotelId, reservationId: { in: rows.map((r) => r.reservationId) } },
      select: { reservationId: true, sensitiveEnc: true },
    });
    const byId = new Map(
      snapshots.map((s) => {
        const sensitive = decryptSensitivePayload(this.cipher, s.sensitiveEnc);
        return [s.reservationId, { guestName: sensitive?.mainGuestName ?? null, bookingFileId: sensitive?.bookingFileId ?? null }];
      }),
    );
    return (r: ArrivalRemark) => byId.get(r.reservationId) ?? { guestName: null, bookingFileId: null };
  }

  private inQueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }
}

function dateOnly(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
