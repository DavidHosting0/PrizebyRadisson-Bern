import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReceptionHandoverShift } from '@prisma/client';
import {
  handoverAdvancesCalendarDay,
  isShiftName,
  nextHandoverShift,
  RECEPTION_HANDOVER_SHIFTS,
  resolveLocale,
  SHIFT_HANDOVER_LABELS,
  type ReceptionHandoverShift as ShiftType,
  type ShiftHandoverHandoverResultDto,
  type ShiftHandoverStateDto,
  type SupportedLocale,
} from '@housekeeping/shared';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { userPublicSelect } from '../common/user-public.select';
import { PrismaService } from '../prisma/prisma.service';
import { PutShiftHandoverTemplateDto } from './dto/put-shift-handover-template.dto';
import { ShiftHandoverHandoverDto } from './dto/shift-handover-handover.dto';
import { type HandedOverTask, HandoverSheetService } from './handover-sheet.service';
import { HANDOVER_MESSAGES } from './shift-handover-texts';
import { HandoverNotesService, mayDeleteNote, noteText } from './handover-notes.service';
import { TaskLabelsService } from './task-labels.service';

type CompletionEntry = {
  completed: boolean;
  completedByUserId?: string;
  completedAt?: string;
};

type CompletionsMap = Record<string, CompletionEntry>;

function parseShiftParam(raw: string): ReceptionHandoverShift {
  const upper = raw.toUpperCase();
  if (!RECEPTION_HANDOVER_SHIFTS.includes(upper as ShiftType)) {
    throw new BadRequestException(`Invalid shift: ${raw}`);
  }
  return upper as ReceptionHandoverShift;
}

function shiftLabel(shift: ReceptionHandoverShift, locale: SupportedLocale): string {
  return SHIFT_HANDOVER_LABELS[locale][shift];
}

/** Website and extension show the app in the language of the person's profile. */
function localeOf(user: AuthenticatedUser): SupportedLocale {
  return resolveLocale(user.preferredLocale);
}

function slugifyCode(label: string): string {
  const base = label
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return base || `task_${Date.now()}`;
}

/** Local calendar day as UTC midnight (DATE column). */
function calendarDateOnly(d = new Date()): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addCalendarDays(d: Date, days: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days));
}

/** Extensions up to 1.1.48 only let a shift hand over once this many mandatory tasks are done. */
const NOTHING_MANDATORY = { essentialCompletedCount: 0, essentialTotalCount: 0 };

