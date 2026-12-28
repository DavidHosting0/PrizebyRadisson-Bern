import { PrismaClient, ReceptionHandoverShift } from '@prisma/client';

type SeedTask = { code: string; label: string };

const NIGHT_TASKS: SeedTask[] = [
  {
    code: 'handover_late',
    label: 'Übergabe Spätschicht entgegennehmen',
  },
  {
    code: 'remaining_checkins',
    label: 'Restliche Check-ins durchführen',
  },
  {
    code: 'open_amounts',
    label: 'Offene Beträge prüfen',
  },
  {
    code: 'vacuum',
    label: 'Saugen (alles)',
  },
  {
    code: 'clean_lobby',
    label: 'Lobby fegen und wischen',
  },
  {
    code: 'mop',
    label: 'Moppen (alles)',
  },
  {
    code: 'clean_coffee_machines',
    label: 'Kaffeemaschinen reinigen (Lobby + Lobby-Bar)',
  },
  {
    code: 'trash',
    label: 'Müll wegbringen und Mülltüten wechseln',
  },
  {
    code: 'refill_drinks',
    label: 'Getränke auffüllen',
  },
  {
    code: 'cleaning_cloths',
    label: 'Lumpen auffüllen (wenn möglich waschen)',
  },
  {
    code: 'clean_bar',
    label: 'Bar reinigen (alles auseinandernehmen)',
  },
  {
    code: 'night_audit',
    label: 'Night Audit: Geschäftstag in Emma umschalten',
  },
  {
    code: 'print_breakfast_list',
    label: 'Frühstücksliste drucken',
  },
  {
    code: 'print_housekeeping_lists',
    label: 'Housekeeping-Listen drucken',
  },
  {
    code: 'print_hotel_lists',
    label: 'Hotel-Listen drucken (Inhouse, Anreisen, Abreisen)',
  },
  {
    code: 'prepare_arrival_check',
    label: 'Arrival Check vorbereiten',
  },
  {
    code: 'empty_trolley',
    label: 'Wagen leeren',
  },
  {
    code: 'breakfast',
    label: 'Frühstück vorbereiten / kontrollieren',
  },
  {
    code: 'dishes',
    label: 'Geschirr spülen',
  },
  {
    code: 'used_glass',
    label: 'Altglas runterbringen',
  },
  {
    code: 'key_log',
    label: 'Schlüsselprotokoll führen — alle Schlüssel zurück?',
  },
  {
    code: 'puzzle_requests',
    label: 'Puzzel: mind. 5 Anfragen pro Person beantworten',
  },
  {
    code: 'prepare_front_office',
    label: 'Front Office für den Frühdienst vorbereiten',
  },
];

const MORNING_TASKS: SeedTask[] = [
  {
    code: 'handover_night',
    label: 'Übergabe Nachtschicht entgegennehmen',
  },
  {
    code: 'start_arrival_check',
    label: 'Anreisecheck starten und manuelle Reservierungen überprüfen',
  },
  {
    code: 'lobby_light',
    label: 'Licht in der Lobby korrekt einstellen',
  },
  {
    code: 'check_handover_notes',
    label: 'Übergabe in Hotelkit und PrizeBern überprüfen',
  },
  {
    code: 'alarm_system',
    label: 'Alarmanlage prüfen: Leuchtet das Männchen für «Person vor Ort»?',
  },
  {
    code: 'check_coffee_machine',
    label: 'Kaffeemaschine prüfen: sauber und vollständig (Milch, Tassen usw.)',
  },
  {
    code: 'checkout_folios',
    label: 'Check-outs durchführen — alle Folios bezahlt?',
  },
  {
    code: 'keep_fo_clean',
    label: 'Front Office und Lobby-Bar sauber halten',
  },
  {
    code: 'clean_tables',
    label: 'Tische reinigen',
  },
  {
    code: 'ashtrays',
    label: 'Aschenbecher draussen prüfen und reinigen',
  },
  {
    code: 'charge_breakfast_parking',
    label: 'Frühstück und Parkplatz verrechnen',
  },
  {
    code: 'assign_day_use',
    label: 'Day-Use-Zimmer zuweisen',
  },
  {
    code: 'post_day_plan',
    label: 'Tagesplan in Hotelkit posten',
  },
  {
    code: 'assign_todays_rooms',
    label: 'Zimmer für heute zuteilen (längste Aufenthalte weiter oben, 3 Personen in 08er- und 11er-Zimmer usw.)',
  },
  {
    code: 'prepare_vip',
    label: 'Premium- und VIP-Gäste vorbereiten: Meldescheine, Keycards, VIP-Treatment, Zimmer zuteilen (falls frei)',
  },
  {
    code: 'group_arrivals',
    label: 'Housekeeping über Gruppenanreisen informieren (falls vorhanden)',
  },
  {
    code: 'kiosk_stand',
    label: 'Kioske sauber und gefüllt halten und desinfizieren',
  },
  {
    code: 'puzzle_requests',
    label: 'Puzzel: mind. 5 Anfragen pro Person beantworten',
  },
  {
    code: 'bern_city_mail',
    label: 'Bern-City-E-Mails auf neue Gästeanfragen prüfen und beantworten',
  },
  {
    code: 'okay_app',
    label: 'Oaky: Gästewünsche prüfen und beantworten',
  },
  {
    code: 'mailbox',
    label: 'Briefkasten auf Post und Pakete prüfen',
  },
];

