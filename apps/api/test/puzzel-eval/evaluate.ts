import {
  emptyReservation,
  normalizeAnalysisDetails,
  type AnalysisDetails,
  type GuestRequest,
  type ReplyKind,
  type ReservationField,
  type ReservationKeys,
  type StoredSearchResult,
} from '../../src/puzzle/puzzel-guest-request';
import type { PuzzelAiInput } from '../../src/puzzle/puzzel-ai.service';
import { isForForwarding } from '../../src/puzzle/puzzel-forward';
import { expectedReplyKind, expectsNoReply, type WrittenReply } from '../../src/puzzle/puzzel-reply';
import { nameWords, referenceKey, type ReservationSource } from '../../src/puzzle/puzzel-reservation-match';
import { searchRequests } from '../../src/puzzle/puzzel-reservation-search.service';
import { newestSender } from '../../src/puzzle/puzzel-sender-check';
import { storedSource } from './emma';
import { STAYS, type StayKey } from './hotel';
import type { ExpectedRequest, Goal, TestMail } from './mails';

/** Runs the test mails (mails.ts) through the search and says how good the result is. */

/**
 * reached: exactly the goal. by_hand: a person still has to pick it, or is
 * offered something although there is nothing. missed: not found.
 * wrong: another reservation was taken, or one was taken where only a person
 * can decide. Must never happen.
 */
export type Verdict = 'reached' | 'by_hand' | 'missed' | 'wrong';

const idOf = (key: StayKey) => STAYS[key].id;

export function judge(goal: Goal, r: StoredSearchResult | undefined): Verdict {
  const offered = r?.status === 'choose' ? r.candidates.map((c) => c.reservationId) : [];
  if (goal === 'nothing') return r?.status === 'found' ? 'wrong' : offered.length ? 'by_hand' : 'reached';
  if ('found' in goal) {
    if (r?.status === 'found') return r.match?.reservationId === idOf(goal.found) ? 'reached' : 'wrong';
    return offered.includes(idOf(goal.found)) ? 'by_hand' : 'missed';
  }
  if (r?.status === 'found') return 'wrong';
  return goal.choose.every((k) => offered.includes(idOf(k))) ? 'reached' : 'missed';
}

export type SearchReport = { mail: string; index: number; expected: ExpectedRequest; result: StoredSearchResult | undefined; verdict: Verdict };

const asRequest = (e: ExpectedRequest): GuestRequest => ({
  action: e.action,
  label: '',
  reservation: { ...emptyReservation(), ...e.reservation },
  changes: [],
  sendTo: null,
  allStays: e.allStays === true,
  question: e.question === true,
});

/** Day of the guest's first mail, as mailDayOf finds it from the stored mails. */
const firstDay = (m: TestMail) => m.mails.filter((x) => x.by !== 'hotel').map((x) => x.sent).sort()[0];

/** Who signs the mail and for which company, as a careful person reads it. */
export const signature = (m: TestMail): AnalysisDetails['sender'] => ({ name: m.signed?.name ?? (m.from.name || null), company: m.signed?.company ?? null });

async function search(m: TestMail, requests: GuestRequest[], signed: AnalysisDetails['sender'], source = storedSource()): Promise<StoredSearchResult[]> {
  const inbound = m.mails.flatMap((x, i) => (x.by === 'hotel' ? [] : [{ puzzelEmailId: i, direction: 'INBOUND', fromName: m.from.name || null, fromAddress: m.from.address, bodyText: x.body, bodyHtml: null }]));
  return searchRequests(source, requests, firstDay(m), newestSender(inbound, signed));
}

/** The search alone: with the details a careful person reads in the mail. */
export async function evaluateSearch(mails: TestMail[], source: () => ReservationSource = storedSource): Promise<SearchReport[]> {
  const out: SearchReport[] = [];
  for (const m of mails) {
    const results = await search(m, m.requests.map(asRequest), signature(m), source());
    m.requests.forEach((expected, index) => out.push({ mail: m.id, index, expected, result: results[index], verdict: judge(expected.goal, results[index]) }));
  }
  return out;
}

// ---------------------------------------------------------------------------
// With the analysis
// ---------------------------------------------------------------------------

