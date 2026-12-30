import type { PrismaService } from '../prisma/prisma.service';
import { EMMA_HOTEL_TIMEZONE } from '../emma/emma-odata-client';
import { addDaysIso, hotelMidnightUtc, type MorningBriefShiftInput } from './morning-brief';

/** The shift plan of one hotel day: every shift that starts on it, with the person who works it. */
export async function plannedShifts(prisma: PrismaService, dateIso: string): Promise<MorningBriefShiftInput[]> {
  const from = hotelMidnightUtc(dateIso, EMMA_HOTEL_TIMEZONE);
  const to = hotelMidnightUtc(addDaysIso(dateIso, 1), EMMA_HOTEL_TIMEZONE);
  const rows = await prisma.shift.findMany({
    where: { startsAt: { gte: from, lt: to }, user: { isActive: true } },
    orderBy: [{ startsAt: 'asc' }],
    select: {
      startsAt: true,
      endsAt: true,
      label: true,
      note: true,
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          titlePrefix: true,
          plannedAsCleaner: true,
          roleAssignments: { select: { role: { select: { name: true } } } },
        },
      },
    },
  });
  return rows.map(({ startsAt, endsAt, label, note, user }) => ({
    startsAt,
    endsAt,
    label,
    note,
    person: {
      id: user.id,
      name: user.name,
      role: user.role,
      titlePrefix: user.titlePrefix ?? null,
      plannedAsCleaner: user.plannedAsCleaner,
      roleNames: user.roleAssignments.map((a) => a.role.name),
    },
  }));
}
