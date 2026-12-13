/**
 * One-off move of the bernticket.com gateway data into prizebern.
 *
 *   cd apps/api
 *   npx ts-node prisma/migrate-bernticket-from-sqlite.ts --sqlite /path/to/BernTicket/backend/prisma/dev.db
 *   npx ts-node prisma/migrate-bernticket-from-sqlite.ts --sqlite /path/to/dev.db --apply
 *
 * Without --apply nothing is written (dry run): it only reports what would be
 * moved. Tickets and imports keep their ids (arrival-check items point to
 * them); ids that already exist in prizebern are skipped, so it can run again.
 * Creators are matched to prizebern users by e-mail; unmatched ones keep name
 * and e-mail on the ticket. The SQLite file is opened read-only.
 * Needs Node >= 22.5 (built-in node:sqlite) and DATABASE_URL of prizebern.
 */
import { Prisma, PrismaClient } from '@prisma/client';
import {
  mapImport,
  mapTicket,
  matchUser,
  type SqliteImport,
  type SqliteTicket,
  type SqliteUser,
} from './bernticket-sqlite-map';

type SqliteDb = { prepare(sql: string): { all(): unknown[] }; close(): void };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function openSqlite(path: string): SqliteDb {
  let mod: { DatabaseSync: new (p: string, o?: { readOnly?: boolean }) => SqliteDb };
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    mod = require('node:sqlite');
  } catch {
    throw new Error(`node:sqlite fehlt (Node ${process.version}). Bitte mit Node >= 22.5 ausführen.`);
  }
  return new mod.DatabaseSync(path, { readOnly: true });
}

function hasTable(db: SqliteDb, name: string): boolean {
  const rows = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='${name}'`).all();
  return rows.length > 0;
}

async function main() {
  const sqlitePath = arg('--sqlite');
  const apply = process.argv.includes('--apply');
  if (!sqlitePath) {
    console.error('Aufruf: ts-node prisma/migrate-bernticket-from-sqlite.ts --sqlite <dev.db> [--apply]');
    process.exit(1);
  }

  const db = openSqlite(sqlitePath);
  const prisma = new PrismaClient();
  try {
    const oldUsers = db.prepare('SELECT id, email, name FROM "User"').all() as SqliteUser[];
    const tickets = db.prepare('SELECT * FROM "Ticket" ORDER BY createdAt').all() as SqliteTicket[];
    const imports = hasTable(db, 'ImportBatch')
      ? (db.prepare('SELECT * FROM "ImportBatch" ORDER BY createdAt').all() as SqliteImport[])
      : [];

    const prizebernUsers = await prisma.user.findMany({ select: { id: true, email: true } });
    const byEmail = new Map(prizebernUsers.map((u) => [u.email.trim().toLowerCase(), u.id]));
    const oldById = new Map(oldUsers.map((u) => [u.id, u]));

    const unmatched = new Map<string, number>();
    const creatorOf = (oldUserId: string) => {
      const m = matchUser(oldById.get(oldUserId), byEmail);
      if (!m.id) {
        const key = m.email ?? `(unbekannt: ${oldUserId})`;
        unmatched.set(key, (unmatched.get(key) ?? 0) + 1);
      }
      return m;
    };

    const ticketRows = tickets.map((t) => mapTicket(t, creatorOf(t.createdById)));
    const importRows = imports.map((b) => mapImport(b, creatorOf(b.createdById)));

    const existingTickets = new Set(
      (await prisma.bernTicket.findMany({ where: { id: { in: ticketRows.map((t) => t.id) } }, select: { id: true } })).map(
        (t) => t.id,
      ),
    );
    const existingImports = new Set(
      (
        await prisma.bernTicketImport.findMany({ where: { id: { in: importRows.map((b) => b.id) } }, select: { id: true } })
      ).map((b) => b.id),
    );
    const newTickets = ticketRows.filter((t) => !existingTickets.has(t.id));
    const newImports = importRows.filter((b) => !existingImports.has(b.id));

    const byStatus: Record<string, number> = {};
    for (const t of ticketRows) byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;

    console.log(`SQLite: ${sqlitePath}`);
    console.log(`Benutzer im Gateway: ${oldUsers.length}`);
    console.log(`Tickets: ${tickets.length} (${Object.entries(byStatus).map(([k, v]) => `${k} ${v}`).join(', ')})`);
    console.log(`  davon schon in prizebern: ${existingTickets.size}, neu: ${newTickets.length}`);
    console.log(`  ohne Puma-Buchungs-ID: ${ticketRows.filter((t) => !t.externalId).length}`);
    console.log(`  ohne Aktivierungscode: ${ticketRows.filter((t) => !t.activationCode).length}`);
    console.log(`Imports: ${imports.length}, davon schon vorhanden: ${existingImports.size}, neu: ${newImports.length}`);
    if (unmatched.size > 0) {
      console.log('Ersteller ohne prizebern-Konto (Name/E-Mail bleiben am Ticket stehen):');
      for (const [email, n] of unmatched) console.log(`  ${email}: ${n}`);
    } else {
      console.log('Alle Ersteller haben ein prizebern-Konto.');
    }

    if (!apply) {
      console.log('\nProbelauf – nichts geschrieben. Mit --apply übernehmen.');
      return;
    }

    const CHUNK = 500;
    let written = 0;
    for (let i = 0; i < newTickets.length; i += CHUNK) {
      const chunk = newTickets.slice(i, i + CHUNK).map((t) => ({
        ...t,
        rawData: t.rawData === undefined ? undefined : (t.rawData as Prisma.InputJsonValue),
      }));
      const res = await prisma.bernTicket.createMany({ data: chunk, skipDuplicates: true });
      written += res.count;
    }
    let importsWritten = 0;
    for (let i = 0; i < newImports.length; i += CHUNK) {
      const chunk = newImports.slice(i, i + CHUNK).map((b) => ({ ...b, rows: b.rows as Prisma.InputJsonValue }));
      const res = await prisma.bernTicketImport.createMany({ data: chunk, skipDuplicates: true });
      importsWritten += res.count;
    }
    console.log(`\nÜbernommen: ${written} Tickets, ${importsWritten} Imports.`);
  } finally {
    db.close();
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