export type AiReport = {
  mail: string;
  /** Set when the analysis failed; everything else is then empty. */
  error: string | null;
  topicOk: boolean;
  topics: string[];
  /** Reservations the analysis wrote down, and how many there are. */
  requests: { read: number; expected: number };
  /** Details of the mail that the analysis missed or read differently. */
  differences: string[];
  fields: { right: number; expected: number };
  search: SearchReport[];
  /** With a reply writer: what it wrote, and the kind that follows from the search (null: only the mail can tell). */
  reply?: { kind: ReplyKind; expected: ReplyKind | null; text: string | null };
};

type Analyze = (input: PuzzelAiInput, m: TestMail) => Promise<{ category?: string; details: unknown }>;
type WriteReply = (input: PuzzelAiInput, details: AnalysisDetails, m: TestMail) => Promise<WrittenReply>;

/** One mail as the sync hands it to the analysis. */
export const aiInput = (m: TestMail): PuzzelAiInput => ({
  hotelName: 'Prize by Radisson Bern City',
  reference: '100001',
  subject: m.subject,
  teamName: 'PZ | Billing Bern',
  today: m.mails[m.mails.length - 1].sent,
  messages: m.mails.map((x) => ({
    direction: x.by === 'hotel' ? 'OUTBOUND' : 'INBOUND',
    sentAtText: `${x.sent} 10:15`,
    fromName: x.by === 'hotel' ? 'Prize by Radisson Bern City' : m.from.name || null,
    fromAddress: x.by === 'hotel' ? 'billing@example.com' : m.from.address,
    subject: m.subject,
    bodyText: x.body,
    attachmentCount: 0,
  })),
});

