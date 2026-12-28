'use client';

import type { FrontOfficeBackupOverview } from '@housekeeping/shared';
import { formatAge, formatTimestamp } from '@/lib/format-age';
import { backupFolioSplit, backupGuestName } from './backup-row-text';

type Props = {
  data: FrontOfficeBackupOverview;
  locale: string;
};

/**
 * The page layout is dark, as high as the screen and scrolls inside. On paper only the report
 * and the elements around it stay, and those lose their height limit, background and spacing.
 */
const PRINT_CSS = `
  @media print {
    @page { margin: 14mm; }
    :root { color-scheme: light !important; }
    body *:not(:has([data-backup-print]), [data-backup-print], [data-backup-print] *) {
      display: none !important;
    }
    :is(html, body, body *):has([data-backup-print]) {
      display: block !important;
      position: static !important;
      width: auto !important;
      max-width: none !important;
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      overflow: visible !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #fff !important;
    }
    [data-backup-print] { margin: 0 !important; color: #000; }
    [data-backup-print] .border-black { border-color: #000; }
    [data-backup-print] h2 { break-after: avoid; }
    [data-backup-print] tr { break-inside: avoid; }
  }
`;

export function FrontOfficeBackupPrint({ data, locale }: Props) {
  // Ages count from "Generated", so they stay right on a report printed while the server is away.
  const generated = new Date(data.freshness.generatedAt).getTime();
  const age = (iso: string | null) => formatAge(iso, locale, generated);

  return (
    <div data-backup-print className="hidden print:block">
      <style>{PRINT_CSS}</style>

      <header className="mb-8 border-b-4 border-black pb-4">
        <h1 className="text-2xl font-black uppercase tracking-wide text-black">
          EMMA IS DOWN — MANUAL BACKUP REPORT
        </h1>
        <p className="mt-3 text-sm font-bold uppercase text-red-700">
          Emergency fallback — do not treat this as live PMS data
        </p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-black">
          This document was generated from cached PrizeBern data while EMMA is unreachable.
          Verify every room status, guest name, and outstanding balance manually before acting.
          Do not check guests in or out in EMMA until connectivity is restored.
        </p>
        <p className="mt-3 text-xs text-gray-700">
          Generated {formatTimestamp(data.freshness.generatedAt, locale)} · Reservations cache{' '}
          {age(data.freshness.reservationsLastSyncedAt)} · Room status sync{' '}
          {age(data.freshness.roomsLastStatusSyncedAt ?? data.freshness.roomsNewestEmmaSyncedAt)} ·
          Oldest room EMMA data {age(data.freshness.roomsOldestEmmaSyncedAt)}
        </p>
        <p className="mt-1 text-xs text-gray-700">
          Balance: “—” means not known, not zero. Folio 1 is paid by the guest, the others usually by the
          company or the booking portal.
        </p>
      </header>

      <section className="mb-8">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">Room cleanliness</h2>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-black">
              <th className="py-1 text-left">Room</th>
              <th className="py-1 text-left">Status</th>
              <th className="py-1 text-left">EMMA</th>
              <th className="py-1 text-left">Age</th>
            </tr>
          </thead>
          <tbody>
            {data.rooms.map((room) => (
              <tr key={room.roomId} className="border-b border-gray-300">
                <td className="py-1 font-semibold">{room.roomNumber}</td>
                <td className="py-1">{room.derivedStatus}</td>
                <td className="py-1">{room.emmaStatusCode ?? '—'}</td>
                <td className="py-1">{age(room.emmaSyncedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">
          Checked in (in house) — outstanding balance
        </h2>
        <PrintReservationTable rows={data.checkedIn} age={age} />
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">
          Pending check-in — outstanding balance
        </h2>
        <PrintReservationTable rows={data.pendingCheckIn} age={age} />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">Shared rooms</h2>
        {data.sharedRooms.length === 0 ? (
          <p className="text-xs text-gray-600">No shared rooms detected in cache.</p>
        ) : (
          data.sharedRooms.map((group) => (
            <div key={group.roomNumber} className="mb-4 break-inside-avoid">
              <p className="text-xs font-bold">Room {group.roomNumber}</p>
              <PrintReservationTable rows={group.reservations} age={age} embedded />
            </div>
          ))
        )}
      </section>
    </div>
  );
}

function PrintReservationTable({
  rows,
  age,
  embedded,
}: {
  rows: FrontOfficeBackupOverview['checkedIn'];
  age: (iso: string | null) => string;
  embedded?: boolean;
}) {
  return (
    <table className={`w-full border-collapse text-xs ${embedded ? 'mt-1' : ''}`}>
      <thead>
        <tr className="border-b border-black">
          <th className="py-1 text-left">Guest</th>
          <th className="py-1 text-left">Room</th>
          <th className="py-1 text-left">Arrival</th>
          <th className="py-1 text-left">Departure</th>
          <th className="py-1 text-left">Balance</th>
          <th className="py-1 text-left">Balance age</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-gray-300">
            <td className="py-1">{backupGuestName(row)}</td>
            <td className="py-1">{row.roomNumber ?? '—'}</td>
            <td className="py-1">{row.arrivalDate}</td>
            <td className="py-1">{row.departureDate}</td>
            <td className="py-1 font-semibold">
              {row.balance ?? '—'}
              {row.balanceFolios.length > 0 ? (
                <span className="block font-normal">{backupFolioSplit(row)}</span>
              ) : null}
            </td>
            <td className="py-1">{age(row.balanceFetchedAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
