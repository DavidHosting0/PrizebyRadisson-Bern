import { resolveLocale, type SupportedLocale } from '@housekeeping/shared';

/** Plural forms by Intl.PluralRules category; a missing category falls back to `other`. */
type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string; zero?: string };

type RawStrings = {
  label: string;
  pollLabel: string;
  pollBadge: string;
  pollMultipleHint: string;
  closeIn: string;
  gotIt: string;
  close: string;
  byAuthor: string;
  end: string;
  endConfirm: string;
  voteFailed: string;
  remainingDays: Forms;
  remainingHours: Forms;
  remainingMinutes: Forms;
  voters: Forms;
};

export type AnnouncementUiStrings = {
  locale: SupportedLocale;
  label: string;
  pollLabel: string;
  pollBadge: string;
  pollMultipleHint: string;
  closeIn: (seconds: number) => string;
  gotIt: string;
  close: string;
  byAuthor: (name: string) => string;
  end: string;
  endConfirm: string;
  voteFailed: string;
  remainingDays: (count: number) => string;
  remainingHours: (count: number) => string;
  remainingMinutes: (count: number) => string;
  voters: (count: number) => string;
};

/** Same wording as the website (`chat.announcement` in apps/web/messages). */
const STRINGS: Record<SupportedLocale, RawStrings> = {
  de: {
    label: 'Ankündigung',
    pollLabel: 'Abstimmung',
    pollBadge: 'Abstimmung',
    pollMultipleHint: 'mehrere Antworten möglich',
    closeIn: 'Schließen in {seconds}',
    gotIt: 'Verstanden',
    close: 'Schließen',
    byAuthor: 'von {name}',
    end: 'Ankündigung beenden',
    endConfirm: 'Wirklich beenden?',
    voteFailed: 'Stimme konnte nicht gespeichert werden',
    remainingDays: { one: 'noch # Tag', other: 'noch # Tage' },
    remainingHours: { one: 'noch # Stunde', other: 'noch # Stunden' },
    remainingMinutes: { one: 'noch # Minute', other: 'noch # Minuten' },
    voters: { zero: 'Noch keine Stimmen', one: '# Person hat abgestimmt', other: '# Personen haben abgestimmt' },
  },
  en: {
    label: 'Announcement',
    pollLabel: 'Poll',
    pollBadge: 'Poll',
    pollMultipleHint: 'more than one answer allowed',
    closeIn: 'Close in {seconds}',
    gotIt: 'Got it',
    close: 'Close',
    byAuthor: 'by {name}',
    end: 'End announcement',
    endConfirm: 'End it now?',
    voteFailed: "Your vote couldn't be saved",
    remainingDays: { one: '# day left', other: '# days left' },
    remainingHours: { one: '# hour left', other: '# hours left' },
    remainingMinutes: { one: '# minute left', other: '# minutes left' },
    voters: { zero: 'No votes yet', one: '# person voted', other: '# people voted' },
  },
  es: {
    label: 'Anuncio',
    pollLabel: 'Votación',
    pollBadge: 'Votación',
    pollMultipleHint: 'se permiten varias respuestas',
    closeIn: 'Cerrar en {seconds}',
    gotIt: 'Entendido',
    close: 'Cerrar',
    byAuthor: 'de {name}',
    end: 'Terminar anuncio',
    endConfirm: '¿Terminar ahora?',
    voteFailed: 'No se pudo guardar tu voto',
    remainingDays: { one: 'queda # día', other: 'quedan # días' },
    remainingHours: { one: 'queda # hora', other: 'quedan # horas' },
    remainingMinutes: { one: 'queda # minuto', other: 'quedan # minutos' },
    voters: { zero: 'Todavía no hay votos', one: '# persona ha votado', other: '# personas han votado' },
  },
  pl: {
    label: 'Ogłoszenie',
    pollLabel: 'Głosowanie',
    pollBadge: 'Głosowanie',
    pollMultipleHint: 'można wybrać kilka odpowiedzi',
    closeIn: 'Zamknij za {seconds}',
    gotIt: 'Rozumiem',
    close: 'Zamknij',
    byAuthor: 'od {name}',
    end: 'Zakończ ogłoszenie',
    endConfirm: 'Na pewno zakończyć?',
    voteFailed: 'Nie udało się zapisać głosu',
    remainingDays: { one: 'jeszcze # dzień', other: 'jeszcze # dni' },
    remainingHours: { one: 'jeszcze # godzina', few: 'jeszcze # godziny', other: 'jeszcze # godzin' },
    remainingMinutes: { one: 'jeszcze # minuta', few: 'jeszcze # minuty', other: 'jeszcze # minut' },
    voters: {
      zero: 'Jeszcze brak głosów',
      one: '# osoba zagłosowała',
      few: '# osoby zagłosowały',
      other: '# osób zagłosowało',
    },
  },
  pt: {
    label: 'Anúncio',
    pollLabel: 'Votação',
    pollBadge: 'Votação',
    pollMultipleHint: 'várias respostas permitidas',
    closeIn: 'Fechar em {seconds}',
    gotIt: 'Entendido',
    close: 'Fechar',
    byAuthor: 'de {name}',
    end: 'Terminar anúncio',
    endConfirm: 'Terminar agora?',
    voteFailed: 'Não foi possível guardar o teu voto',
    remainingDays: { one: 'falta # dia', other: 'faltam # dias' },
    remainingHours: { one: 'falta # hora', other: 'faltam # horas' },
    remainingMinutes: { one: 'falta # minuto', other: 'faltam # minutos' },
    voters: { zero: 'Ainda sem votos', one: '# pessoa votou', other: '# pessoas votaram' },
  },
  tr: {
    label: 'Duyuru',
    pollLabel: 'Oylama',
    pollBadge: 'Oylama',
    pollMultipleHint: 'birden fazla cevap seçilebilir',
    closeIn: '{seconds} sn sonra kapat',
    gotIt: 'Anladım',
    close: 'Kapat',
    byAuthor: '{name} tarafından',
    end: 'Duyuruyu bitir',
    endConfirm: 'Şimdi bitirilsin mi?',
    voteFailed: 'Oyun kaydedilemedi',
    remainingDays: { other: '# gün kaldı' },
    remainingHours: { other: '# saat kaldı' },
    remainingMinutes: { other: '# dakika kaldı' },
    voters: { zero: 'Henüz oy yok', other: '# kişi oy verdi' },
  },
  uk: {
    label: 'Оголошення',
    pollLabel: 'Голосування',
    pollBadge: 'Голосування',
    pollMultipleHint: 'можна вибрати кілька відповідей',
    closeIn: 'Закрити через {seconds}',
    gotIt: 'Зрозуміло',
    close: 'Закрити',
    byAuthor: 'від {name}',
    end: 'Завершити оголошення',
    endConfirm: 'Завершити зараз?',
    voteFailed: 'Не вдалося зберегти голос',
    remainingDays: { one: 'ще # день', few: 'ще # дні', other: 'ще # днів' },
    remainingHours: { one: 'ще # година', few: 'ще # години', other: 'ще # годин' },
    remainingMinutes: { one: 'ще # хвилина', few: 'ще # хвилини', other: 'ще # хвилин' },
    voters: {
      zero: 'Ще немає голосів',
      one: '# людина проголосувала',
      few: '# людини проголосували',
      other: '# людей проголосували',
    },
  },
};

function plural(locale: SupportedLocale, forms: Forms) {
  const rules = new Intl.PluralRules(locale);
  return (count: number) => {
    const text = count === 0 && forms.zero ? forms.zero : (forms[rules.select(count)] ?? forms.other);
    return text.replace('#', String(count));
  };
}

export function announcementUi(preferredLocale?: string | null): AnnouncementUiStrings {
  const locale = resolveLocale(preferredLocale);
  const s = STRINGS[locale];
  return {
    locale,
    label: s.label,
    pollLabel: s.pollLabel,
    pollBadge: s.pollBadge,
    pollMultipleHint: s.pollMultipleHint,
    closeIn: (seconds) => s.closeIn.replace('{seconds}', String(seconds)),
    gotIt: s.gotIt,
    close: s.close,
    byAuthor: (name) => s.byAuthor.replace('{name}', name),
    end: s.end,
    endConfirm: s.endConfirm,
    voteFailed: s.voteFailed,
    remainingDays: plural(locale, s.remainingDays),
    remainingHours: plural(locale, s.remainingHours),
    remainingMinutes: plural(locale, s.remainingMinutes),
    voters: plural(locale, s.voters),
  };
}