const sorted = (s: string) => nameWords(s).sort().join(' ');
function sameValue(field: ReservationField, a: string, b: string | null): boolean {
  if (!b) return false;
  if (field === 'guestName' || field === 'companyName') return sorted(a) === sorted(b);
  if (field === 'otherGuestNames') return a.split(';').every((n) => sorted(b).includes(sorted(n)));
  if (field.endsWith('Number') || field === 'bookingReference') return referenceKey(a) === referenceKey(b);
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** How much of what a person reads the analysis has too; to put its entries in the right order. */
const overlap = (e: ExpectedRequest, r: ReservationKeys) =>
  (Object.entries(e.reservation) as [ReservationField, string][]).filter(([f, v]) => sameValue(f, v, r[f])).length;

/** Fields that only repeat another one in the guest's own words. */
const NOT_COMPARED: readonly ReservationField[] = ['datesText', 'bookingPlatform'];

/** The whole way: analysis (a function, so a test can hand in a fake one), then the search with what it wrote, then the reply if wanted. */
export async function evaluateWithAi(mails: TestMail[], analyze: Analyze, writeReply?: WriteReply, source: () => ReservationSource = storedSource): Promise<AiReport[]> {
  const out: AiReport[] = [];
  for (const m of mails) {
    let details: AnalysisDetails;
    let category = '';
    try {
      const analysis = await analyze(aiInput(m), m);
      category = analysis.category ?? '';
      details = normalizeAnalysisDetails(analysis.details);
    } catch (e) {
      out.push({
        mail: m.id,
        error: e instanceof Error ? e.message : String(e),
        topicOk: false,
        topics: [],
        requests: { read: 0, expected: m.requests.length },
        differences: [],
        fields: { right: 0, expected: 0 },
        search: m.requests.map((expected, index) => ({ mail: m.id, index, expected, result: undefined, verdict: 'missed' })),
      });
      continue;
    }
    const results = await search(m, details.requests, details.sender, source());
    const report: AiReport = {
      mail: m.id,
      error: null,
      topicOk: details.topics.includes(m.topic),
      topics: details.topics,
      requests: { read: details.requests.length, expected: m.requests.length },
      differences: [],
      fields: { right: 0, expected: 0 },
      search: [],
    };
    // Each reservation of the mail gets the entry of the analysis that fits it best, best pairs first.
    const entryOf = new Map<number, number>();
    const pairs = m.requests
      .flatMap((e, index) => details.requests.map((r, i) => ({ index, i, fit: overlap(e, r.reservation) })))
      .sort((a, b) => b.fit - a.fit || a.index - b.index || a.i - b.i);
    for (const p of pairs) if (!entryOf.has(p.index) && ![...entryOf.values()].includes(p.i)) entryOf.set(p.index, p.i);
    m.requests.forEach((expected, index) => {
      const i = entryOf.get(index);
      const read = i === undefined ? emptyReservation() : details.requests[i].reservation;
      const entry = i === undefined ? null : details.requests[i];
      if (entry && entry.action !== expected.action) report.differences.push(`action: "${expected.action}" gelesen als "${entry.action}"`);
      if (entry && entry.question !== (expected.question === true)) report.differences.push(`question: ${expected.question === true} gelesen als ${entry.question}`);
      for (const [field, value] of Object.entries(expected.reservation) as [ReservationField, string][]) {
        if (NOT_COMPARED.includes(field)) continue;
        report.fields.expected++;
        if (sameValue(field, value, read[field])) report.fields.right++;
        else report.differences.push(`${field}: "${value}" gelesen als "${read[field] ?? ''}"`);
      }
      const result = i === undefined ? undefined : results[i];
      report.search.push({ mail: m.id, index, expected, result, verdict: judge(expected.goal, result) });
    });
    if (writeReply && !expectsNoReply(category, details) && !isForForwarding(category, details)) {
      const searched = { ...details, reservationSearch: { searchedAt: '', source: '', mailDay: firstDay(m), results } };
      try {
        report.reply = { ...(await writeReply(aiInput(m), searched, m)), expected: expectedReplyKind(searched) };
      } catch (e) {
        report.error = `Antwort: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
    out.push(report);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

export function countVerdicts(reports: SearchReport[]): Record<Verdict, number> {
  const n: Record<Verdict, number> = { reached: 0, by_hand: 0, missed: 0, wrong: 0 };
  for (const r of reports) n[r.verdict]++;
  return n;
}

/** German, for the terminal. */
export function searchSummary(reports: SearchReport[]): string {
  const n = countVerdicts(reports);
  const lines = [`Reservierungen: ${reports.length} · richtig ${n.reached} · nur von Hand ${n.by_hand} · nicht gefunden ${n.missed} · FALSCH ${n.wrong}`];
  for (const r of reports) {
    if (r.verdict === 'reached') continue;
    lines.push(`  ${r.verdict.padEnd(8)} ${r.mail}${r.index ? `#${r.index + 1}` : ''}${r.expected.later ? ` (${r.expected.later})` : ''}: ${r.result?.note ?? 'nicht gesucht'}`);
  }
  return lines.join('\n');
}

/** German, for the terminal: how well the analysis read the mails, then what the search made of it. */
export function aiSummary(reports: AiReport[]): string {
  const ok = reports.filter((r) => !r.error);
  const right = ok.reduce((n, r) => n + r.fields.right, 0);
  const expected = ok.reduce((n, r) => n + r.fields.expected, 0);
  const lines = [
    `Mails: ${reports.length} · Analyse fehlgeschlagen: ${reports.length - ok.length}`,
    `Thema richtig: ${ok.filter((r) => r.topicOk).length}/${ok.length} · Zahl der Reservierungen richtig: ${ok.filter((r) => r.requests.read === r.requests.expected).length}/${ok.length} · Angaben richtig: ${right}/${expected}`,
  ];
  for (const r of reports) {
    const notes = [
      r.error && `Fehler: ${r.error}`,
      !r.error && !r.topicOk && `Themen: ${r.topics.join(', ') || 'keine'}`,
      !r.error && r.requests.read !== r.requests.expected && `${r.requests.read} statt ${r.requests.expected} Reservierungen`,
      ...r.differences,
      r.reply?.expected && r.reply.kind !== r.reply.expected && `Antwort ${r.reply.kind} statt ${r.reply.expected}`,
    ].filter(Boolean);
    if (notes.length) lines.push(`  ${r.mail}: ${notes.join('; ')}`);
  }
  const replies = reports.filter((r) => r.reply);
  if (replies.length) {
    const judged = replies.filter((r) => r.reply!.expected);
    lines.push(`Antworten: ${replies.length} · Art wie erwartet: ${judged.filter((r) => r.reply!.kind === r.reply!.expected).length}/${judged.length}`);
    for (const r of replies) lines.push('', `--- ${r.mail} (${r.reply!.kind})`, r.reply!.text ?? '(kein Text)');
  }
  return [...lines, '', searchSummary(reports.flatMap((r) => r.search))].join('\n');
}
