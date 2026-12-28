import type { SupportedLocale } from '@housekeeping/shared';

/** What the checklist answers when something does not work. */
type Messages = {
  wrongName: (shift: string) => string;
  /** Someone else handed over, or an admin changed the tasks. */
  listChanged: string;
};

export const HANDOVER_MESSAGES: Record<SupportedLocale, Messages> = {
  de: {
    wrongName: (shift) => `Bestätigung fehlgeschlagen. Erwartet: „${shift}“`,
    listChanged: 'Die Liste hat sich inzwischen geändert. Bitte nochmals prüfen.',
  },
  en: {
    wrongName: (shift) => `Confirmation failed. Expected: “${shift}”`,
    listChanged: 'The list has changed in the meantime. Please check it again.',
  },
  pt: {
    wrongName: (shift) => `A confirmação falhou. Esperado: “${shift}”`,
    listChanged: 'A lista foi alterada entretanto. Verifique-a de novo.',
  },
  es: {
    wrongName: (shift) => `Confirmación fallida. Se esperaba: “${shift}”`,
    listChanged: 'La lista ha cambiado entretanto. Revísela de nuevo.',
  },
  tr: {
    wrongName: (shift) => `Onay başarısız. Beklenen: “${shift}”`,
    listChanged: 'Liste bu arada değişti. Lütfen yeniden kontrol edin.',
  },
  uk: {
    wrongName: (shift) => `Не вдалося підтвердити. Очікувалося: «${shift}»`,
    listChanged: 'Список тим часом змінився. Перевірте його ще раз.',
  },
  pl: {
    wrongName: (shift) => `Potwierdzenie nie powiodło się. Oczekiwano: „${shift}”`,
    listChanged: 'Lista zmieniła się w międzyczasie. Sprawdź ją jeszcze raz.',
  },
};