@Injectable()
export class ShiftHandoverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly labels: TaskLabelsService,
    private readonly notes: HandoverNotesService,
    private readonly sheet: HandoverSheetService,
  ) {}

  private async ensureState() {
    return this.prisma.shiftHandoverState.upsert({
      where: { id: 'singleton' },
      create: {
        id: 'singleton',
        activeShift: ReceptionHandoverShift.MORNING,
        activeDate: calendarDateOnly(),
        completions: {},
      },
      update: {},
    });
  }

  private parseCompletions(raw: unknown): CompletionsMap {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return raw as CompletionsMap;
  }

  private async loadUsersById(ids: string[]) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return new Map<string, { id: string; name: string }>();
    const rows = await this.prisma.user.findMany({
      where: { id: { in: unique } },
      select: userPublicSelect,
    });
    return new Map(rows.map((u) => [u.id, u]));
  }

  private async buildStateDto(user: AuthenticatedUser): Promise<ShiftHandoverStateDto> {
    const locale = localeOf(user);
    const state = await this.ensureState();
    const completions = this.parseCompletions(state.completions);

    const [templateTasks, notes] = await Promise.all([
      this.prisma.shiftHandoverTemplateTask.findMany({ where: { shift: state.activeShift }, orderBy: { sortOrder: 'asc' } }),
      this.notes.ofRunningShift(),
    ]);

    const userIds = [
      ...notes.map((note) => note.createdByUserId),
      ...Object.values(completions)
        .map((c) => c.completedByUserId)
        .filter((id): id is string => !!id),
      ...(state.lastHandoverByUserId ? [state.lastHandoverByUserId] : []),
    ];
    const [users, labels, printed] = await Promise.all([
      this.loadUsersById(userIds),
      this.labels.inLanguage(templateTasks.map((t) => t.label), locale),
      this.sheet.isPrintedHere(),
    ]);

    const tasks = templateTasks.map((t) => {
      const entry = completions[t.id];
      const completed = !!entry?.completed;
      const completedById = entry?.completedByUserId;
      return {
        id: t.id,
        label: labels.get(t.label) ?? t.label,
        code: t.code,
        sortOrder: t.sortOrder,
        completed,
        completedAt: entry?.completedAt ?? null,
        completedBy: completedById ? users.get(completedById) ?? null : null,
      };
    });

    const completedCount = tasks.filter((t) => t.completed).length;
    const activeShift = state.activeShift as ShiftType;
    const nextShift = nextHandoverShift(activeShift);

    return {
      activeDate: formatDateOnly(state.activeDate),
      activeShift,
      activeShiftLabel: shiftLabel(activeShift, locale),
      nextShift,
      nextShiftLabel: shiftLabel(nextShift, locale),
      nextHandoverAdvancesDay: handoverAdvancesCalendarDay(activeShift),
      tasks,
      completedCount,
      totalCount: tasks.length,
      notes: notes.map((note) => ({
        id: note.id,
        text: noteText(note, locale),
        createdAt: note.createdAt.toISOString(),
        createdBy: users.get(note.createdByUserId) ?? null,
        canDelete: mayDeleteNote(note, user),
      })),
      ...NOTHING_MANDATORY,
      lastHandoverAt: state.lastHandoverAt?.toISOString() ?? null,
      lastHandoverBy: state.lastHandoverByUserId
        ? users.get(state.lastHandoverByUserId) ?? null
        : null,
      canPrintSheet: printed && state.lastHandoverAt != null,
    };
  }

  async getState(user: AuthenticatedUser) {
    return this.buildStateDto(user);
  }

  async updateTask(taskId: string, completed: boolean, user: AuthenticatedUser) {
    const state = await this.ensureState();
    const task = await this.prisma.shiftHandoverTemplateTask.findUnique({
      where: { id: taskId },
    });
    if (!task || task.shift !== state.activeShift) {
      throw new NotFoundException(HANDOVER_MESSAGES[localeOf(user)].listChanged);
    }

    const completions = this.parseCompletions(state.completions);
    if (completed) {
      completions[taskId] = {
        completed: true,
        completedByUserId: user.id,
        completedAt: new Date().toISOString(),
      };
    } else {
      delete completions[taskId];
    }

    await this.prisma.shiftHandoverState.update({
      where: { id: 'singleton' },
      data: { completions },
    });

    return this.buildStateDto(user);
  }

  async addNote(body: string, user: AuthenticatedUser) {
    await this.notes.add(body, user);
    return this.buildStateDto(user);
  }

  async removeNote(noteId: string, user: AuthenticatedUser) {
    await this.notes.remove(noteId, user, HANDOVER_MESSAGES[localeOf(user)].listChanged);
    return this.buildStateDto(user);
  }

  async handover(dto: ShiftHandoverHandoverDto, user: AuthenticatedUser): Promise<ShiftHandoverHandoverResultDto> {
    const locale = localeOf(user);
    const messages = HANDOVER_MESSAGES[locale];
    const state = await this.ensureState();
    const activeShift = state.activeShift as ShiftType;
    const nextShift = nextHandoverShift(activeShift);

    if (!isShiftName(dto.confirmShiftName, nextShift)) {
      throw new BadRequestException(messages.wrongName(shiftLabel(nextShift, locale)));
    }

    const templateTasks = await this.prisma.shiftHandoverTemplateTask.findMany({
      where: { shift: state.activeShift },
      orderBy: { sortOrder: 'asc' },
    });
    const completions = this.parseCompletions(state.completions);

    const snapshot: HandedOverTask[] = templateTasks.map((t) => {
      const entry = completions[t.id];
      return {
        id: t.id,
        label: t.label,
        code: t.code,
        sortOrder: t.sortOrder,
        completed: !!entry?.completed,
        completedAt: entry?.completedAt ?? null,
        completedByUserId: entry?.completedByUserId ?? null,
      };
    });

    const incompleteCount = snapshot.filter((t) => !t.completed).length;
    const now = new Date();
    const fromDate = state.activeDate;
    const toDate = handoverAdvancesCalendarDay(activeShift)
      ? addCalendarDays(fromDate, 1)
      : fromDate;

    const log = await this.prisma.$transaction(async (tx) => {
      // Only one of two people who confirm at the same moment hands over: one entry, one sheet.
      const { count } = await tx.shiftHandoverState.updateMany({
        where: { id: 'singleton', activeShift, activeDate: fromDate },
        data: {
          activeShift: nextShift,
          activeDate: toDate,
          completions: {},
          lastHandoverAt: now,
          lastHandoverByUserId: user.id,
        },
      });
      if (!count) throw new ConflictException(messages.listChanged);
      const handover = await tx.shiftHandoverLog.create({
        data: { fromShift: activeShift, toShift: nextShift, forDate: fromDate, handedOverByUserId: user.id, incompleteCount, snapshot, createdAt: now },
      });
      await tx.shiftHandoverNote.updateMany({ where: { handoverId: null }, data: { handoverId: handover.id } });
      return handover;
    });
    const sheet = await this.sheet.print(log, user.id);

    return {
      fromShift: activeShift,
      toShift: nextShift,
      fromDate: formatDateOnly(fromDate),
      toDate: formatDateOnly(toDate),
      incompleteCount,
      handedOverAt: now.toISOString(),
      sheet,
    };
  }

  async listTemplates() {
    const tasks = await this.prisma.shiftHandoverTemplateTask.findMany({
      orderBy: [{ shift: 'asc' }, { sortOrder: 'asc' }],
    });

    return RECEPTION_HANDOVER_SHIFTS.map((shift) => ({
      shift,
      tasks: tasks
        .filter((t) => t.shift === shift)
        .map((t) => ({
          id: t.id,
          label: t.label,
          code: t.code,
          sortOrder: t.sortOrder,
        })),
    }));
  }

  async putTemplate(shiftParam: string, dto: PutShiftHandoverTemplateDto) {
    const shift = parseShiftParam(shiftParam);

    const normalized = dto.tasks.map((t, i) => {
      const code = (t.code ?? slugifyCode(t.label)).toLowerCase();
      return { ...t, code, sortOrder: i };
    });

    const codes = normalized.map((t) => t.code);
    if (new Set(codes).size !== codes.length) {
      throw new BadRequestException('Duplicate task codes in request');
    }

    const existing = await this.prisma.shiftHandoverTemplateTask.findMany({
      where: { shift },
    });
    const existingById = new Map(existing.map((t) => [t.id, t]));
    const keepIds = new Set<string>();

    await this.prisma.$transaction(async (tx) => {
      for (const t of normalized) {
        if (t.id && existingById.has(t.id)) {
          keepIds.add(t.id);
          await tx.shiftHandoverTemplateTask.update({
            where: { id: t.id },
            data: {
              label: t.label,
              code: t.code,
              sortOrder: t.sortOrder,
            },
          });
        } else {
          const created = await tx.shiftHandoverTemplateTask.create({
            data: {
              shift,
              label: t.label,
              code: t.code,
              sortOrder: t.sortOrder,
            },
          });
          keepIds.add(created.id);
        }
      }

      const toDelete = existing.filter((t) => !keepIds.has(t.id));
      if (toDelete.length) {
        await tx.shiftHandoverTemplateTask.deleteMany({
          where: { id: { in: toDelete.map((t) => t.id) } },
        });
      }
    });

    const tasks = await this.prisma.shiftHandoverTemplateTask.findMany({
      where: { shift },
      orderBy: { sortOrder: 'asc' },
    });
    this.labels.prepare(tasks.map((t) => t.label));

    return {
      shift,
      tasks: tasks.map((t) => ({
        id: t.id,
        label: t.label,
        code: t.code,
        sortOrder: t.sortOrder,
      })),
    };
  }

  async listLog(user: AuthenticatedUser, limit = 20) {
    const rows = await this.prisma.shiftHandoverLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 50),
    });

    const userIds = rows.map((r) => r.handedOverByUserId);
    const users = await this.loadUsersById(userIds);

    return rows.map((r) => ({
      id: r.id,
      fromShift: r.fromShift as ShiftType,
      toShift: r.toShift as ShiftType,
      fromShiftLabel: shiftLabel(r.fromShift, localeOf(user)),
      toShiftLabel: shiftLabel(r.toShift, localeOf(user)),
      incompleteCount: r.incompleteCount,
      handedOverBy: users.get(r.handedOverByUserId) ?? {
        id: r.handedOverByUserId,
        name: 'Unknown',
      },
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
