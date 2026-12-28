import type { RoomDamageType } from '@prisma/client';
import {
  DEFAULT_LOCALE,
  resolveLocale,
  type SupportedLocale,
} from '@housekeeping/shared';

/** Same labels as `damage` in the website's messages. */
type DamageTypeKey = `damage_${RoomDamageType}`;

/** The kinds of service requests from the seed. Same labels as `requestTypes` in the website's messages. */
const REQUEST_TYPES = ['pillows', 'blanket', 'towels', 'room_cleaning', 'other'] as const;
type RequestTypeCode = (typeof REQUEST_TYPES)[number];
type RequestTypeKey = `requestType_${RequestTypeCode}`;

export function isKnownRequestType(code: string): code is RequestTypeCode {
  return (REQUEST_TYPES as readonly string[]).includes(code);
}

export type NotificationMessageKey =
  | 'teamChatMention'
  | 'teamChatMentionOther'
  | 'teamChatMessage'
  | 'teamChatMentionBody'
  | 'teamChatPhoto'
  | 'serviceRequestCreated'
  | 'serviceRequestNote'
  | 'serviceRequestUrgentOpen'
  | 'serviceRequestUrgentOpenBody'
  | 'serviceRequestCancelled'
  | 'serviceRequestCancelledBody'
  | 'serviceRequestResolved'
  | 'serviceRequestResolvedBody'
  | 'damageReported'
  | 'lostItem'
  | 'lostItemNoRoom'
  | 'announcement'
  | 'announcementFrom'
  | 'emmaDown'
  | 'emmaDownBody'
  | 'emmaRestored'
  | 'emmaRestoredBody'
  | DamageTypeKey
  | RequestTypeKey
  | 'priorityUrgent'
  | 'priorityNormal'
  | 'listAnd';

