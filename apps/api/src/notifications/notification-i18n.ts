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
  | 'directMessage'
  | 'directFile'
  | 'directVideo'
  | 'teamChatVideo'
  | 'teamChatPhotos'
  | 'teamChatMedia'
  | 'requestNew'
  | 'requestNewUrgent'
  | 'requestText'
  | 'requestTextNote'
  | 'requestOpen'
  | 'requestOpenText'
  | 'requestCancelled'
  | 'requestCancelledText'
  | 'requestDone'
  | 'requestDoneText'
  | 'damageNew'
  | 'damageText'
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
  | 'listAnd';

export const CATALOG: Record<SupportedLocale, Record<NotificationMessageKey, string>> = {
  de: {
    teamChatMention: '{authorName} hat dich erwähnt',
    teamChatMentionOther: '{authorName} hat {mentionedNames} erwähnt',
    teamChatMessage: '{authorName} · Team-Chat',
    teamChatMentionBody: 'Team-Chat öffnen, um die Nachricht zu lesen',
    teamChatPhoto: 'Foto',
    directMessage: '{authorName} · Privat',
    directFile: 'Datei: {name}',
    directVideo: 'Video',
    teamChatVideo: 'Video',
    teamChatPhotos: '{count} Fotos',
    teamChatMedia: '{count} Fotos und Videos',
    requestNew: 'Neue Anfrage · Zimmer {roomNumber}',
    requestNewUrgent: 'Dringend · Zimmer {roomNumber}',
    requestText: '{typeLabel}',
    requestTextNote: '{typeLabel}\n{note}',
    requestOpen: 'Noch offen · Zimmer {roomNumber}',
    requestOpenText: '{typeLabel}\nDringend, seit {minutes} Min. nicht übernommen',
    requestCancelled: 'Storniert · Zimmer {roomNumber}',
    requestCancelledText: '{typeLabel}\nDu musst nichts mehr tun.',
    requestDone: 'Erledigt · Zimmer {roomNumber}',
    requestDoneText: '{typeLabel}\nErledigt von {name}',
    damageNew: 'Schaden · Zimmer {roomNumber}',
    damageText: '{damageType}: {text}',
    lostItem: 'Fundsache · Zimmer {roomNumber}',
    lostItemNoRoom: 'Neue Fundsache',
    announcement: 'Ankündigung · {title}',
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
    listAnd: 'und',
  },
  en: {
    teamChatMention: '{authorName} mentioned you',
    teamChatMentionOther: '{authorName} mentioned {mentionedNames}',
    teamChatMessage: '{authorName} · Team chat',
    teamChatMentionBody: 'Open team chat to read the message',
    teamChatPhoto: 'Photo',
    directMessage: '{authorName} · Private',
    directFile: 'File: {name}',
    directVideo: 'Video',
    teamChatVideo: 'Video',
    teamChatPhotos: '{count} photos',
    teamChatMedia: '{count} photos and videos',
    requestNew: 'New request · Room {roomNumber}',
    requestNewUrgent: 'Urgent · Room {roomNumber}',
    requestText: '{typeLabel}',
    requestTextNote: '{typeLabel}\n{note}',
    requestOpen: 'Still open · Room {roomNumber}',
    requestOpenText: '{typeLabel}\nUrgent, unclaimed for {minutes} min',
    requestCancelled: 'Cancelled · Room {roomNumber}',
    requestCancelledText: '{typeLabel}\nYou don’t need to do anything else.',
    requestDone: 'Done · Room {roomNumber}',
    requestDoneText: '{typeLabel}\nCompleted by {name}',
    damageNew: 'Damage · Room {roomNumber}',
    damageText: '{damageType}: {text}',
    lostItem: 'Lost item · Room {roomNumber}',
    lostItemNoRoom: 'New lost item',
    announcement: 'Announcement · {title}',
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
    listAnd: 'and',
  },
  es: {
    teamChatMention: '{authorName} te ha mencionado',
    teamChatMentionOther: '{authorName} mencionó a {mentionedNames}',
    teamChatMessage: '{authorName} · Chat del equipo',
    teamChatMentionBody: 'Abre el chat del equipo para leer el mensaje',
    teamChatPhoto: 'Foto',
    directMessage: '{authorName} · Privado',
    directFile: 'Archivo: {name}',
    directVideo: 'Vídeo',
    teamChatVideo: 'Vídeo',
    teamChatPhotos: '{count} fotos',
    teamChatMedia: '{count} fotos y vídeos',
    requestNew: 'Nueva solicitud · Hab. {roomNumber}',
    requestNewUrgent: 'Urgente · Hab. {roomNumber}',
    requestText: '{typeLabel}',
    requestTextNote: '{typeLabel}\n{note}',
    requestOpen: 'Aún pendiente · Hab. {roomNumber}',
    requestOpenText: '{typeLabel}\nUrgente, sin asumir desde hace {minutes} min',
    requestCancelled: 'Cancelada · Hab. {roomNumber}',
    requestCancelledText: '{typeLabel}\nYa no tienes que hacer nada.',
    requestDone: 'Completada · Hab. {roomNumber}',
    requestDoneText: '{typeLabel}\nCompletada por {name}',
    damageNew: 'Daño · Hab. {roomNumber}',
    damageText: '{damageType}: {text}',
    lostItem: 'Objeto encontrado · Hab. {roomNumber}',
    lostItemNoRoom: 'Objeto encontrado',
    announcement: 'Anuncio · {title}',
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
    listAnd: 'y',
  },
  pt: {
    teamChatMention: '{authorName} mencionou-te',
    teamChatMentionOther: '{authorName} mencionou {mentionedNames}',
    teamChatMessage: '{authorName} · Chat da equipa',
    teamChatMentionBody: 'Abrir o chat da equipa para ler a mensagem',
    teamChatPhoto: 'Foto',
    directMessage: '{authorName} · Privado',
    directFile: 'Ficheiro: {name}',
    directVideo: 'Vídeo',
    teamChatVideo: 'Vídeo',
    teamChatPhotos: '{count} fotos',
    teamChatMedia: '{count} fotos e vídeos',
    requestNew: 'Novo pedido · Quarto {roomNumber}',
    requestNewUrgent: 'Urgente · Quarto {roomNumber}',
    requestText: '{typeLabel}',
    requestTextNote: '{typeLabel}\n{note}',
    requestOpen: 'Ainda em aberto · Quarto {roomNumber}',
    requestOpenText: '{typeLabel}\nUrgente, por assumir há {minutes} min',
    requestCancelled: 'Cancelado · Quarto {roomNumber}',
    requestCancelledText: '{typeLabel}\nJá não precisas de fazer nada.',
    requestDone: 'Concluído · Quarto {roomNumber}',
    requestDoneText: '{typeLabel}\nConcluído por {name}',
    damageNew: 'Dano · Quarto {roomNumber}',
    damageText: '{damageType}: {text}',
    lostItem: 'Objeto encontrado · Quarto {roomNumber}',
    lostItemNoRoom: 'Objeto encontrado',
    announcement: 'Anúncio · {title}',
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
    listAnd: 'e',
  },
  tr: {
    teamChatMention: '{authorName} sizi etiketledi',
    teamChatMentionOther: '{authorName}, {mentionedNames} kişisini etiketledi',
    teamChatMessage: '{authorName} · Ekip sohbeti',
    teamChatMentionBody: 'Mesajı okumak için ekip sohbetini açın',
    teamChatPhoto: 'Fotoğraf',
    directMessage: '{authorName} · Özel',
    directFile: 'Dosya: {name}',
    directVideo: 'Video',
    teamChatVideo: 'Video',
    teamChatPhotos: '{count} fotoğraf',
    teamChatMedia: '{count} fotoğraf ve video',
    requestNew: 'Yeni talep · Oda {roomNumber}',
    requestNewUrgent: 'Acil · Oda {roomNumber}',
    requestText: '{typeLabel}',
    requestTextNote: '{typeLabel}\n{note}',
    requestOpen: 'Hâlâ açık · Oda {roomNumber}',
    requestOpenText: '{typeLabel}\nAcil, {minutes} dakikadır kimse üstlenmedi',
    requestCancelled: 'İptal edildi · Oda {roomNumber}',
    requestCancelledText: '{typeLabel}\nArtık bir şey yapmana gerek yok.',
    requestDone: 'Tamamlandı · Oda {roomNumber}',
    requestDoneText: '{typeLabel}\nTamamlayan: {name}',
    damageNew: 'Hasar · Oda {roomNumber}',
    damageText: '{damageType}: {text}',
    lostItem: 'Kayıp eşya · Oda {roomNumber}',
    lostItemNoRoom: 'Yeni kayıp eşya',
    announcement: 'Duyuru · {title}',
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
    listAnd: 've',
  },
  uk: {
    teamChatMention: '{authorName} згадав(ла) вас',
    teamChatMentionOther: '{authorName} згадав(ла) {mentionedNames}',
    teamChatMessage: '{authorName} · Командний чат',
    teamChatMentionBody: 'Відкрийте командний чат, щоб прочитати повідомлення',
    teamChatPhoto: 'Фото',
    directMessage: '{authorName} · Приватно',
    directFile: 'Файл: {name}',
    directVideo: 'Відео',
    teamChatVideo: 'Відео',
    teamChatPhotos: '{count} фото',
    teamChatMedia: '{count} фото й відео',
    requestNew: 'Новий запит · Номер {roomNumber}',
    requestNewUrgent: 'Терміново · Номер {roomNumber}',
    requestText: '{typeLabel}',
    requestTextNote: '{typeLabel}\n{note}',
    requestOpen: 'Досі відкрито · Номер {roomNumber}',
    requestOpenText: '{typeLabel}\nТерміново, уже {minutes} хв ніхто не взяв',
    requestCancelled: 'Скасовано · Номер {roomNumber}',
    requestCancelledText: '{typeLabel}\nБільше нічого робити не потрібно.',
    requestDone: 'Виконано · Номер {roomNumber}',
    requestDoneText: '{typeLabel}\nВиконано: {name}',
    damageNew: 'Пошкодження · Номер {roomNumber}',
    damageText: '{damageType}: {text}',
    lostItem: 'Знахідка · Номер {roomNumber}',
    lostItemNoRoom: 'Нова знахідка',
    announcement: 'Оголошення · {title}',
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
    listAnd: 'і',
  },
  pl: {
    teamChatMention: '{authorName} wspomniał(a) o Tobie',
    teamChatMentionOther: '{authorName} wspomniał(a) {mentionedNames}',
    teamChatMessage: '{authorName} · Czat zespołu',
    teamChatMentionBody: 'Otwórz czat zespołu, aby przeczytać wiadomość',
    teamChatPhoto: 'Zdjęcie',
    directMessage: '{authorName} · Prywatnie',
    directFile: 'Plik: {name}',
    directVideo: 'Wideo',
    teamChatVideo: 'Wideo',
    teamChatPhotos: 'Zdjęcia: {count}',
    teamChatMedia: 'Zdjęcia i wideo: {count}',
    requestNew: 'Nowe zlecenie · Pokój {roomNumber}',
    requestNewUrgent: 'Pilne · Pokój {roomNumber}',
    requestText: '{typeLabel}',
    requestTextNote: '{typeLabel}\n{note}',
    requestOpen: 'Wciąż otwarte · Pokój {roomNumber}',
    requestOpenText: '{typeLabel}\nPilne, od {minutes} min nikt nie przejął',
    requestCancelled: 'Anulowane · Pokój {roomNumber}',
    requestCancelledText: '{typeLabel}\nNie musisz już nic robić.',
    requestDone: 'Wykonane · Pokój {roomNumber}',
    requestDoneText: '{typeLabel}\nWykonane przez: {name}',
    damageNew: 'Uszkodzenie · Pokój {roomNumber}',
    damageText: '{damageType}: {text}',
    lostItem: 'Znaleziona rzecz · Pokój {roomNumber}',
    lostItemNoRoom: 'Znaleziona rzecz',
    announcement: 'Ogłoszenie · {title}',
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

/** Only in the push message, so the website does not have them. */
type PushText = 'chatGroup' | 'reply' | 'replyHint' | 'notSent' | 'claim' | 'claimed' | 'gone' | 'failed';

export const PUSH_TEXTS: Record<SupportedLocale, Record<PushText, string>> = {
  de: {
    chatGroup: 'Team-Chat · {count} neue Nachrichten',
    reply: 'Antworten',
    replyHint: 'Nachricht',
    notSent: 'Nicht gesendet',
    claim: 'Übernehmen',
    claimed: 'Übernommen · Zimmer {roomNumber}',
    gone: 'Diese Anfrage ist nicht mehr offen.',
    failed: 'Hat nicht geklappt. Tippen zum Öffnen.',
  },
  en: {
    chatGroup: 'Team chat · {count} new messages',
    reply: 'Reply',
    replyHint: 'Message',
    notSent: 'Not sent',
    claim: 'Claim',
    claimed: 'Claimed · Room {roomNumber}',
    gone: 'This request is no longer open.',
    failed: 'That did not work. Tap to open.',
  },
  es: {
    chatGroup: 'Chat del equipo · {count} mensajes nuevos',
    reply: 'Responder',
    replyHint: 'Mensaje',
    notSent: 'No enviado',
    claim: 'Reclamar',
    claimed: 'Reclamada · Hab. {roomNumber}',
    gone: 'Esta solicitud ya no está pendiente.',
    failed: 'No ha funcionado. Toca para abrir.',
  },
  pt: {
    chatGroup: 'Chat da equipa · {count} mensagens novas',
    reply: 'Responder',
    replyHint: 'Mensagem',
    notSent: 'Não enviada',
    claim: 'Assumir',
    claimed: 'Assumido · Quarto {roomNumber}',
    gone: 'Este pedido já não está em aberto.',
    failed: 'Não funcionou. Toca para abrir.',
  },
  tr: {
    chatGroup: 'Ekip sohbeti · {count} yeni mesaj',
    reply: 'Yanıtla',
    replyHint: 'Mesaj',
    notSent: 'Gönderilemedi',
    claim: 'Üstlen',
    claimed: 'Üstlenildi · Oda {roomNumber}',
    gone: 'Bu talep artık açık değil.',
    failed: 'Olmadı. Açmak için dokunun.',
  },
  uk: {
    chatGroup: 'Командний чат · нових повідомлень: {count}',
    reply: 'Відповісти',
    replyHint: 'Повідомлення',
    notSent: 'Не надіслано',
    claim: 'Взяти',
    claimed: 'Взято · Номер {roomNumber}',
    gone: 'Цей запит уже не відкритий.',
    failed: 'Не вдалося. Торкніться, щоб відкрити.',
  },
  pl: {
    chatGroup: 'Czat zespołu · nowe wiadomości: {count}',
    reply: 'Odpowiedz',
    replyHint: 'Wiadomość',
    notSent: 'Nie wysłano',
    claim: 'Przejmij',
    claimed: 'Przejęte · Pokój {roomNumber}',
    gone: 'To zlecenie nie jest już otwarte.',
    failed: 'Nie udało się. Dotknij, aby otworzyć.',
  },
};
