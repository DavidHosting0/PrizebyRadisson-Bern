import { Injectable } from '@nestjs/common';
import { Prisma, type PuzzelTicketStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { samePerson } from './puzzel-reservation-match';
import { RELATED_REASONS, likeText, longNumber, nameSearchWord, numberPattern, wordVariants, type RelatedKeys, type RelatedReason } from './puzzel-ticket-search';

/** Enough for any real guest or sender. */
const MAX_IDS = 5000;
const MAX_NAMES = 2000;

type IdRow = { ticketId: string };

const patterns = (variants: string[]) => variants.map((v) => `%${likeText(v)}%`);

/**
 * Looks into the emails and analyses of the stored tickets (read-only, no
 * Puzzel, no AI). In SQL, because the analysis is JSON and loading it for
 * every ticket would take too much memory. Callers limit the result to the
 * hotels a person may see.
 */
@Injectable()
export class PuzzelTicketFinderService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The tickets that have every word, newest activity first. A word may stand
   * anywhere: in the ticket, its emails and their senders, or among what the
   * analysis read in them (names, numbers, addresses). withReservation also
   * looks at the number and the guest of the reservation that was found.
   */
  async search(words: string[], scope: { teamIds: string[]; statuses: PuzzelTicketStatus[] | null; withReservation: boolean; limit: number }): Promise<string[]> {
    if (!words.length || !scope.teamIds.length) return [];
    // The longest word is mostly the rarest: checked first, it spares the others.
    const conditions = [...words].sort((x, y) => y.length - x.length).map((word) => {
      // One lower() per text and all spellings at once: much cheaper than an ILIKE per spelling.
      const like = patterns(wordVariants(word));
      const number = longNumber(word);
      const has = (column: Prisma.Sql) => Prisma.sql`lower(${column}) LIKE ANY (${like})`;
      const inBody = number ? Prisma.sql`OR m."bodyText" ~* ${numberPattern([number])}` : Prisma.empty;
      const inDetails = number ? Prisma.sql`OR regexp_replace(v #>> '{}', '[^0-9A-Za-z]', '', 'g') ~ ${`^0*${number}$`}` : Prisma.empty;
      const inReservation = scope.withReservation
        ? Prisma.sql`OR EXISTS (
            SELECT 1 FROM (VALUES ('$.reservationSearch.results[*].match'::jsonpath), ('$.reservationSearch.results[*].more[*]'::jsonpath)) p(path),
              jsonb_path_query(a."details", p.path) f
            WHERE ${has(Prisma.sql`f->>'reservationId'`)} OR ${has(Prisma.sql`split_part(f->>'label', ' · ', 1)`)}
          )`
        : Prisma.empty;
      return Prisma.sql`(
        ${has(Prisma.sql`concat_ws(' ', t."reference", t."subject", t."fromText", t."assignedName")`)}
        OR EXISTS (SELECT 1 FROM jsonb_path_query(a."details", '$.requests[*].reservation.*') v WHERE ${has(Prisma.sql`v #>> '{}'`)} ${inDetails})
        ${inReservation}
        OR EXISTS (
          SELECT 1 FROM "PuzzelTicketMessage" m
          WHERE m."ticketId" = t."id" AND (${has(Prisma.sql`concat_ws(' ', m."fromName", m."fromAddress")`)} OR ${has(Prisma.sql`m."bodyText"`)} ${inBody})
        )
      )`;
    });
    const statuses = scope.statuses ? Prisma.sql`AND t."status"::text = ANY (${scope.statuses})` : Prisma.empty;
    const rows = await this.prisma.$queryRaw<IdRow[]>`
      SELECT t."id" AS "ticketId" FROM "PuzzelTicket" t LEFT JOIN "PuzzelTicketAnalysis" a ON a."ticketId" = t."id"
      WHERE t."teamId" = ANY (${scope.teamIds}) ${statuses} AND ${Prisma.join(conditions, ' AND ')}
      ORDER BY t."lastActivityAt" DESC NULLS LAST, t."reference" DESC LIMIT ${scope.limit}`;
    return rows.map((r) => r.ticketId);
  }

  /** The tickets that share something with these keys, each with its reasons, strongest first. Includes the ticket itself. */
  async relatedReasons(keys: RelatedKeys): Promise<Map<string, RelatedReason[]>> {
    const [reservation, number, sender, guest] = await Promise.all([
      this.byReservation(keys.reservationIds),
      this.byNumber(keys.numbers),
      this.bySender(keys.addresses),
      this.byGuest(keys.guestNames),
    ]);
    const hits: Record<RelatedReason, string[]> = { reservation, number, sender, guest };
    const out = new Map<string, RelatedReason[]>();
    for (const reason of RELATED_REASONS) {
      for (const id of new Set(hits[reason])) out.set(id, [...(out.get(id) ?? []), reason]);
    }
    return out;
  }

  private async byReservation(reservationIds: string[]): Promise<string[]> {
    if (!reservationIds.length) return [];
    const rows = await this.prisma.$queryRaw<IdRow[]>`
      SELECT a."ticketId" FROM "PuzzelTicketAnalysis" a
      WHERE EXISTS (
        SELECT 1 FROM jsonb_path_query(a."details", '$.reservationSearch.results[*]') r
        WHERE r->>'status' = 'found' AND (
          r->'match'->>'reservationId' = ANY (${reservationIds})
          OR EXISTS (SELECT 1 FROM jsonb_path_query(r, '$.more[*]') m WHERE m->>'reservationId' = ANY (${reservationIds}))
        )
      )
      ORDER BY a."updatedAt" DESC LIMIT ${MAX_IDS}`;
    return rows.map((r) => r.ticketId);
  }

  /** One of the numbers stands in the subject, in an email or in what the analysis read. */
  private async byNumber(numbers: string[]): Promise<string[]> {
    if (!numbers.length) return [];
    const inText = numberPattern(numbers);
    const whole = `^0*(${numbers.join('|')})$`;
    const rows = await this.prisma.$queryRaw<IdRow[]>`
      SELECT t."id" AS "ticketId" FROM "PuzzelTicket" t
      WHERE t."subject" ~* ${inText}
        OR EXISTS (SELECT 1 FROM "PuzzelTicketMessage" m WHERE m."ticketId" = t."id" AND m."bodyText" ~* ${inText})
        OR EXISTS (
          SELECT 1 FROM "PuzzelTicketAnalysis" a, jsonb_path_query(a."details", '$.requests[*].reservation.*') v
          WHERE a."ticketId" = t."id" AND regexp_replace(v #>> '{}', '[^0-9A-Za-z]', '', 'g') ~* ${whole}
        )
      ORDER BY t."lastActivityAt" DESC NULLS LAST LIMIT ${MAX_IDS}`;
    return rows.map((r) => r.ticketId);
  }

  private async bySender(addresses: string[]): Promise<string[]> {
    if (!addresses.length) return [];
    const rows = await this.prisma.$queryRaw<IdRow[]>`
      SELECT DISTINCT m."ticketId" FROM "PuzzelTicketMessage" m
      WHERE m."direction" = 'INBOUND' AND lower(trim(m."fromAddress")) = ANY (${addresses}) LIMIT ${MAX_IDS}`;
    return rows.map((r) => r.ticketId);
  }

  /** The guest is the guest or the sender of the other ticket; "MUSTER, ANNA" is "Anna Muster". */
  private async byGuest(guestNames: string[]): Promise<string[]> {
    const perName = await Promise.all(
      guestNames.map(async (name) => {
        const like = patterns(wordVariants(nameSearchWord(name)));
        const rows = await this.prisma.$queryRaw<(IdRow & { name: string })[]>`
          SELECT a."ticketId", g #>> '{}' AS "name"
          FROM "PuzzelTicketAnalysis" a, jsonb_path_query(a."details", '$.requests[*].reservation.guestName') g
          WHERE g #>> '{}' ILIKE ANY (${like})
          UNION
          SELECT m."ticketId", m."fromName" FROM "PuzzelTicketMessage" m
          WHERE m."direction" = 'INBOUND' AND m."fromName" ILIKE ANY (${like})
          LIMIT ${MAX_NAMES}`;
        return rows.filter((r) => samePerson(r.name, [name]) && samePerson(name, [r.name])).map((r) => r.ticketId);
      }),
    );
    return perName.flat();
  }
}
