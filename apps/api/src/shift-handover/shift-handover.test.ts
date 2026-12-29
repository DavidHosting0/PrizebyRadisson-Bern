import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isShiftName, SHIFT_HANDOVER_LABELS, SHIFT_HANDOVER_NOTE_MAX_LENGTH, SUPPORTED_LOCALES } from '@housekeeping/shared';
import { SHIFT_TASKS } from '../../prisma/seed-shift-handover';
import { PrinterUnavailableException } from '../print/print-jobs.service';
import { type HandoverSheet, handoverConfirmation, renderHandoverSheetPdf, signatureRows } from './handover-sheet-pdf';
import { HandoverNotesService } from './handover-notes.service';
import { HandoverSheetService } from './handover-sheet.service';
import { ShiftHandoverService } from './shift-handover.service';
import { STANDARD_TASK_TEXTS } from './task-label-texts';
import { TaskLabelsService } from './task-labels.service';

type Row = Record<string, unknown>;

const pagesOf = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length;
const nextTick = () => new Promise((resolve) => setTimeout(resolve, 5));

function labelsWithAi(answer: (tasks: { id: number; text: string }[]) => unknown) {
  const rows: Row[] = [];
  const calls: { id: number; text: string }[][] = [];
  const ai = { configured: true };
  const prisma = {
    shiftHandoverTaskText: {
      findMany: async ({ where }: { where: { label: { in: string[] } } }) => rows.filter((row) => where.label.in.includes(row.label as string)),
      upsert: async ({ create }: { create: Row }) => rows.push(create),
    },
  };
  const claude = {
    isConfigured: async () => ai.configured,
    json: async (_module: string, { user }: { user: string }) => {
      calls.push(JSON.parse(user));
      return { data: await answer(JSON.parse(user)) };
    },
  };
  return { labels: new TaskLabelsService(prisma as never, claude as never), calls, rows, ai };
}

const translated = (tasks: { id: number; text: string }[]) => ({
  tasks: tasks.map(({ id, text }) => ({ id, writtenIn: 'de', ...Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l, `${l}: ${text}`])) })),
});

describe('names of tasks and shifts', () => {
  it('knows every standard task in every language', () => {
    for (const { label } of Object.values(SHIFT_TASKS).flat()) {
      for (const locale of SUPPORTED_LOCALES) {
        if (locale !== 'de') assert.ok(STANDARD_TASK_TEXTS[label]?.[locale], `${label} (${locale})`);
      }
    }
  });

  it('accepts the name of the next shift in any language, but only of that shift', () => {
    assert.ok(isShiftName(' spätschicht ', 'LATE'));
    assert.ok(isShiftName('Late shift', 'LATE'));
    assert.ok(isShiftName('НІЧНА ЗМІНА', 'NIGHT'));
    assert.ok(!isShiftName('Night shift', 'LATE'));
    assert.ok(!isShiftName('', 'LATE'));
  });

  it('shows standard tasks without asking the AI', async () => {
    const { labels, calls } = labelsWithAi(translated);
    assert.equal((await labels.inLanguage(['E-Mails beantworten'], 'en')).get('E-Mails beantworten'), 'Answer the e-mails');
    assert.equal((await labels.inLanguage(['E-Mails beantworten'], 'de')).get('E-Mails beantworten'), 'E-Mails beantworten');
    assert.equal(calls.length, 0);
  });

  it("translates an admin's own task once and keeps it as typed in its own language", async () => {
    const { labels, calls } = labelsWithAi(translated);
    const own = 'Weihnachtsbaum giessen';
    assert.equal((await labels.inLanguage([own], 'en')).get(own), own);
    await nextTick();
    assert.equal((await labels.inLanguage([own], 'en')).get(own), `en: ${own}`);
    assert.equal((await labels.inLanguage([own], 'de')).get(own), own);
    assert.equal(calls.length, 1);
  });

  it('waits for the translation when it is needed on paper', async () => {
    const { labels } = labelsWithAi(async (tasks) => {
      await nextTick();
      return translated(tasks);
    });
    assert.equal((await labels.inLanguageNow(['Neu'], 'en')).get('Neu'), 'en: Neu');
    const slow = labelsWithAi(() => new Promise(() => {}));
    assert.equal((await slow.labels.inLanguageNow(['Neu'], 'en', 10)).get('Neu'), 'Neu');
  });

  it('does not ask again and again when the AI fails or answers only half', async () => {
    const failing = labelsWithAi(() => Promise.reject(new Error('busy')));
    const half = labelsWithAi((tasks) => ({ tasks: [{ ...translated(tasks).tasks[0], pl: '' }] }));
    for (const { labels, calls, rows } of [failing, half]) {
      for (let i = 0; i < 3; i++) assert.equal((await labels.inLanguageNow(['Neu'], 'en')).get('Neu'), 'Neu');
      assert.equal(calls.length, 1);
      assert.equal(rows.length, 0);
    }
    const none = labelsWithAi(translated);
    none.ai.configured = false;
    assert.equal((await none.labels.inLanguageNow(['Neu'], 'en')).get('Neu'), 'Neu');
    assert.equal(none.calls.length, 0);
  });
});