export const CATALOG: Record<SupportedLocale, Record<NotificationMessageKey, string>> = {
  de: {
    teamChatMention: 'Du wurdest von {authorName} erwähnt',
    teamChatMentionOther: '{authorName} hat {mentionedNames} erwähnt',
    teamChatMessage: '{authorName} hat geschrieben',
    teamChatMentionBody: 'Team-Chat öffnen, um die Nachricht zu lesen',
    teamChatPhoto: 'Foto',
    serviceRequestCreated: 'Neue Anfrage — Zimmer {roomNumber}: {typeLabel}',
    serviceRequestNote: '{priority} · «{note}»',
    serviceRequestUrgentOpen: 'Dringend und noch offen — Zimmer {roomNumber}: {typeLabel}',
    serviceRequestUrgentOpenBody: 'Seit {minutes} Minuten hat niemand die Anfrage übernommen.',
    serviceRequestCancelled: 'Anfrage storniert — Zimmer {roomNumber}: {typeLabel}',
    serviceRequestCancelledBody: 'Du musst nichts mehr tun.',
    serviceRequestResolved: 'Erledigt — Zimmer {roomNumber}: {typeLabel}',
    serviceRequestResolvedBody: '{name} hat deine Anfrage erledigt.',
    damageReported: 'Neuer Schaden — Zimmer {roomNumber}: {damageType}',
    lostItem: 'Neue Fundsache — Zimmer {roomNumber}',
    lostItemNoRoom: 'Neue Fundsache',
    announcement: 'Ankündigung: {title}',
    announcementFrom: 'Von {authorName}',
    emmaDown: 'EMMA-Verbindung gestört',
    emmaDownBody: 'Seit {time} Uhr kommen keine Reservierungen mehr an.',
    emmaRestored: 'EMMA läuft wieder',
    emmaRestoredBody: 'Reservierungen kommen wieder an.',
    damage_FURNITURE: 'Möbel',
    damage_CURTAINS: 'Vorhänge',
    damage_FIXTURES: 'Einrichtung & Zubehör',
    damage_WALL_OR_CEILING: 'Wand / Decke',
    damage_FLOOR: 'Boden',
    damage_WINDOW_OR_DOOR: 'Fenster / Tür',
    damage_BATHROOM: 'Bad',
    damage_ELECTRICAL_OR_APPLIANCE: 'Elektrik / Gerät',
    damage_OTHER: 'Sonstiges',
    requestType_pillows: 'Extra Kissen',
    requestType_blanket: 'Extra Decke',
    requestType_towels: 'Extra Handtücher',
    requestType_room_cleaning: 'Zimmerreinigung',
    requestType_other: 'Sonstiges',
    priorityUrgent: 'Dringend',
    priorityNormal: 'Normal',
    listAnd: 'und',
  },
  en: {
    teamChatMention: 'You were mentioned by {authorName}',
    teamChatMentionOther: '{authorName} mentioned {mentionedNames}',
    teamChatMessage: '{authorName} wrote',
    teamChatMentionBody: 'Open team chat to read the message',
    teamChatPhoto: 'Photo',
    serviceRequestCreated: 'New request — Room {roomNumber}: {typeLabel}',
    serviceRequestNote: '{priority} · “{note}”',
    serviceRequestUrgentOpen: 'Urgent and still open — Room {roomNumber}: {typeLabel}',
    serviceRequestUrgentOpenBody: 'Nobody has claimed this request for {minutes} minutes.',
    serviceRequestCancelled: 'Request cancelled — Room {roomNumber}: {typeLabel}',
    serviceRequestCancelledBody: 'You don’t need to do anything else.',
    serviceRequestResolved: 'Done — Room {roomNumber}: {typeLabel}',
    serviceRequestResolvedBody: '{name} has completed your request.',
    damageReported: 'New damage — Room {roomNumber}: {damageType}',
    lostItem: 'New lost item — Room {roomNumber}',
    lostItemNoRoom: 'New lost item',
    announcement: 'Announcement: {title}',
    announcementFrom: 'From {authorName}',
    emmaDown: 'EMMA connection problem',
    emmaDownBody: 'No reservations have arrived since {time}.',
    emmaRestored: 'EMMA is working again',
    emmaRestoredBody: 'Reservations are arriving again.',
    damage_FURNITURE: 'Furniture',
    damage_CURTAINS: 'Curtains',
    damage_FIXTURES: 'Fixtures & fittings',
    damage_WALL_OR_CEILING: 'Wall / ceiling',
    damage_FLOOR: 'Floor',
    damage_WINDOW_OR_DOOR: 'Window / door',
    damage_BATHROOM: 'Bathroom',
    damage_ELECTRICAL_OR_APPLIANCE: 'Electrical / appliance',
    damage_OTHER: 'Other',
    requestType_pillows: 'Extra Pillow',
    requestType_blanket: 'Extra Blanket',
    requestType_towels: 'Extra Towels',
    requestType_room_cleaning: 'Room Cleaning',
    requestType_other: 'Other',
    priorityUrgent: 'Urgent',
    priorityNormal: 'Normal',
    listAnd: 'and',
  },
  es: {
    teamChatMention: 'Fuiste mencionado/a por {authorName}',
    teamChatMentionOther: '{authorName} mencionó a {mentionedNames}',
    teamChatMessage: '{authorName} escribió',
    teamChatMentionBody: 'Abre el chat del equipo para leer el mensaje',
    teamChatPhoto: 'Foto',
    serviceRequestCreated: 'Nueva solicitud — Habitación {roomNumber}: {typeLabel}',
    serviceRequestNote: '{priority} · «{note}»',
    serviceRequestUrgentOpen: 'Urgente y aún pendiente — Habitación {roomNumber}: {typeLabel}',
    serviceRequestUrgentOpenBody: 'Nadie ha asumido la solicitud desde hace {minutes} minutos.',
    serviceRequestCancelled: 'Solicitud cancelada — Habitación {roomNumber}: {typeLabel}',
    serviceRequestCancelledBody: 'Ya no tienes que hacer nada.',
    serviceRequestResolved: 'Hecho — Habitación {roomNumber}: {typeLabel}',
    serviceRequestResolvedBody: '{name} ha completado tu solicitud.',
    damageReported: 'Nuevo daño — Habitación {roomNumber}: {damageType}',
    lostItem: 'Nuevo objeto encontrado — Habitación {roomNumber}',
    lostItemNoRoom: 'Nuevo objeto encontrado',
    announcement: 'Anuncio: {title}',
    announcementFrom: 'De {authorName}',
    emmaDown: 'Problema de conexión con EMMA',
    emmaDownBody: 'Desde las {time} no llegan reservas.',
    emmaRestored: 'EMMA vuelve a funcionar',
    emmaRestoredBody: 'Las reservas vuelven a llegar.',
    damage_FURNITURE: 'Mobiliario',
    damage_CURTAINS: 'Cortinas',
    damage_FIXTURES: 'Instalaciones y accesorios',
    damage_WALL_OR_CEILING: 'Pared / techo',
    damage_FLOOR: 'Suelo',
    damage_WINDOW_OR_DOOR: 'Ventana / puerta',
    damage_BATHROOM: 'Baño',
    damage_ELECTRICAL_OR_APPLIANCE: 'Eléctrico / aparato',
    damage_OTHER: 'Otro',
    requestType_pillows: 'Almohada extra',
    requestType_blanket: 'Manta extra',
    requestType_towels: 'Toallas extra',
    requestType_room_cleaning: 'Limpieza de la habitación',
    requestType_other: 'Otro',
    priorityUrgent: 'Urgente',
    priorityNormal: 'Normal',
    listAnd: 'y',
  },
  pt: {
    teamChatMention: 'Foste mencionado/a por {authorName}',
    teamChatMentionOther: '{authorName} mencionou {mentionedNames}',
    teamChatMessage: '{authorName} escreveu',
    teamChatMentionBody: 'Abrir o chat da equipa para ler a mensagem',
    teamChatPhoto: 'Foto',
    serviceRequestCreated: 'Novo pedido — Quarto {roomNumber}: {typeLabel}',
    serviceRequestNote: '{priority} · “{note}”',
    serviceRequestUrgentOpen: 'Urgente e ainda em aberto — Quarto {roomNumber}: {typeLabel}',
    serviceRequestUrgentOpenBody: 'Há {minutes} minutos que ninguém assume o pedido.',
    serviceRequestCancelled: 'Pedido cancelado — Quarto {roomNumber}: {typeLabel}',
    serviceRequestCancelledBody: 'Já não precisas de fazer nada.',
    serviceRequestResolved: 'Concluído — Quarto {roomNumber}: {typeLabel}',
    serviceRequestResolvedBody: '{name} concluiu o teu pedido.',
    damageReported: 'Novo dano — Quarto {roomNumber}: {damageType}',
    lostItem: 'Novo objeto encontrado — Quarto {roomNumber}',
    lostItemNoRoom: 'Novo objeto encontrado',
    announcement: 'Anúncio: {title}',
    announcementFrom: 'De {authorName}',
    emmaDown: 'Problema na ligação ao EMMA',
    emmaDownBody: 'Desde as {time} não chegam reservas.',
    emmaRestored: 'O EMMA voltou a funcionar',
    emmaRestoredBody: 'As reservas voltaram a chegar.',
    damage_FURNITURE: 'Mobiliário',
    damage_CURTAINS: 'Cortinas',
    damage_FIXTURES: 'Instalações e acessórios',
    damage_WALL_OR_CEILING: 'Parede / teto',
    damage_FLOOR: 'Chão',
    damage_WINDOW_OR_DOOR: 'Janela / porta',
    damage_BATHROOM: 'Casa de banho',
    damage_ELECTRICAL_OR_APPLIANCE: 'Elétrico / aparelho',
    damage_OTHER: 'Outro',
    requestType_pillows: 'Almofada extra',
    requestType_blanket: 'Cobertor extra',
    requestType_towels: 'Toalhas extra',
    requestType_room_cleaning: 'Limpeza do quarto',
    requestType_other: 'Outro',
    priorityUrgent: 'Urgente',
    priorityNormal: 'Normal',
    listAnd: 'e',
  },
  tr: {
    teamChatMention: '{authorName} sizi etiketledi',
    teamChatMentionOther: '{authorName}, {mentionedNames} kişisini etiketledi',
    teamChatMessage: '{authorName} yazdı',
    teamChatMentionBody: 'Mesajı okumak için ekip sohbetini açın',
    teamChatPhoto: 'Fotoğraf',
    serviceRequestCreated: 'Yeni talep — Oda {roomNumber}: {typeLabel}',
    serviceRequestNote: '{priority} · “{note}”',
    serviceRequestUrgentOpen: 'Acil ve hâlâ açık — Oda {roomNumber}: {typeLabel}',
    serviceRequestUrgentOpenBody: '{minutes} dakikadır talebi kimse üstlenmedi.',
    serviceRequestCancelled: 'Talep iptal edildi — Oda {roomNumber}: {typeLabel}',
    serviceRequestCancelledBody: 'Artık bir şey yapmana gerek yok.',
    serviceRequestResolved: 'Tamamlandı — Oda {roomNumber}: {typeLabel}',
    serviceRequestResolvedBody: '{name} talebini tamamladı.',
    damageReported: 'Yeni hasar — Oda {roomNumber}: {damageType}',
    lostItem: 'Yeni kayıp eşya — Oda {roomNumber}',
    lostItemNoRoom: 'Yeni kayıp eşya',
    announcement: 'Duyuru: {title}',
    announcementFrom: 'Gönderen: {authorName}',
    emmaDown: 'EMMA bağlantısında sorun var',
    emmaDownBody: 'Saat {time} itibarıyla rezervasyonlar gelmiyor.',
    emmaRestored: 'EMMA yeniden çalışıyor',
    emmaRestoredBody: 'Rezervasyonlar yeniden geliyor.',
    damage_FURNITURE: 'Mobilya',
    damage_CURTAINS: 'Perdeler',
    damage_FIXTURES: 'Tesisat ve donanım',
    damage_WALL_OR_CEILING: 'Duvar / tavan',
    damage_FLOOR: 'Zemin',
    damage_WINDOW_OR_DOOR: 'Pencere / kapı',
    damage_BATHROOM: 'Banyo',
    damage_ELECTRICAL_OR_APPLIANCE: 'Elektrik / cihaz',
    damage_OTHER: 'Diğer',
    requestType_pillows: 'Ekstra yastık',
    requestType_blanket: 'Ekstra battaniye',
    requestType_towels: 'Ekstra havlu',
    requestType_room_cleaning: 'Oda temizliği',
    requestType_other: 'Diğer',
    priorityUrgent: 'Acil',
    priorityNormal: 'Normal',
    listAnd: 've',
  },
  uk: {
    teamChatMention: 'Вас згадав(ла) {authorName}',
    teamChatMentionOther: '{authorName} згадав(ла) {mentionedNames}',
    teamChatMessage: '{authorName} написав(ла)',
    teamChatMentionBody: 'Відкрийте командний чат, щоб прочитати повідомлення',
    teamChatPhoto: 'Фото',
    serviceRequestCreated: 'Новий запит — Номер {roomNumber}: {typeLabel}',
    serviceRequestNote: '{priority} · «{note}»',
    serviceRequestUrgentOpen: 'Терміново і досі відкрито — Номер {roomNumber}: {typeLabel}',
    serviceRequestUrgentOpenBody: 'Уже {minutes} хв ніхто не взяв цей запит.',
    serviceRequestCancelled: 'Запит скасовано — Номер {roomNumber}: {typeLabel}',
    serviceRequestCancelledBody: 'Більше нічого робити не потрібно.',
    serviceRequestResolved: 'Виконано — Номер {roomNumber}: {typeLabel}',
    serviceRequestResolvedBody: '{name}: ваш запит виконано.',
    damageReported: 'Нове пошкодження — Номер {roomNumber}: {damageType}',
    lostItem: 'Нова знахідка — Номер {roomNumber}',
    lostItemNoRoom: 'Нова знахідка',
    announcement: 'Оголошення: {title}',
    announcementFrom: 'Від: {authorName}',
    emmaDown: 'Проблема зі зв’язком з EMMA',
    emmaDownBody: 'З {time} бронювання не надходять.',
    emmaRestored: 'EMMA знову працює',
    emmaRestoredBody: 'Бронювання знову надходять.',
    damage_FURNITURE: 'Меблі',
    damage_CURTAINS: 'Штори',
    damage_FIXTURES: 'Обладнання та фурнітура',
    damage_WALL_OR_CEILING: 'Стіна / стеля',
    damage_FLOOR: 'Підлога',
    damage_WINDOW_OR_DOOR: 'Вікно / двері',
    damage_BATHROOM: 'Ванна',
    damage_ELECTRICAL_OR_APPLIANCE: 'Електрика / прилад',
    damage_OTHER: 'Інше',
    requestType_pillows: 'Додаткова подушка',
    requestType_blanket: 'Додаткова ковдра',
    requestType_towels: 'Додаткові рушники',
    requestType_room_cleaning: 'Прибирання номера',
    requestType_other: 'Інше',
    priorityUrgent: 'Терміново',
    priorityNormal: 'Звичайний',
    listAnd: 'і',
  },
  pl: {
    teamChatMention: 'Zostałeś/aś wspomniany/a przez {authorName}',
    teamChatMentionOther: '{authorName} wspomniał(a) {mentionedNames}',
    teamChatMessage: '{authorName} napisał(a)',
    teamChatMentionBody: 'Otwórz czat zespołu, aby przeczytać wiadomość',
    teamChatPhoto: 'Zdjęcie',
    serviceRequestCreated: 'Nowe zlecenie — Pokój {roomNumber}: {typeLabel}',
    serviceRequestNote: '{priority} · „{note}”',
    serviceRequestUrgentOpen: 'Pilne i wciąż otwarte — Pokój {roomNumber}: {typeLabel}',
    serviceRequestUrgentOpenBody: 'Od {minutes} min nikt nie przejął zlecenia.',
    serviceRequestCancelled: 'Zlecenie anulowane — Pokój {roomNumber}: {typeLabel}',
    serviceRequestCancelledBody: 'Nie musisz już nic robić.',
    serviceRequestResolved: 'Zrobione — Pokój {roomNumber}: {typeLabel}',
    serviceRequestResolvedBody: '{name}: Twoje zlecenie jest wykonane.',
    damageReported: 'Nowe uszkodzenie — Pokój {roomNumber}: {damageType}',
    lostItem: 'Nowa rzecz znaleziona — Pokój {roomNumber}',
    lostItemNoRoom: 'Nowa rzecz znaleziona',
    announcement: 'Ogłoszenie: {title}',
    announcementFrom: 'Od: {authorName}',
    emmaDown: 'Problem z połączeniem z EMMA',
    emmaDownBody: 'Od godziny {time} nie przychodzą rezerwacje.',
    emmaRestored: 'EMMA znowu działa',
    emmaRestoredBody: 'Rezerwacje znowu przychodzą.',
    damage_FURNITURE: 'Meble',
    damage_CURTAINS: 'Zasłony',
    damage_FIXTURES: 'Wyposażenie',
    damage_WALL_OR_CEILING: 'Ściana / sufit',
    damage_FLOOR: 'Podłoga',
    damage_WINDOW_OR_DOOR: 'Okno / drzwi',
    damage_BATHROOM: 'Łazienka',
    damage_ELECTRICAL_OR_APPLIANCE: 'Elektryka / urządzenie',
    damage_OTHER: 'Inne',
    requestType_pillows: 'Dodatkowa poduszka',
    requestType_blanket: 'Dodatkowy koc',
    requestType_towels: 'Dodatkowe ręczniki',
    requestType_room_cleaning: 'Sprzątanie pokoju',
    requestType_other: 'Inne',
    priorityUrgent: 'Pilne',
    priorityNormal: 'Normalne',
    listAnd: 'i',
  },
};

function interpolate(template: string, params: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => params[key] ?? `{${key}}`);
}

export function notificationLocale(preferred?: string | null): SupportedLocale {
  return resolveLocale(preferred, DEFAULT_LOCALE);
}

export function t(
  locale: string | null | undefined,
  key: NotificationMessageKey,
  params: Record<string, string> = {},
): string {
  const loc = notificationLocale(locale);
  const template = CATALOG[loc][key] ?? CATALOG[DEFAULT_LOCALE][key];
  return interpolate(template, params);
}

/** Join names: "A", "A und B", "A, B und C" (locale-aware conjunction). */
export function formatNameList(locale: string | null | undefined, names: string[]): string {
  const cleaned = names.map((n) => n.trim()).filter(Boolean);
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0]!;
  const and = t(locale, 'listAnd');
  if (cleaned.length === 2) return `${cleaned[0]} ${and} ${cleaned[1]}`;
  return `${cleaned.slice(0, -1).join(', ')} ${and} ${cleaned[cleaned.length - 1]}`;
}