const LATE_TASKS: SeedTask[] = [
  {
    code: 'handover_morning',
    label: 'Übergabe Frühschicht entgegennehmen',
  },
  {
    code: 'checkin_checkout',
    label: 'Check-in und Check-out durchführen',
  },
  {
    code: 'check_auto_assignment',
    label: 'Automatische Zimmeraufteilung überprüfen',
  },
  {
    code: 'keep_fo_tidy',
    label: 'Front Office sauber und ordentlich halten',
  },
  {
    code: 'check_cleanliness',
    label: 'Lobby auf Sauberkeit prüfen, sichtbaren Schmutz reinigen',
  },
  {
    code: 'clean_tables',
    label: 'Tische reinigen',
  },
  {
    code: 'coffee_station',
    label: 'Kaffeestation auffüllen und reinigen',
  },
  {
    code: 'water_station',
    label: 'Wasserstation auffüllen und reinigen',
  },
  {
    code: 'wash_cups',
    label: 'Tassen spülen',
  },
  {
    code: 'smoking_area',
    label: 'Raucherbereich sauber halten',
  },
  {
    code: 'ashtrays',
    label: 'Aschenbecher draussen prüfen und reinigen',
  },
  {
    code: 'lights_candles',
    label: 'Lichter dimmen und Kerzen an',
  },
  {
    code: 'bern_city_mail',
    label: 'Bern-City-E-Mails auf neue Gästeanfragen prüfen und beantworten',
  },
  {
    code: 'puzzle_requests',
    label: 'Puzzel: mind. 5 Anfragen pro Person beantworten',
  },
  {
    code: 'okay_app',
    label: 'Oaky: Gästewünsche prüfen und beantworten',
  },
  {
    code: 'guest_profiles',
    label: 'Alle Gästeprofile erstellt?',
  },
  {
    code: 'guests_enrolled',
    label: 'Alle Gäste enrolled?',
  },
  {
    code: 'all_paid',
    label: 'Alles bezahlt? Sonst Zimmerkarte sperren, Karte ins Zimmer bringen und Nachtschicht informieren',
  },
  {
    code: 'print_final_lists',
    label: 'Finale Anreise- und Inhouse-Liste drucken',
  },
];

export const SHIFT_TASKS: Record<ReceptionHandoverShift, SeedTask[]> = {
  NIGHT: NIGHT_TASKS,
  MORNING: MORNING_TASKS,
  LATE: LATE_TASKS,
};

export async function seedShiftHandover(prisma: PrismaClient) {
  for (const shift of Object.keys(SHIFT_TASKS) as ReceptionHandoverShift[]) {
    const tasks = SHIFT_TASKS[shift];
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      await prisma.shiftHandoverTemplateTask.upsert({
        where: { shift_code: { shift, code: t.code } },
        create: {
          shift,
          code: t.code,
          label: t.label,
          sortOrder: i,
        },
        update: { label: t.label, sortOrder: i },
      });
    }
  }

  // Local calendar day as UTC midnight (DATE column), same as ensureState() in ShiftHandoverService.
  const now = new Date();
  await prisma.shiftHandoverState.upsert({
    where: { id: 'singleton' },
    create: {
      id: 'singleton',
      activeShift: ReceptionHandoverShift.NIGHT,
      activeDate: new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())),
      completions: {},
    },
    update: {},
  });
}
