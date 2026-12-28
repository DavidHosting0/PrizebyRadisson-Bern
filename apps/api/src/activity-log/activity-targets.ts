import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { DATA_KEY_NAMES, type ActivityEvent, type TargetSpec, type TargetType } from './activity-events';
import { truncate } from './activity-text';

export type ResolvedTarget = {
  type: TargetType;
  /** Raw id or value from the request. */
  value?: string;
  /** Human name, e.g. "Zimmer 214". */
  label?: string;
};

export type TargetSource = {
  params?: Record<string, string>;
  body?: unknown;
};

const SHIFT_LABELS: Record<string, string> = {
  NIGHT: 'die Nachtschicht',
  MORNING: 'die Frühschicht',
  LATE: 'die Spätschicht',
};

/** Target types that are a name, not an object with its own history. */
const NOT_A_RESOURCE = new Set<TargetType>(['plain', 'quoted', 'dataKeyTest']);

function formatZurich(date: Date): string {
  return date.toLocaleString('de-CH', {
    timeZone: 'Europe/Zurich',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function roomLabel(room?: { roomNumber: string } | null): string | undefined {
  return room ? `Zimmer ${room.roomNumber}` : undefined;
}

/** Turns ids from the request into names admins understand. Never throws. */
@Injectable()
export class ActivityTargetResolver {
  private readonly log = new Logger(ActivityTargetResolver.name);

  constructor(private readonly prisma: PrismaService) {}

  async resolveAll(event: ActivityEvent, source: TargetSource): Promise<Record<string, ResolvedTarget>> {
    const entries = Object.entries(event.targets ?? {});
    const resolved = await Promise.all(entries.map(([, spec]) => this.resolveSpec(spec, source)));
    return Object.fromEntries(entries.map(([name], i) => [name, resolved[i]!]));
  }

  /** First target: names the entry and links it to an object. */
  primary(targets: Record<string, ResolvedTarget>): {
    targetLabel?: string;
    resourceType?: string;
    resourceId?: string;
  } {
    const first = Object.values(targets)[0];
    if (!first) return {};
    const isResource = !NOT_A_RESOURCE.has(first.type) && first.value;
    return {
      targetLabel: first.label,
      resourceType: isResource ? first.type : undefined,
      resourceId: isResource ? first.value : undefined,
    };
  }

  /** Account for a typed login e-mail, if there is one. */
  async userByEmail(email: string): Promise<{ id: string; email: string; name: string } | undefined> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true, email: true, name: true },
      });
      return user ?? undefined;
    } catch {
      return undefined;
    }
  }

  /** Who is logging out: the refresh token is deleted by the request, so look it up first. */
  async actorForRefreshToken(
    raw: unknown,
  ): Promise<{ actor: { id: string; email: string; name: string }; sessionId: string | null } | undefined> {
    if (typeof raw !== 'string' || !raw) return undefined;
    try {
      const tokenHash = createHash('sha256').update(raw).digest('hex');
      const row = await this.prisma.refreshToken.findFirst({
        where: { tokenHash },
        select: { sessionId: true, user: { select: { id: true, email: true, name: true } } },
      });
      return row ? { actor: row.user, sessionId: row.sessionId ?? null } : undefined;
    } catch {
      return undefined;
    }
  }

  private async resolveSpec(spec: TargetSpec, source: TargetSource): Promise<ResolvedTarget> {
    const raw = spec.from === 'param' ? source.params?.[spec.key] : this.bodyValue(source.body, spec.key);
    const value = raw === undefined || raw === null || raw === '' ? undefined : String(raw);
    if (value === undefined) {
      return spec.fallback ? this.resolveSpec(spec.fallback, source) : { type: spec.type };
    }
    try {
      const label = await this.label(spec, value);
      return { type: spec.type, value, label };
    } catch (err) {
      this.log.debug(`Could not name ${spec.type} ${value}: ${err instanceof Error ? err.message : String(err)}`);
      return { type: spec.type, value };
    }
  }

  private bodyValue(body: unknown, key: string): unknown {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;
    return (body as Record<string, unknown>)[key];
  }

  private async label(spec: TargetSpec, id: string): Promise<string | undefined> {
    const p = this.prisma;
    switch (spec.type) {
      case 'plain':
        return truncate(id, 80);
      case 'quoted':
        return spec.prefix ? `${spec.prefix} „${truncate(id, 60)}“` : `„${truncate(id, 60)}“`;
      case 'roomNumber':
        return `Zimmer ${id}`;
      case 'reservation':
        return `Reservierung ${id}`;
      case 'floor':
        return `Stock ${id}`;
      case 'shift':
        return SHIFT_LABELS[id] ?? `Schicht ${id}`;
      case 'room':
        return roomLabel(await p.room.findUnique({ where: { id }, select: { roomNumber: true } }));
      case 'user':
        return (await p.user.findUnique({ where: { id }, select: { name: true } }))?.name;
      case 'session': {
        const session = await p.userSession.findUnique({
          where: { id },
          select: { device: true, user: { select: { name: true } } },
        });
        if (!session) return undefined;
        return session.device ? `${session.user.name} (${session.device})` : session.user.name;
      }
      case 'role': {
        const role = await p.role.findUnique({ where: { id }, select: { name: true } });
        return role ? `Rolle „${role.name}“` : undefined;
      }
      case 'roomType': {
        const type = await p.roomType.findUnique({ where: { id }, select: { name: true } });
        return type ? `Zimmertyp „${type.name}“` : undefined;
      }
      case 'guide': {
        const guide = await p.guide.findUnique({ where: { id }, select: { title: true } });
        return guide ? `Anleitung „${truncate(guide.title, 60)}“` : undefined;
      }
      case 'publicArea': {
        const area = await p.publicArea.findUnique({ where: { id }, select: { name: true } });
        return area ? `Bereich „${area.name}“` : undefined;
      }
      case 'dailyTask': {
        const task = await p.dailyCleaningTask.findUnique({
          where: { id },
          select: { room: { select: { roomNumber: true } }, publicArea: { select: { name: true } } },
        });
        if (task?.room) return roomLabel(task.room);
        if (task?.publicArea) return `Bereich „${task.publicArea.name}“`;
        return task ? 'Public-Reinigung' : undefined;
      }
      case 'inspectionTask': {
        const task = await p.dailyInspectionTask.findUnique({
          where: { id },
          select: { room: { select: { roomNumber: true } } },
        });
        return roomLabel(task?.room);
      }
      case 'serviceRequest': {
        const req = await p.serviceRequest.findUnique({ where: { id }, select: { room: { select: { roomNumber: true } } } });
        return roomLabel(req?.room);
      }
      case 'damage': {
        const report = await p.roomDamageReport.findUnique({ where: { id }, select: { room: { select: { roomNumber: true } } } });
        return roomLabel(report?.room);
      }
      case 'complaint': {
        const complaint = await p.guestComplaint.findUnique({ where: { id }, select: { room: { select: { roomNumber: true } } } });
        return roomLabel(complaint?.room);
      }
      case 'lostFound': {
        const item = await p.lostFoundItem.findUnique({ where: { id }, select: { description: true } });
        return item ? `„${truncate(item.description, 40)}“` : undefined;
      }
      case 'breakfastEntry': {
        const entry = await p.breakfastDayEntry.findUnique({ where: { id }, select: { room: { select: { roomNumber: true } } } });
        return roomLabel(entry?.room);
      }
      case 'breakfastWish': {
        const wish = await p.breakfastSpecialWish.findUnique({ where: { id }, select: { room: { select: { roomNumber: true } } } });
        return roomLabel(wish?.room);
      }
      case 'loanItem': {
        const item = await p.loanItemCatalogEntry.findUnique({ where: { id }, select: { name: true } });
        return item ? `„${item.name}“` : undefined;
      }
      case 'loan': {
        const loan = await p.roomLoan.findUnique({
          where: { id },
          select: { catalogItem: { select: { name: true } }, room: { select: { roomNumber: true } } },
        });
        return loan ? `„${loan.catalogItem.name}“ (Zimmer ${loan.room.roomNumber})` : undefined;
      }
      case 'shiftNote': {
        const note = await p.shiftNote.findUnique({ where: { id }, select: { body: true } });
        return note ? `die Schichtnotiz „${truncate(note.body, 40)}“` : undefined;
      }
      case 'handoverTask': {
        const task = await p.shiftHandoverTemplateTask.findUnique({ where: { id }, select: { label: true } });
        return task ? `„${task.label}“` : undefined;
      }
      case 'chatMessage': {
        const msg = await p.teamChatMessage.findUnique({
          where: { id },
          select: { body: true, author: { select: { name: true } } },
        });
        if (!msg) return undefined;
        const text = msg.body?.trim() ? ` „${truncate(msg.body, 40)}“` : '';
        return `die Nachricht von ${msg.author.name}${text}`;
      }
      case 'puzzleTicket': {
        const numeric = /^\d+$/.test(id) ? [{ puzzelId: Number(id) }] : [];
        const ticket = await p.puzzelTicket.findFirst({
          where: { OR: [{ id }, ...numeric] },
          select: { reference: true, subject: true },
        });
        if (!ticket) return undefined;
        return ticket.subject?.trim()
          ? `Ticket #${ticket.reference} „${truncate(ticket.subject, 40)}“`
          : `Ticket #${ticket.reference}`;
      }
      case 'puzzleAttachment': {
        const file = await p.puzzelAttachment.findUnique({ where: { id }, select: { fileName: true } });
        return file ? `den Anhang „${truncate(file.fileName, 50)}“` : undefined;
      }
      case 'puzzleTeam': {
        const team = await p.puzzelTeam.findUnique({ where: { id }, select: { name: true } });
        return team ? `Team „${team.name}“` : undefined;
      }
      case 'arrivalRun': {
        const run = await p.arrivalCheckRun.findUnique({ where: { id }, select: { startedAt: true } });
        return run ? `den Anreise-Check vom ${formatZurich(run.startedAt)}` : undefined;
      }
      case 'emmaUpdateRun': {
        const run = await p.emmaUpdateRun.findUnique({ where: { id }, select: { createdAt: true } });
        return run ? `dem EMMA-Update vom ${formatZurich(run.createdAt)}` : undefined;
      }
      case 'monitorFeed': {
        const feed = await p.monitorMapFeedSource.findUnique({ where: { id }, select: { name: true } });
        return feed ? `„${feed.name}“` : undefined;
      }
      case 'bernTicket': {
        const row = await p.bernTicket.findUnique({ where: { id }, select: { guestName: true } });
        return row ? `das BernTicket für ${truncate(row.guestName, 50)}` : undefined;
      }
      case 'bernTicketImport': {
        const row = await p.bernTicketImport.findUnique({
          where: { id },
          select: { originalFileName: true, rowCount: true },
        });
        if (!row) return undefined;
        return row.originalFileName
          ? `die Anreiseliste „${truncate(row.originalFileName, 50)}“`
          : `die Anreiseliste mit ${row.rowCount} Zeilen`;
      }
      case 'reviewAlert': {
        const alert = await p.reviewAlert.findUnique({ where: { id }, select: { title: true } });
        return alert ? `den Hinweis „${truncate(alert.title, 50)}“` : undefined;
      }
      case 'arrivalItem': {
        const item = await p.arrivalCheckRunItem.findUnique({ where: { id }, select: { reservationId: true } });
        return item ? `Reservierung ${item.reservationId}` : undefined;
      }
      case 'announcement': {
        const row = await p.teamChatAnnouncement.findUnique({ where: { id }, select: { title: true } });
        return row ? `„${truncate(row.title, 50)}“` : undefined;
      }
      case 'eventRadarSource': {
        const source = await p.eventRadarSource.findUnique({ where: { id }, select: { name: true } });
        return source ? `„${source.name}“` : undefined;
      }
      case 'dataKeyTest':
        return DATA_KEY_NAMES.get(id) ?? truncate(id, 40);
      case 'mirusUser': {
        const row = await p.favurUserMap.findFirst({
          where: { OR: [{ id }, { favurUserId: id }] },
          select: { favurDisplayName: true, favurUserId: true },
        });
        return row ? row.favurDisplayName?.trim() || `Mirus-Person ${row.favurUserId}` : undefined;
      }
    }
  }
}
