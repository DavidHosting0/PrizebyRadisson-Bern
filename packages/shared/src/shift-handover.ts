import { SUPPORTED_LOCALES, type SupportedLocale } from './locale';
import type { PrintJobDto, PrintProblem } from './print';

export type ReceptionHandoverShift = 'NIGHT' | 'MORNING' | 'LATE';

/** Order within one calendar day: Früh → Spät → Nacht, then next day. */
export const RECEPTION_HANDOVER_SHIFTS: ReceptionHandoverShift[] = ['MORNING', 'LATE', 'NIGHT'];

/** Same names as nav.desk in the website's messages. */
export const SHIFT_HANDOVER_LABELS: Record<SupportedLocale, Record<ReceptionHandoverShift, string>> = {
  de: { MORNING: 'Frühschicht', LATE: 'Spätschicht', NIGHT: 'Nachtschicht' },
  en: { MORNING: 'Morning shift', LATE: 'Late shift', NIGHT: 'Night shift' },
  pt: { MORNING: 'Turno da manhã', LATE: 'Turno da tarde', NIGHT: 'Turno da noite' },
  es: { MORNING: 'Turno de mañana', LATE: 'Turno de tarde', NIGHT: 'Turno de noche' },
  tr: { MORNING: 'Sabah vardiyası', LATE: 'Geç vardiya', NIGHT: 'Gece vardiyası' },
  uk: { MORNING: 'Ранкова зміна', LATE: 'Вечірня зміна', NIGHT: 'Нічна зміна' },
  pl: { MORNING: 'Zmiana poranna', LATE: 'Zmiana popołudniowa', NIGHT: 'Zmiana nocna' },
};

export const SHIFT_HANDOVER_LABELS_DE = SHIFT_HANDOVER_LABELS.de;

const plainName = (name: string) => name.trim().normalize('NFC').toLowerCase();

/** A handover is confirmed by typing the name of the next shift, in any of our languages. */
export function isShiftName(typed: string, shift: ReceptionHandoverShift): boolean {
  return SUPPORTED_LOCALES.some((locale) => plainName(SHIFT_HANDOVER_LABELS[locale][shift]) === plainName(typed));
}

export function nextHandoverShift(shift: ReceptionHandoverShift): ReceptionHandoverShift {
  if (shift === 'MORNING') return 'LATE';
  if (shift === 'LATE') return 'NIGHT';
  return 'MORNING';
}

/** Day advances only after Nachtschicht → Frühschicht. */
export function handoverAdvancesCalendarDay(fromShift: ReceptionHandoverShift): boolean {
  return fromShift === 'NIGHT';
}

export type ShiftHandoverTaskDto = {
  id: string;
  /** In the language of the person who asks. */
  label: string;
  code: string;
  sortOrder: number;
  completed: boolean;
  completedAt: string | null;
  completedBy: { id: string; name: string } | null;
};

/** Something special that happened during the shift. Printed on the handover sheet. */
export type ShiftHandoverNoteDto = {
  id: string;
  /** In the language of the person who asks, as far as it is translated. */
  text: string;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  canDelete: boolean;
};

export const SHIFT_HANDOVER_NOTE_MAX_LENGTH = 1000;

export type ShiftHandoverStateDto = {
  /** Operating calendar day for the active shift (YYYY-MM-DD). Advances only after Nacht → Früh. */
  activeDate: string;
  activeShift: ReceptionHandoverShift;
  activeShiftLabel: string;
  nextShift: ReceptionHandoverShift;
  nextShiftLabel: string;
  /** True when the next handover will roll activeDate to the following day. */
  nextHandoverAdvancesDay: boolean;
  tasks: ShiftHandoverTaskDto[];
  completedCount: number;
  totalCount: number;
  notes: ShiftHandoverNoteDto[];
  lastHandoverAt: string | null;
  lastHandoverBy: { id: string; name: string } | null;
  /** The sheet of the last handover can be printed (again). */
  canPrintSheet: boolean;
};

/** The printed handover sheet: either on its way to the printer, or why it is not. */
export type ShiftHandoverSheetDto = { job: PrintJobDto; problem: null } | { job: null; problem: PrintProblem };

export type ShiftHandoverTemplateTaskDto = {
  id: string;
  label: string;
  code: string;
  sortOrder: number;
};

export type ShiftHandoverTemplateDto = {
  shift: ReceptionHandoverShift;
  tasks: ShiftHandoverTemplateTaskDto[];
};

export type ShiftHandoverHandoverResultDto = {
  fromShift: ReceptionHandoverShift;
  toShift: ReceptionHandoverShift;
  fromDate: string;
  toDate: string;
  incompleteCount: number;
  handedOverAt: string;
  /** Null: the hotel does not print the sheet. */
  sheet: ShiftHandoverSheetDto | null;
};

export type ShiftHandoverLogEntryDto = {
  id: string;
  fromShift: ReceptionHandoverShift;
  toShift: ReceptionHandoverShift;
  fromShiftLabel: string;
  toShiftLabel: string;
  incompleteCount: number;
  handedOverBy: { id: string; name: string };
  createdAt: string;
};

export type PutShiftHandoverTemplatePayload = {
  tasks: Array<{
    id?: string;
    label: string;
    code?: string;
    sortOrder: number;
  }>;
};

export type ShiftHandoverHandoverPayload = {
  confirmShiftName: string;
};

export type ShiftHandoverTaskUpdatePayload = {
  completed: boolean;
};