describe('handover sheet', () => {
  const sheet = (count: number): HandoverSheet => ({
    forDate: '2026-12-27',
    fromShift: 'NIGHT',
    toShift: 'MORNING',
    handedOverBy: 'Юлія Шевченко',
    handedOverAt: new Date('2026-12-28T06:02:00Z'),
    signedBy: ['Юлія Шевченко'],
    tasks: Array.from({ length: count }, (_, i) => ({
      label: i === 1 ? 'A very long task that needs more than one line. '.repeat(6) : `Task ${i + 1}`,
      completed: i % 4 !== 0,
      completedBy: i % 4 ? 'Nina Graf' : null,
      completedAt: i % 4 ? new Date('2026-12-28T01:15:00Z') : null,
    })),
    notes: [],
  });
  const note = (text: string) => ({ text, writtenBy: 'Nina Graf', writtenAt: new Date('2026-12-28T02:40:00Z') });

  it('fits on one page for a normal shift and continues on the next for a long list', async () => {
    assert.equal(pagesOf(await renderHandoverSheetPdf(sheet(0))), 1);
    assert.equal(pagesOf(await renderHandoverSheetPdf(sheet(11))), 1);
    assert.equal(pagesOf(await renderHandoverSheetPdf(sheet(45))), 2);
  });

  it("fits every shift's own checklist, two notes and up to three signatures on one page", async () => {
    for (const [shift, tasks] of Object.entries(SHIFT_TASKS)) {
      for (const completed of [true, false]) {
        const list = tasks.map(({ label }) => ({
          label: STANDARD_TASK_TEXTS[label].en,
          completed,
          completedBy: completed ? 'Nina Graf' : null,
          completedAt: completed ? new Date('2026-12-28T05:00:00Z') : null,
        }));
        const notes = [note('Fire alarm in room 214 at 03:20, false alarm. The fire brigade was here.'), note('Lift 2 is out of order.')];
        for (const signedBy of [1, 2, 3].map((people) => Array<string>(people).fill('Nina Graf'))) {
          const pdf = await renderHandoverSheetPdf({ ...sheet(0), tasks: list, notes, signedBy });
          assert.equal(pagesOf(pdf), 1, `${shift}, done: ${completed}, people: ${signedBy.length}`);
        }
      }
    }
  });

  it('continues on the next page for many or long notes', async () => {
    const long = note('Water in the corridor of the third floor. '.repeat(24).slice(0, SHIFT_HANDOVER_NOTE_MAX_LENGTH));
    assert.equal(pagesOf(await renderHandoverSheetPdf({ ...sheet(21), notes: [long] })), 2);
    assert.equal(pagesOf(await renderHandoverSheetPdf({ ...sheet(21), notes: [long, long, long, long] })), 3);
    assert.equal(pagesOf(await renderHandoverSheetPdf({ ...sheet(0), notes: [note('One line')] })), 1);
    // Every line of the note is a line on the paper, unless that would take more than a page.
    const lines = (count: number) => note(Array(count).fill('Line').join('\n'));
    assert.equal(pagesOf(await renderHandoverSheetPdf({ ...sheet(11), notes: [lines(30)] })), 2);
    assert.equal(pagesOf(await renderHandoverSheetPdf({ ...sheet(11), notes: [lines(200)] })), 2);
  });

  it('lets the person sign what is still open', () => {
    const signed = (count: number) => handoverConfirmation(sheet(count)).join(' ');
    assert.match(signed(0), /^I confirm .* during the night shift of 27–28\sDecember\s2026, .* No task is left open\.$/);
    assert.match(signed(4), /The task marked as not done is still open and passes to the morning shift\.$/);
    assert.match(handoverConfirmation({ ...sheet(0), signedBy: ['Nina Graf', 'Tim Vorlage'] })[0], /^We confirm /);
    assert.match(signed(11), /The 3 tasks marked as not done are still open and pass to the morning shift\.$/);
  });
});

