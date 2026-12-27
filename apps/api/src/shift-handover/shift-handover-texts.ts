import type { SupportedLocale } from '@housekeeping/shared';

/** What the checklist answers when something does not work. */
type Messages = {
  wrongName: (shift: string) => string;
  essentialOpen: (count: number, tasks: string) => string;
  /** Someone else handed over, or an admin changed the tasks. */
  listChanged: string;
};

export const HANDOVER_MESSAGES: Record<SupportedLocale, Messages> = {
  de: {
    wrongName: (shift) => `Bestätigung fehlgeschlagen. Erwartet: „${shift}“`,
    essentialOpen: (count, tasks) => `Schichtübergabe blockiert: ${count} Pflichtaufgabe(n) offen — ${tasks}`,
    listChanged: 'Die Liste hat sich inzwischen geändert. Bitte nochmals prüfen.',
  },
  en: {
    wrongName: (shift) => `Confirmation failed. Expected: “${shift}”`,
    essentialOpen: (count, tasks) => `Handover blocked: ${count} required task(s) open — ${tasks}`,
    listChanged: 'The list has changed in the meantime. Please check it again.',
  },
  pt: {
    wrongName: (shift) => `A confirmação falhou. Esperado: “${shift}”`,
    essentialOpen: (count, tasks) => `Passagem bloqueada: ${count} tarefa(s) obrigatória(s) em aberto — ${tasks}`,
    listChanged: 'A lista foi alterada entretanto. Verifique-a de novo.',
  },
  es: {
    wrongName: (shift) => `Confirmación fallida. Se esperaba: “${shift}”`,
    essentialOpen: (count, tasks) => `Cambio de turno bloqueado: ${count} tarea(s) obligatoria(s) abierta(s) — ${tasks}`,
    listChanged: 'La lista ha cambiado entretanto. Revísela de nuevo.',
  },
  tr: {
    wrongName: (shift) => `Onay başarısız. Beklenen: “${shift}”`,
    essentialOpen: (count, tasks) => `Devir engellendi: ${count} zorunlu görev açık — ${tasks}`,
    listChanged: 'Liste bu arada değişti. Lütfen yeniden kontrol edin.',
  },
  uk: {
    wrongName: (shift) => `Не вдалося підтвердити. Очікувалося: «${shift}»`,
    essentialOpen: (count, tasks) => `Передачу заблоковано: відкритих обов’язкових завдань: ${count} — ${tasks}`,
    listChanged: 'Список тим часом змінився. Перевірте його ще раз.',
  },
  pl: {
    wrongName: (shift) => `Potwierdzenie nie powiodło się. Oczekiwano: „${shift}”`,
    essentialOpen: (count, tasks) => `Przekazanie zablokowane: otwarte zadania wymagane: ${count} — ${tasks}`,
    listChanged: 'Lista zmieniła się w międzyczasie. Sprawdź ją jeszcze raz.',
  },
};
