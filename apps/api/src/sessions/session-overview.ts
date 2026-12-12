import type { UserSessionEndReason } from '@prisma/client';

/** A session counts as "online" when the app talked to the API within this time. */
export const ONLINE_MS = 5 * 60_000;

export type SessionRow = {
  id: string;
  createdAt: Date;
  lastSeenAt: Date;
  endedAt: Date | null;
  endReason: UserSessionEndReason | null;
  device: string | null;
  ipAddress: string | null;
  user: { id: string; name: string; email: string };
};

export type SessionView = {
  id: string;
  startedAt: string;
  lastSeenAt: string;
  endedAt: string | null;
  endReason: UserSessionEndReason | null;
  device: string | null;
  ipAddress: string | null;
  active: boolean;
  online: boolean;
};

export type PersonSessions = {
  user: { id: string; name: string; email: string };
  online: boolean;
  /** Earliest start among the listed sessions. */
  firstStartedAt: string;
  lastSeenAt: string;
  sessions: SessionView[];
};

/** Groups sessions by person: online people first, then by last activity. */
export function groupSessionsByPerson(rows: SessionRow[], now: Date): PersonSessions[] {
  const byUser = new Map<string, PersonSessions>();
  for (const row of rows) {
    const active = row.endedAt === null;
    const online = active && now.getTime() - row.lastSeenAt.getTime() <= ONLINE_MS;
    const view: SessionView = {
      id: row.id,
      startedAt: row.createdAt.toISOString(),
      lastSeenAt: row.lastSeenAt.toISOString(),
      endedAt: row.endedAt?.toISOString() ?? null,
      endReason: row.endReason,
      device: row.device,
      ipAddress: row.ipAddress,
      active,
      online,
    };
    const person = byUser.get(row.user.id);
    if (!person) {
      byUser.set(row.user.id, {
        user: row.user,
        online,
        firstStartedAt: view.startedAt,
        lastSeenAt: view.lastSeenAt,
        sessions: [view],
      });
      continue;
    }
    person.sessions.push(view);
    person.online ||= online;
    if (view.startedAt < person.firstStartedAt) person.firstStartedAt = view.startedAt;
    if (view.lastSeenAt > person.lastSeenAt) person.lastSeenAt = view.lastSeenAt;
  }
  const people = [...byUser.values()];
  for (const p of people) p.sessions.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  return people.sort((a, b) => Number(b.online) - Number(a.online) || b.lastSeenAt.localeCompare(a.lastSeenAt));
}

export type FailedLoginRow = {
  createdAt: Date;
  actorEmail: string | null;
  ipAddress: string | null;
  summary: string | null;
};

export type LoginAlert = {
  email: string;
  failed: number;
  /** Most failed attempts within any 10-minute window. */
  mostInWindow: number;
  /** True when mostInWindow reaches the threshold (default 5). */
  suspicious: boolean;
  firstAt: string;
  lastAt: string;
  ipAddresses: string[];
  /** e.g. "falsches Passwort", "unbekannte E-Mail". */
  reasons: string[];
};

/** Failed logins per e-mail; many attempts in a short time are marked suspicious. */
export function loginAlerts(
  rows: FailedLoginRow[],
  opts: { windowMs?: number; threshold?: number } = {},
): LoginAlert[] {
  const windowMs = opts.windowMs ?? 10 * 60_000;
  const threshold = opts.threshold ?? 5;
  const byEmail = new Map<string, FailedLoginRow[]>();
  for (const row of rows) {
    const email = row.actorEmail?.trim().toLowerCase() || '(ohne E-Mail)';
    const list = byEmail.get(email) ?? [];
    list.push(row);
    byEmail.set(email, list);
  }

  const alerts: LoginAlert[] = [];
  for (const [email, list] of byEmail) {
    const times = list.map((r) => r.createdAt.getTime()).sort((a, b) => a - b);
    let mostInWindow = 0;
    let start = 0;
    for (let end = 0; end < times.length; end++) {
      while (times[end]! - times[start]! > windowMs) start++;
      mostInWindow = Math.max(mostInWindow, end - start + 1);
    }
    const reasons = new Set<string>();
    for (const r of list) {
      const match = r.summary?.match(/\(([^)]+)\)\s*$/);
      if (match?.[1]) reasons.add(match[1]);
    }
    alerts.push({
      email,
      failed: list.length,
      mostInWindow,
      suspicious: mostInWindow >= threshold,
      firstAt: new Date(times[0]!).toISOString(),
      lastAt: new Date(times[times.length - 1]!).toISOString(),
      ipAddresses: [...new Set(list.map((r) => r.ipAddress).filter((ip): ip is string => !!ip))],
      reasons: [...reasons],
    });
  }
  return alerts.sort((a, b) => Number(b.suspicious) - Number(a.suspicious) || b.failed - a.failed);
}