describe('signatures', () => {
  it('stand side by side, as evenly as possible', () => {
    const rows = (people: number) => signatureRows(Array<string>(people).fill('Nina Graf')).map((row) => row.length);
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(rows), [[1], [2], [3], [2, 2], [3, 2], [3, 3], [3, 3, 1]]);
  });
});

const team = [
  { id: 'u1', name: 'Nina Graf' },
  { id: 'u2', name: 'Tim Vorlage' },
  { id: 'u3', name: 'Änne Muster' },
  { id: 'u4', name: 'Martin Beispiel' },
];

function reception(
  printAutomatically: (kind: string, userId: string, render: () => Promise<Buffer>) => Promise<unknown>,
  planned: () => Row[] = () => [],
) {
  const state: Row = { id: 'singleton', activeShift: 'LATE', activeDate: new Date('2026-12-27'), completions: {}, lastHandoverAt: null };
  const logs: Row[] = [];
  const notes: Row[] = [];
  const sameNote = (where: Row) => (note: Row) => Object.entries(where).every(([key, value]) => note[key] === value);
  const tasks = [
    { id: 't1', shift: 'LATE', label: 'E-Mails beantworten', code: 'mails', sortOrder: 0 },
    { id: 't2', shift: 'LATE', label: 'Raucherbereich sauber halten', code: 'smoking', sortOrder: 1 },
  ];
  const prisma = {
    shiftHandoverState: {
      upsert: async () => ({ ...state }),
      update: async ({ data }: { data: Row }) => Object.assign(state, data),
      updateMany: async ({ where, data }: { where: Row; data: Row }) => {
        if (state.activeShift !== where.activeShift) return { count: 0 };
        Object.assign(state, data);
        return { count: 1 };
      },
    },
    shiftHandoverTemplateTask: {
      findMany: async ({ where }: { where: Row }) => tasks.filter((task) => task.shift === where.shift),
      findUnique: async ({ where }: { where: Row }) => tasks.find((task) => task.id === where.id) ?? null,
    },
    shiftHandoverLog: {
      create: async ({ data }: { data: Row }) => (logs.push({ id: `l${logs.length + 1}`, ...data }), logs.at(-1)),
      findFirst: async () => logs.at(-1) ?? null,
    },
    shiftHandoverNote: {
      create: async ({ data }: { data: Row }) => (notes.push({ id: `n${notes.length + 1}`, texts: {}, handoverId: null, createdAt: new Date(), ...data }), notes.at(-1)),
      findUnique: async ({ where }: { where: Row }) => notes.find(sameNote(where)) ?? null,
      findMany: async ({ where }: { where: Row }) => notes.filter(sameNote(where)).map((note) => ({ ...note })),
      updateMany: async ({ where, data }: { where: Row; data: Row }) => notes.filter(sameNote(where)).forEach((note) => Object.assign(note, data)),
      deleteMany: async ({ where }: { where: Row }) => {
        const found = notes.filter(sameNote(where));
        for (const note of found) notes.splice(notes.indexOf(note), 1);
        return { count: found.length };
      },
    },
    user: { findMany: async ({ where }: { where: { id: { in: string[] } } }) => team.filter(({ id }) => where.id.in.includes(id)) },
    shift: { findMany: async () => planned() },
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(prisma),
  };
  const ai = { busy: false };
  const { labels } = labelsWithAi(translated);
  const stations = { automaticTarget: async () => ({ state: 'ON' }) };
  const translation = {
    translateChatBodyToAllLocales: async (body: string, _mentions: unknown, _source: unknown, only: string[] = ['en', 'pl']) => ({
      sourceLocale: 'de',
      byLocale: new Map(ai.busy ? [] : only.map((locale) => [locale, `${locale}: ${body}`])),
    }),
  };
  const noteService = new HandoverNotesService(prisma as never, translation as never);
  const sheets = new HandoverSheetService(prisma as never, { printAutomatically } as never, stations as never, labels, noteService);
  return { service: new ShiftHandoverService(prisma as never, labels, noteService, sheets), noteService, sheets, state, logs, ai };
}

describe('handing over', () => {
  const nina = { id: 'u1', preferredLocale: 'en' } as never;
  const job = { id: 'j1' };

  it('prints the sheet of the shift that just ended', async () => {
    const pdfs: Buffer[] = [];
    const { service, sheets, state } = reception(async (_kind, _user, render) => (pdfs.push(await render()), job));
    const list = await service.updateTask('t1', true, nina);
    assert.deepEqual([list.activeShiftLabel, list.nextShiftLabel, list.canPrintSheet], ['Late shift', 'Night shift', false]);
    assert.deepEqual(list.tasks.map((task) => task.label), ['Answer the e-mails', 'Keep the smoking area clean']);

    const result = await service.handover({ confirmShiftName: 'Nachtschicht' }, nina);
    assert.deepEqual(result.sheet, { job, problem: null });
    assert.equal(result.incompleteCount, 1);
    assert.equal(pagesOf(pdfs[0]), 1);
    assert.equal(state.activeShift, 'NIGHT');
    assert.equal((await service.getState(nina)).canPrintSheet, true);
    assert.deepEqual(await sheets.printLast('u1'), { job, problem: null });
    assert.equal(pdfs.length, 2);
  });

  it('counts even when nothing can be printed', async () => {
    for (const [error, problem] of [
      [new PrinterUnavailableException('PC_OFFLINE', 'offline'), 'PC_OFFLINE'],
      [new Error('disk full'), 'FAILED'],
    ] as const) {
      const { service, state } = reception(async () => Promise.reject(error));
      await service.updateTask('t1', true, nina);
      assert.deepEqual((await service.handover({ confirmShiftName: 'Night shift' }, nina)).sheet, { job: null, problem });
      assert.equal(state.activeShift, 'NIGHT');
    }
    const { service } = reception(async () => null);
    await service.updateTask('t1', true, nina);
    assert.equal((await service.handover({ confirmShiftName: 'Night shift' }, nina)).sheet, null);
  });

  it('happens once when two people confirm at the same moment', async () => {
    let sheets = 0;
    const { service, logs } = reception(async () => ((sheets += 1), job));
    await service.updateTask('t1', true, nina);
    const both = await Promise.allSettled([1, 2].map(() => service.handover({ confirmShiftName: 'Night shift' }, nina)));
    assert.deepEqual(both.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
    assert.equal(logs.length, 1);
    assert.equal(sheets, 1);
  });

  it('works with open tasks, also for extensions that still know mandatory ones', async () => {
    const { service } = reception(async () => job);
    const { essentialCompletedCount, essentialTotalCount } = (await service.getState(nina)) as unknown as Record<string, number>;
    assert.equal(essentialTotalCount - essentialCompletedCount, 0);
    assert.equal((await service.handover({ confirmShiftName: 'Night shift' }, nina)).incompleteCount, 2);
  });

  it('takes the notes on special events along, in English', async () => {
    const { service, noteService, logs, ai } = reception(async (_kind, _user, render) => (await render(), job));
    await service.addNote('Feueralarm', nina);
    ai.busy = true;
    await service.addNote('Wasserschaden', nina);
    await nextTick();
    const { notes } = await service.getState(nina);
    assert.deepEqual(notes.map(({ text, createdBy, canDelete }) => [text, createdBy?.name, canDelete]), [
      ['en: Feueralarm', 'Nina Graf', true],
      ['Wasserschaden', 'Nina Graf', true],
    ]);

    ai.busy = false;
    await service.handover({ confirmShiftName: 'Night shift' }, nina);
    assert.deepEqual((await service.getState(nina)).notes, []);
    assert.deepEqual((await noteService.inEnglish(logs[0].id as string)).map(({ text }) => text), ['en: Feueralarm', 'en: Wasserschaden']);
    await assert.rejects(service.removeNote('n1', nina), /The list has changed/);
  });

  it('lets only the author and admins delete a note', async () => {
    const { service } = reception(async () => job);
    const colleague = { id: 'u2', role: 'RECEPTION', preferredLocale: 'en' } as never;
    await service.addNote('Feueralarm', nina);
    assert.equal((await service.getState(colleague)).notes[0].canDelete, false);
    await assert.rejects(service.removeNote('n1', colleague), /The list has changed/);
    assert.equal((await service.removeNote('n1', { id: 'u3', role: 'ADMIN', preferredLocale: 'en' } as never)).notes.length, 0);
  });

  it("is refused in the person's language", async () => {
    const { service, logs } = reception(async () => assert.fail('must not print'));
    await assert.rejects(service.handover({ confirmShiftName: SHIFT_HANDOVER_LABELS.en.MORNING }, nina), /Expected: “Night shift”/);
    assert.equal(logs.length, 0);
  });
});

describe('who signs the sheet', () => {
  const nina = { id: 'u1', preferredLocale: 'en' } as never;
  const shift = (id: string, from: string, to: string, more: { label?: string; titlePrefix?: string } = {}) => ({
    startsAt: new Date(from),
    endsAt: new Date(to),
    label: more.label ?? null,
    user: { ...team.find((user) => user.id === id), role: 'RECEPTION', titlePrefix: more.titlePrefix ?? 'RECEPTION', roleAssignments: [] },
  });
  const late = (id: string, more?: { label?: string; titlePrefix?: string }) => shift(id, '2026-12-27T13:30:00Z', '2026-12-27T22:00:00Z', more);
  /** Nina hands over the late shift of 27 December. */
  const signedBy = async (planned: () => Row[], { ticked = 'u1', noted = 'u1', at = '2026-12-27T22:05:00Z' } = {}) => {
    const { service, sheets, logs } = reception(async () => ({ id: 'j1' }), planned);
    await service.updateTask('t1', true, { id: ticked, preferredLocale: 'en' } as never);
    await service.addNote('Feueralarm', { id: noted, preferredLocale: 'en' } as never);
    await service.handover({ confirmShiftName: 'Night shift' }, nina);
    return (await sheets['sheet']({ ...logs[0], createdAt: new Date(at) } as never)).signedBy;
  };

  it('is everyone planned at the reception in that shift, first the person who hands over', async () => {
    assert.deepEqual(await signedBy(() => [late('u2'), late('u3'), late('u1')]), ['Nina Graf', 'Änne Muster', 'Tim Vorlage']);
    assert.deepEqual(await signedBy(() => [late('u1')]), ['Nina Graf']);
    assert.deepEqual(await signedBy(() => []), ['Nina Graf']);
  });

  it('leaves out other shifts, other teams, Duty and people who are away', async () => {
    const others = [
      shift('u2', '2026-12-27T05:45:00Z', '2026-12-27T14:00:00Z'),
      shift('u3', '2026-12-27T21:45:00Z', '2026-12-28T06:00:00Z'),
      late('u2', { titlePrefix: 'KITCHEN' }),
      late('u3', { label: 'Krank' }),
      late('u4'),
    ];
    assert.deepEqual(await signedBy(() => others), ['Nina Graf']);
  });

  it('is also whoever ticked a task or wrote a note, whatever the plan says', async () => {
    assert.deepEqual(await signedBy(() => [late('u1')], { ticked: 'u4', noted: 'u2' }), ['Nina Graf', 'Martin Beispiel', 'Tim Vorlage']);
    assert.deepEqual(await signedBy(() => [late('u2')], { ticked: 'u2', noted: 'u2' }), ['Nina Graf', 'Tim Vorlage']);
  });

  it('does not take the plan for a list that was left open for days, and prints without a plan', async () => {
    assert.deepEqual(await signedBy(() => [late('u2')], { at: '2026-12-28T06:00:00Z' }), ['Nina Graf', 'Tim Vorlage']);
    assert.deepEqual(await signedBy(() => [late('u2')], { at: '2026-12-30T22:05:00Z' }), ['Nina Graf']);
    assert.deepEqual(await signedBy(() => assert.fail('database gone')), ['Nina Graf']);
  });
});
