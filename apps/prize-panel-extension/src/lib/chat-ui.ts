import { isTeamChatVideoUrl, resolveLocale, type SupportedLocale } from '@housekeeping/shared';

type BaseChatUiStrings = {
  title: string;
  subtitle: string;
  loading: string;
  empty: string;
  today: string;
  yesterday: string;
  showOriginal: string;
  showTranslation: string;
  aiTranslated: string;
  more: string;
  moreEmojis: string;
  emojis: string;
  back: string;
  reply: string;
  delete: string;
  deleteConfirm: string;
  cancel: string;
  deletedMessage: string;
  replyingTo: (name: string) => string;
  placeholder: string;
  attachPhoto: string;
  removePhoto: string;
  photoMessage: string;
  photoAlt: string;
  photoUploadFailed: string;
  videoNotAllowed: string;
  photoTooLarge: string;
  photoNotSupported: string;
  noPostPermission: string;
  serviceRequest: string;
  damageReport: string;
  room: (roomNumber: string) => string;
  claim: string;
  markDone: string;
  requestOpen: string;
  requestClaimed: string;
  requestClaimedBy: (who: string) => string;
  requestInProgress: string;
  requestInProgressBy: (who: string) => string;
  requestDone: string;
  requestCancelled: string;
  damageReported: string;
  damageAcknowledged: string;
  damageResolved: string;
  damageReportedOption: string;
  damageAcknowledgedOption: string;
  damageResolvedOption: string;
  damageType: (code: string) => string;
};

const DAMAGE_TYPES: Record<SupportedLocale, Record<string, string>> = {
  de: {
    FURNITURE: 'Möbel',
    CURTAINS: 'Vorhänge',
    FIXTURES: 'Einrichtung & Zubehör',
    WALL_OR_CEILING: 'Wand / Decke',
    FLOOR: 'Boden',
    WINDOW_OR_DOOR: 'Fenster / Tür',
    BATHROOM: 'Bad',
    ELECTRICAL_OR_APPLIANCE: 'Elektrik / Gerät',
    OTHER: 'Sonstiges',
  },
  en: {
    FURNITURE: 'Furniture',
    CURTAINS: 'Curtains',
    FIXTURES: 'Fixtures & fittings',
    WALL_OR_CEILING: 'Wall / ceiling',
    FLOOR: 'Floor',
    WINDOW_OR_DOOR: 'Window / door',
    BATHROOM: 'Bathroom',
    ELECTRICAL_OR_APPLIANCE: 'Electrical / appliance',
    OTHER: 'Other',
  },
  pt: {
    FURNITURE: 'Mobília',
    CURTAINS: 'Cortinas',
    FIXTURES: 'Instalações',
    WALL_OR_CEILING: 'Parede / teto',
    FLOOR: 'Chão',
    WINDOW_OR_DOOR: 'Janela / porta',
    BATHROOM: 'Casa de banho',
    ELECTRICAL_OR_APPLIANCE: 'Elétrico / aparelho',
    OTHER: 'Outro',
  },
  es: {
    FURNITURE: 'Mobiliario',
    CURTAINS: 'Cortinas',
    FIXTURES: 'Instalaciones',
    WALL_OR_CEILING: 'Pared / techo',
    FLOOR: 'Suelo',
    WINDOW_OR_DOOR: 'Ventana / puerta',
    BATHROOM: 'Baño',
    ELECTRICAL_OR_APPLIANCE: 'Eléctrico / aparato',
    OTHER: 'Otro',
  },
  tr: {
    FURNITURE: 'Mobilya',
    CURTAINS: 'Perdeler',
    FIXTURES: 'Demirbaş',
    WALL_OR_CEILING: 'Duvar / tavan',
    FLOOR: 'Zemin',
    WINDOW_OR_DOOR: 'Pencere / kapı',
    BATHROOM: 'Banyo',
    ELECTRICAL_OR_APPLIANCE: 'Elektrik / cihaz',
    OTHER: 'Diğer',
  },
  uk: {
    FURNITURE: 'Меблі',
    CURTAINS: 'Штори',
    FIXTURES: 'Оснащення',
    WALL_OR_CEILING: 'Стіна / стеля',
    FLOOR: 'Підлога',
    WINDOW_OR_DOOR: 'Вікно / двері',
    BATHROOM: 'Ванна',
    ELECTRICAL_OR_APPLIANCE: 'Електрика / прилад',
    OTHER: 'Інше',
  },
  pl: {
    FURNITURE: 'Meble',
    CURTAINS: 'Zasłony',
    FIXTURES: 'Wyposażenie',
    WALL_OR_CEILING: 'Ściana / sufit',
    FLOOR: 'Podłoga',
    WINDOW_OR_DOOR: 'Okno / drzwi',
    BATHROOM: 'Łazienka',
    ELECTRICAL_OR_APPLIANCE: 'Elektryka / urządzenie',
    OTHER: 'Inne',
  },
};

type PluralForms = { one: string; few?: string; many?: string; other: string };

/** Open-items strip, the + menu and the create forms (service request, damage report). */
type ChatExtraRaw = {
  openRequests: PluralForms;
  openDamages: PluralForms;
  photosReady: PluralForms;
  /** More than one of them. */
  photos: string;
  photosAndVideos: string;
  video: string;
  close: string;
  prevPhoto: string;
  nextPhoto: string;
  show: string;
  hide: string;
  minimize: string;
  acknowledge: string;
  urgent: string;
  toggleDetails: string;
  requestShort: string;
  damageShort: string;
  damageLabel: string;
  requestOpenShort: string;
  requestInProgressShort: string;
  createMenu: string;
  newRequest: string;
  newRequestHint: string;
  newDamage: string;
  newDamageHint: string;
  sendPhoto: string;
  sendPhotoHint: string;
  roomLabel: string;
  roomPlaceholder: string;
  typeLabel: string;
  typePlaceholder: string;
  priorityLabel: string;
  priorityNormal: string;
  priorityUrgent: string;
  descriptionLabel: string;
  descriptionOptional: string;
  damageTypeLabel: string;
  photoOptional: string;
  addPhoto: string;
  changePhoto: string;
  create: string;
  creating: string;
  requestCreated: string;
  damageCreated: string;
  chooseRoom: string;
  chooseType: string;
  descriptionRequired: string;
};

type ChatExtraStrings = Omit<
  ChatExtraRaw,
  'openRequests' | 'openDamages' | 'photosReady' | 'photos' | 'photosAndVideos' | 'video' | 'requestShort' | 'damageShort'
> & {
  openRequests: (n: number) => string;
  openDamages: (n: number) => string;
  photosReady: (n: number) => string;
  /** "Foto", "8 Fotos", "3 Fotos und Videos". */
  photoCount: (urls: string[]) => string;
  requestShort: (roomNumber: string) => string;
  damageShort: (roomNumber: string) => string;
};

export type ChatUiStrings = BaseChatUiStrings & ChatExtraStrings;

const EXTRA: Record<SupportedLocale, ChatExtraRaw> = {
  de: {
    openRequests: { one: '{n} offene Anfrage', other: '{n} offene Anfragen' },
    openDamages: { one: '{n} Schaden', other: '{n} Schäden' },
    photosReady: { one: '{n} Foto bereit', other: '{n} Fotos bereit' },
    photos: '{n} Fotos',
    photosAndVideos: '{n} Fotos und Videos',
    video: 'Video',
    close: 'Schließen',
    prevPhoto: 'Vorheriges Foto',
    nextPhoto: 'Nächstes Foto',
    show: 'anzeigen',
    hide: 'ausblenden',
    minimize: 'Kleiner anzeigen',
    acknowledge: 'Bestätigen',
    urgent: 'Dringend',
    toggleDetails: 'Details ein- oder ausblenden',
    requestShort: 'Anfrage {room}',
    damageShort: 'Schaden {room}',
    damageLabel: 'Schaden',
    requestOpenShort: 'Offen',
    requestInProgressShort: 'In Arbeit',
    createMenu: 'Neu erstellen',
    newRequest: 'Serviceanfrage',
    newRequestHint: 'Zimmer, Typ, Priorität',
    newDamage: 'Schadensmeldung',
    newDamageHint: 'Zimmer, Art, Foto',
    sendPhoto: 'Foto senden',
    sendPhotoHint: 'in den Chat',
    roomLabel: 'Zimmer',
    roomPlaceholder: 'Zimmer wählen…',
    typeLabel: 'Typ',
    typePlaceholder: 'Typ wählen…',
    priorityLabel: 'Priorität',
    priorityNormal: 'Normal',
    priorityUrgent: 'Dringend',
    descriptionLabel: 'Beschreibung',
    descriptionOptional: 'Beschreibung (optional)',
    damageTypeLabel: 'Art des Schadens',
    photoOptional: 'Foto (optional)',
    addPhoto: 'Foto hinzufügen',
    changePhoto: 'Anderes Foto',
    create: 'Erstellen',
    creating: 'Wird erstellt…',
    requestCreated: 'Serviceanfrage erstellt.',
    damageCreated: 'Schadensmeldung erstellt.',
    chooseRoom: 'Bitte ein Zimmer wählen.',
    chooseType: 'Bitte einen Typ wählen.',
    descriptionRequired: 'Bitte den Schaden kurz beschreiben.',
  },
  en: {
    openRequests: { one: '{n} open request', other: '{n} open requests' },
    openDamages: { one: '{n} damage report', other: '{n} damage reports' },
    photosReady: { one: '{n} photo ready', other: '{n} photos ready' },
    photos: '{n} photos',
    photosAndVideos: '{n} photos and videos',
    video: 'Video',
    close: 'Close',
    prevPhoto: 'Previous photo',
    nextPhoto: 'Next photo',
    show: 'show',
    hide: 'hide',
    minimize: 'Make smaller',
    acknowledge: 'Acknowledge',
    urgent: 'Urgent',
    toggleDetails: 'Show or hide details',
    requestShort: 'Request {room}',
    damageShort: 'Damage {room}',
    damageLabel: 'Damage',
    requestOpenShort: 'Open',
    requestInProgressShort: 'In progress',
    createMenu: 'Create new',
    newRequest: 'Service request',
    newRequestHint: 'Room, type, priority',
    newDamage: 'Damage report',
    newDamageHint: 'Room, type, photo',
    sendPhoto: 'Send photo',
    sendPhotoHint: 'to the chat',
    roomLabel: 'Room',
    roomPlaceholder: 'Choose a room…',
    typeLabel: 'Type',
    typePlaceholder: 'Choose a type…',
    priorityLabel: 'Priority',
    priorityNormal: 'Normal',
    priorityUrgent: 'Urgent',
    descriptionLabel: 'Description',
    descriptionOptional: 'Description (optional)',
    damageTypeLabel: 'Kind of damage',
    photoOptional: 'Photo (optional)',
    addPhoto: 'Add photo',
    changePhoto: 'Other photo',
    create: 'Create',
    creating: 'Creating…',
    requestCreated: 'Service request created.',
    damageCreated: 'Damage report created.',
    chooseRoom: 'Please choose a room.',
    chooseType: 'Please choose a type.',
    descriptionRequired: 'Please describe the damage briefly.',
  },
  es: {
    openRequests: { one: '{n} solicitud abierta', other: '{n} solicitudes abiertas' },
    openDamages: { one: '{n} daño', other: '{n} daños' },
    photosReady: { one: '{n} foto lista', other: '{n} fotos listas' },
    photos: '{n} fotos',
    photosAndVideos: '{n} fotos y vídeos',
    video: 'Vídeo',
    close: 'Cerrar',
    prevPhoto: 'Foto anterior',
    nextPhoto: 'Foto siguiente',
    show: 'mostrar',
    hide: 'ocultar',
    minimize: 'Mostrar más pequeño',
    acknowledge: 'Reconocer',
    urgent: 'Urgente',
    toggleDetails: 'Mostrar u ocultar detalles',
    requestShort: 'Solicitud {room}',
    damageShort: 'Daño {room}',
    damageLabel: 'Daño',
    requestOpenShort: 'Abierta',
    requestInProgressShort: 'En curso',
    createMenu: 'Crear nuevo',
    newRequest: 'Solicitud de servicio',
    newRequestHint: 'Habitación, tipo, prioridad',
    newDamage: 'Parte de daños',
    newDamageHint: 'Habitación, tipo, foto',
    sendPhoto: 'Enviar foto',
    sendPhotoHint: 'al chat',
    roomLabel: 'Habitación',
    roomPlaceholder: 'Elegir habitación…',
    typeLabel: 'Tipo',
    typePlaceholder: 'Elegir tipo…',
    priorityLabel: 'Prioridad',
    priorityNormal: 'Normal',
    priorityUrgent: 'Urgente',
    descriptionLabel: 'Descripción',
    descriptionOptional: 'Descripción (opcional)',
    damageTypeLabel: 'Tipo de daño',
    photoOptional: 'Foto (opcional)',
    addPhoto: 'Añadir foto',
    changePhoto: 'Otra foto',
    create: 'Crear',
    creating: 'Creando…',
    requestCreated: 'Solicitud creada.',
    damageCreated: 'Parte de daños creado.',
    chooseRoom: 'Elige una habitación.',
    chooseType: 'Elige un tipo.',
    descriptionRequired: 'Describe brevemente el daño.',
  },
  pl: {
    openRequests: { one: '{n} otwarte zlecenie', few: '{n} otwarte zlecenia', many: '{n} otwartych zleceń', other: '{n} otwartych zleceń' },
    openDamages: { one: '{n} szkoda', few: '{n} szkody', many: '{n} szkód', other: '{n} szkód' },
    photosReady: { one: '{n} zdjęcie gotowe', few: '{n} zdjęcia gotowe', many: '{n} zdjęć gotowych', other: '{n} zdjęcia gotowe' },
    photos: 'Zdjęcia: {n}',
    photosAndVideos: 'Zdjęcia i wideo: {n}',
    video: 'Wideo',
    close: 'Zamknij',
    prevPhoto: 'Poprzednie zdjęcie',
    nextPhoto: 'Następne zdjęcie',
    show: 'pokaż',
    hide: 'ukryj',
    minimize: 'Pokaż mniejsze',
    acknowledge: 'Potwierdź',
    urgent: 'Pilne',
    toggleDetails: 'Pokaż lub ukryj szczegóły',
    requestShort: 'Zlecenie {room}',
    damageShort: 'Szkoda {room}',
    damageLabel: 'Szkoda',
    requestOpenShort: 'Otwarte',
    requestInProgressShort: 'W toku',
    createMenu: 'Utwórz nowe',
    newRequest: 'Zlecenie serwisowe',
    newRequestHint: 'Pokój, typ, priorytet',
    newDamage: 'Zgłoszenie uszkodzenia',
    newDamageHint: 'Pokój, rodzaj, zdjęcie',
    sendPhoto: 'Wyślij zdjęcie',
    sendPhotoHint: 'na czat',
    roomLabel: 'Pokój',
    roomPlaceholder: 'Wybierz pokój…',
    typeLabel: 'Typ',
    typePlaceholder: 'Wybierz typ…',
    priorityLabel: 'Priorytet',
    priorityNormal: 'Normalny',
    priorityUrgent: 'Pilny',
    descriptionLabel: 'Opis',
    descriptionOptional: 'Opis (opcjonalnie)',
    damageTypeLabel: 'Rodzaj uszkodzenia',
    photoOptional: 'Zdjęcie (opcjonalnie)',
    addPhoto: 'Dodaj zdjęcie',
    changePhoto: 'Inne zdjęcie',
    create: 'Utwórz',
    creating: 'Tworzenie…',
    requestCreated: 'Zlecenie utworzone.',
    damageCreated: 'Zgłoszenie uszkodzenia utworzone.',
    chooseRoom: 'Wybierz pokój.',
    chooseType: 'Wybierz typ.',
    descriptionRequired: 'Krótko opisz uszkodzenie.',
  },
  pt: {
    openRequests: { one: '{n} pedido aberto', other: '{n} pedidos abertos' },
    openDamages: { one: '{n} dano', other: '{n} danos' },
    photosReady: { one: '{n} foto pronta', other: '{n} fotos prontas' },
    photos: '{n} fotos',
    photosAndVideos: '{n} fotos e vídeos',
    video: 'Vídeo',
    close: 'Fechar',
    prevPhoto: 'Foto anterior',
    nextPhoto: 'Foto seguinte',
    show: 'mostrar',
    hide: 'ocultar',
    minimize: 'Mostrar mais pequeno',
    acknowledge: 'Confirmar',
    urgent: 'Urgente',
    toggleDetails: 'Mostrar ou ocultar detalhes',
    requestShort: 'Pedido {room}',
    damageShort: 'Dano {room}',
    damageLabel: 'Dano',
    requestOpenShort: 'Aberto',
    requestInProgressShort: 'Em curso',
    createMenu: 'Criar novo',
    newRequest: 'Pedido de serviço',
    newRequestHint: 'Quarto, tipo, prioridade',
    newDamage: 'Registo de dano',
    newDamageHint: 'Quarto, tipo, foto',
    sendPhoto: 'Enviar foto',
    sendPhotoHint: 'para o chat',
    roomLabel: 'Quarto',
    roomPlaceholder: 'Escolher quarto…',
    typeLabel: 'Tipo',
    typePlaceholder: 'Escolher tipo…',
    priorityLabel: 'Prioridade',
    priorityNormal: 'Normal',
    priorityUrgent: 'Urgente',
    descriptionLabel: 'Descrição',
    descriptionOptional: 'Descrição (opcional)',
    damageTypeLabel: 'Tipo de dano',
    photoOptional: 'Foto (opcional)',
    addPhoto: 'Adicionar foto',
    changePhoto: 'Outra foto',
    create: 'Criar',
    creating: 'A criar…',
    requestCreated: 'Pedido criado.',
    damageCreated: 'Registo de dano criado.',
    chooseRoom: 'Escolha um quarto.',
    chooseType: 'Escolha um tipo.',
    descriptionRequired: 'Descreva brevemente o dano.',
  },
  tr: {
    openRequests: { one: '{n} açık talep', other: '{n} açık talep' },
    openDamages: { one: '{n} hasar', other: '{n} hasar' },
    photosReady: { one: '{n} fotoğraf hazır', other: '{n} fotoğraf hazır' },
    photos: '{n} fotoğraf',
    photosAndVideos: '{n} fotoğraf ve video',
    video: 'Video',
    close: 'Kapat',
    prevPhoto: 'Önceki fotoğraf',
    nextPhoto: 'Sonraki fotoğraf',
    show: 'göster',
    hide: 'gizle',
    minimize: 'Küçült',
    acknowledge: 'Onayla',
    urgent: 'Acil',
    toggleDetails: 'Ayrıntıları göster veya gizle',
    requestShort: 'Talep {room}',
    damageShort: 'Hasar {room}',
    damageLabel: 'Hasar',
    requestOpenShort: 'Açık',
    requestInProgressShort: 'Devam ediyor',
    createMenu: 'Yeni oluştur',
    newRequest: 'Servis talebi',
    newRequestHint: 'Oda, tür, öncelik',
    newDamage: 'Hasar bildirimi',
    newDamageHint: 'Oda, tür, fotoğraf',
    sendPhoto: 'Fotoğraf gönder',
    sendPhotoHint: 'sohbete',
    roomLabel: 'Oda',
    roomPlaceholder: 'Oda seçin…',
    typeLabel: 'Tür',
    typePlaceholder: 'Tür seçin…',
    priorityLabel: 'Öncelik',
    priorityNormal: 'Normal',
    priorityUrgent: 'Acil',
    descriptionLabel: 'Açıklama',
    descriptionOptional: 'Açıklama (isteğe bağlı)',
    damageTypeLabel: 'Hasar türü',
    photoOptional: 'Fotoğraf (isteğe bağlı)',
    addPhoto: 'Fotoğraf ekle',
    changePhoto: 'Başka fotoğraf',
    create: 'Oluştur',
    creating: 'Oluşturuluyor…',
    requestCreated: 'Servis talebi oluşturuldu.',
    damageCreated: 'Hasar bildirimi oluşturuldu.',
    chooseRoom: 'Lütfen bir oda seçin.',
    chooseType: 'Lütfen bir tür seçin.',
    descriptionRequired: 'Lütfen hasarı kısaca açıklayın.',
  },
  uk: {
    openRequests: { one: '{n} відкритий запит', few: '{n} відкриті запити', many: '{n} відкритих запитів', other: '{n} відкритих запитів' },
    openDamages: { one: '{n} пошкодження', few: '{n} пошкодження', many: '{n} пошкоджень', other: '{n} пошкоджень' },
    photosReady: { one: '{n} фото готове', few: '{n} фото готові', many: '{n} фото готові', other: '{n} фото готові' },
    photos: '{n} фото',
    photosAndVideos: '{n} фото й відео',
    video: 'Відео',
    close: 'Закрити',
    prevPhoto: 'Попереднє фото',
    nextPhoto: 'Наступне фото',
    show: 'показати',
    hide: 'сховати',
    minimize: 'Показати меншим',
    acknowledge: 'Підтвердити',
    urgent: 'Терміново',
    toggleDetails: 'Показати або сховати деталі',
    requestShort: 'Запит {room}',
    damageShort: 'Пошкодження {room}',
    damageLabel: 'Пошкодження',
    requestOpenShort: 'Відкрито',
    requestInProgressShort: 'У роботі',
    createMenu: 'Створити',
    newRequest: 'Сервісний запит',
    newRequestHint: 'Номер, тип, пріоритет',
    newDamage: 'Повідомлення про пошкодження',
    newDamageHint: 'Номер, вид, фото',
    sendPhoto: 'Надіслати фото',
    sendPhotoHint: 'у чат',
    roomLabel: 'Номер',
    roomPlaceholder: 'Оберіть номер…',
    typeLabel: 'Тип',
    typePlaceholder: 'Оберіть тип…',
    priorityLabel: 'Пріоритет',
    priorityNormal: 'Звичайний',
    priorityUrgent: 'Терміново',
    descriptionLabel: 'Опис',
    descriptionOptional: 'Опис (необов’язково)',
    damageTypeLabel: 'Вид пошкодження',
    photoOptional: 'Фото (необов’язково)',
    addPhoto: 'Додати фото',
    changePhoto: 'Інше фото',
    create: 'Створити',
    creating: 'Створення…',
    requestCreated: 'Запит створено.',
    damageCreated: 'Повідомлення про пошкодження створено.',
    chooseRoom: 'Оберіть номер.',
    chooseType: 'Оберіть тип.',
    descriptionRequired: 'Коротко опишіть пошкодження.',
  },
};

function plural(locale: SupportedLocale, forms: PluralForms, n: number): string {
  const cat = new Intl.PluralRules(locale).select(n) as keyof PluralForms;
  return (forms[cat] ?? forms.other).replace('{n}', String(n));
}

/** Damage kinds for the create form, in the API's order. */
export function damageTypeOptions(preferredLocale?: string | null): { value: string; label: string }[] {
  const types = DAMAGE_TYPES[resolveLocale(preferredLocale)];
  return Object.entries(types).map(([value, label]) => ({ value, label }));
}

type RawStrings = Omit<
  BaseChatUiStrings,
  'replyingTo' | 'room' | 'requestClaimedBy' | 'requestInProgressBy' | 'damageType'
> & {
  replyingTo: string;
  room: string;
  requestClaimedBy: string;
  requestInProgressBy: string;
};

const STRINGS: Record<SupportedLocale, RawStrings> = {
  de: {
    title: 'Chat',
    subtitle: 'Team-Kanal · PrizeBern',
    loading: 'Laden…',
    empty: 'Noch keine Nachrichten oder Meldungen.',
    today: 'Heute',
    yesterday: 'Gestern',
    showOriginal: 'Original anzeigen',
    showTranslation: 'Übersetzung anzeigen',
    aiTranslated: 'Diese Nachricht wurde von KI übersetzt',
    more: 'Mehr',
    moreEmojis: 'Mehr Emojis',
    emojis: 'Emojis',
    back: 'Zurück',
    reply: 'Antworten',
    delete: 'Löschen',
    deleteConfirm: 'Diese Nachricht wirklich löschen?',
    cancel: 'Abbrechen',
    deletedMessage: 'Gelöschte Nachricht',
    replyingTo: 'Antwort an {name}',
    placeholder: 'Nachricht… @ für Erwähnung',
    attachPhoto: 'Foto anhängen',
    removePhoto: 'Foto entfernen',
    photoMessage: 'Foto',
    photoAlt: 'Chat-Foto',
    photoUploadFailed: 'Foto konnte nicht hochgeladen werden',
    videoNotAllowed: 'Videos können nicht im Chat gesendet werden. Bitte nur ein Foto anhängen.',
    photoTooLarge: 'Die Datei ist zu groß (maximal 25 MB).',
    photoNotSupported: 'Dieser Dateityp wird nicht unterstützt. Bitte ein Foto wählen.',
    noPostPermission: 'Keine Berechtigung zum Schreiben.',
    serviceRequest: 'Serviceanfrage',
    damageReport: 'Schadensmeldung',
    room: 'Zimmer {roomNumber}',
    claim: 'Übernehmen',
    markDone: 'Erledigt',
    requestOpen: 'Offen — noch nicht übernommen',
    requestClaimed: 'Übernommen',
    requestClaimedBy: 'Übernommen von {who}',
    requestInProgress: 'In Bearbeitung',
    requestInProgressBy: 'In Bearbeitung · {who}',
    requestDone: 'Erledigt',
    requestCancelled: 'Abgebrochen',
    damageReported: 'Gemeldet — wartet auf Prüfung',
    damageAcknowledged: 'Bestätigt',
    damageResolved: 'Erledigt',
    damageReportedOption: 'Gemeldet',
    damageAcknowledgedOption: 'Bestätigt',
    damageResolvedOption: 'Erledigt',
  },
  en: {
    title: 'Chat',
    subtitle: 'Team channel · PrizeBern',
    loading: 'Loading…',
    empty: 'No messages or reports yet.',
    today: 'Today',
    yesterday: 'Yesterday',
    showOriginal: 'Show original',
    showTranslation: 'Show translation',
    aiTranslated: 'This message was translated by AI',
    more: 'More',
    moreEmojis: 'More emojis',
    emojis: 'Emojis',
    back: 'Back',
    reply: 'Reply',
    delete: 'Delete',
    deleteConfirm: 'Delete this message?',
    cancel: 'Cancel',
    deletedMessage: 'Deleted message',
    replyingTo: 'Replying to {name}',
    placeholder: 'Message… @ to mention',
    attachPhoto: 'Attach photo',
    removePhoto: 'Remove photo',
    photoMessage: 'Photo',
    photoAlt: 'Chat photo',
    photoUploadFailed: 'Could not upload photo',
    videoNotAllowed: 'Videos cannot be sent in chat. Please attach a photo instead.',
    photoTooLarge: 'That file is too large (max 25 MB).',
    photoNotSupported: 'This file type is not supported. Please choose a photo.',
    noPostPermission: 'No permission to post.',
    serviceRequest: 'Service request',
    damageReport: 'Damage report',
    room: 'Room {roomNumber}',
    claim: 'Claim',
    markDone: 'Done',
    requestOpen: 'Open — not claimed yet',
    requestClaimed: 'Claimed',
    requestClaimedBy: 'Claimed by {who}',
    requestInProgress: 'In progress',
    requestInProgressBy: 'In progress · {who}',
    requestDone: 'Done',
    requestCancelled: 'Cancelled',
    damageReported: 'Reported — awaiting review',
    damageAcknowledged: 'Acknowledged',
    damageResolved: 'Resolved',
    damageReportedOption: 'Reported',
    damageAcknowledgedOption: 'Acknowledged',
    damageResolvedOption: 'Resolved',
  },
  pt: {
    title: 'Chat',
    subtitle: 'Canal da equipa · PrizeBern',
    loading: 'A carregar…',
    empty: 'Ainda sem mensagens ou relatórios.',
    today: 'Hoje',
    yesterday: 'Ontem',
    showOriginal: 'Mostrar original',
    showTranslation: 'Mostrar tradução',
    aiTranslated: 'Esta mensagem foi traduzida por IA',
    more: 'Mais',
    moreEmojis: 'Mais emojis',
    emojis: 'Emojis',
    back: 'Voltar',
    reply: 'Responder',
    delete: 'Eliminar',
    deleteConfirm: 'Eliminar esta mensagem?',
    cancel: 'Cancelar',
    deletedMessage: 'Mensagem eliminada',
    replyingTo: 'A responder a {name}',
    placeholder: 'Mensagem… @ para mencionar',
    attachPhoto: 'Anexar foto',
    removePhoto: 'Remover foto',
    photoMessage: 'Foto',
    photoAlt: 'Foto do chat',
    photoUploadFailed: 'Não foi possível carregar a foto',
    videoNotAllowed: 'Não é possível enviar vídeos no chat. Anexa uma foto.',
    photoTooLarge: 'O ficheiro é demasiado grande (máx. 25 MB).',
    photoNotSupported: 'Este tipo de ficheiro não é suportado. Escolhe uma foto.',
    noPostPermission: 'Sem permissão para publicar.',
    serviceRequest: 'Pedido de serviço',
    damageReport: 'Relatório de dano',
    room: 'Quarto {roomNumber}',
    claim: 'Assumir',
    markDone: 'Concluído',
    requestOpen: 'Aberto — ainda não assumido',
    requestClaimed: 'Assumido',
    requestClaimedBy: 'Assumido por {who}',
    requestInProgress: 'Em progresso',
    requestInProgressBy: 'Em progresso · {who}',
    requestDone: 'Concluído',
    requestCancelled: 'Cancelado',
    damageReported: 'Reportado — aguarda revisão',
    damageAcknowledged: 'Confirmado',
    damageResolved: 'Resolvido',
    damageReportedOption: 'Reportado',
    damageAcknowledgedOption: 'Confirmado',
    damageResolvedOption: 'Resolvido',
  },
  es: {
    title: 'Chat',
    subtitle: 'Canal del equipo · PrizeBern',
    loading: 'Cargando…',
    empty: 'Aún no hay mensajes o reportes.',
    today: 'Hoy',
    yesterday: 'Ayer',
    showOriginal: 'Mostrar original',
    showTranslation: 'Mostrar traducción',
    aiTranslated: 'Este mensaje fue traducido por IA',
    more: 'Más',
    moreEmojis: 'Más emojis',
    emojis: 'Emojis',
    back: 'Atrás',
    reply: 'Responder',
    delete: 'Eliminar',
    deleteConfirm: '¿Eliminar este mensaje?',
    cancel: 'Cancelar',
    deletedMessage: 'Mensaje eliminado',
    replyingTo: 'Respondiendo a {name}',
    placeholder: 'Mensaje… @ para mencionar',
    attachPhoto: 'Adjuntar foto',
    removePhoto: 'Quitar foto',
    photoMessage: 'Foto',
    photoAlt: 'Foto del chat',
    photoUploadFailed: 'No se pudo subir la foto',
    videoNotAllowed: 'No se pueden enviar videos en el chat. Adjunta una foto.',
    photoTooLarge: 'El archivo es demasiado grande (máx. 25 MB).',
    photoNotSupported: 'Este tipo de archivo no es compatible. Elige una foto.',
    noPostPermission: 'Sin permiso para publicar.',
    serviceRequest: 'Solicitud de servicio',
    damageReport: 'Parte de daño',
    room: 'Habitación {roomNumber}',
    claim: 'Tomar',
    markDone: 'Hecho',
    requestOpen: 'Abierta — aún sin asignar',
    requestClaimed: 'Asignada',
    requestClaimedBy: 'Asignada a {who}',
    requestInProgress: 'En curso',
    requestInProgressBy: 'En curso · {who}',
    requestDone: 'Hecha',
    requestCancelled: 'Cancelada',
    damageReported: 'Reportado — pendiente',
    damageAcknowledged: 'Confirmado',
    damageResolved: 'Resuelto',
    damageReportedOption: 'Reportado',
    damageAcknowledgedOption: 'Confirmado',
    damageResolvedOption: 'Resuelto',
  },
  tr: {
    title: 'Sohbet',
    subtitle: 'Ekip kanalı · PrizeBern',
    loading: 'Yükleniyor…',
    empty: 'Henüz mesaj veya bildirim yok.',
    today: 'Bugün',
    yesterday: 'Dün',
    showOriginal: 'Orijinali göster',
    showTranslation: 'Çeviriyi göster',
    aiTranslated: 'Bu mesaj yapay zeka tarafından çevrildi',
    more: 'Daha fazla',
    moreEmojis: 'Daha fazla emoji',
    emojis: 'Emojiler',
    back: 'Geri',
    reply: 'Yanıtla',
    delete: 'Sil',
    deleteConfirm: 'Bu mesaj silinsin mi?',
    cancel: 'İptal',
    deletedMessage: 'Silinen mesaj',
    replyingTo: '{name} yanıtlanıyor',
    placeholder: 'Mesaj… @ ile bahset',
    attachPhoto: 'Fotoğraf ekle',
    removePhoto: 'Fotoğrafı kaldır',
    photoMessage: 'Fotoğraf',
    photoAlt: 'Sohbet fotoğrafı',
    photoUploadFailed: 'Fotoğraf yüklenemedi',
    videoNotAllowed: 'Sohbete video gönderilemez. Lütfen bir fotoğraf ekleyin.',
    photoTooLarge: 'Dosya çok büyük (en fazla 25 MB).',
    photoNotSupported: 'Bu dosya türü desteklenmiyor. Lütfen bir fotoğraf seçin.',
    noPostPermission: 'Yazma izniniz yok.',
    serviceRequest: 'Servis talebi',
    damageReport: 'Hasar bildirimi',
    room: 'Oda {roomNumber}',
    claim: 'Üstlen',
    markDone: 'Bitti',
    requestOpen: 'Açık — henüz alınmadı',
    requestClaimed: 'Alındı',
    requestClaimedBy: '{who} aldı',
    requestInProgress: 'Devam ediyor',
    requestInProgressBy: 'Devam ediyor · {who}',
    requestDone: 'Tamamlandı',
    requestCancelled: 'İptal',
    damageReported: 'Bildirildi — inceleme bekliyor',
    damageAcknowledged: 'Onaylandı',
    damageResolved: 'Çözüldü',
    damageReportedOption: 'Bildirildi',
    damageAcknowledgedOption: 'Onaylandı',
    damageResolvedOption: 'Çözüldü',
  },
  uk: {
    title: 'Чат',
    subtitle: 'Командний канал · PrizeBern',
    loading: 'Завантаження…',
    empty: 'Ще немає повідомлень або звітів.',
    today: 'Сьогодні',
    yesterday: 'Вчора',
    showOriginal: 'Показати оригінал',
    showTranslation: 'Показати переклад',
    aiTranslated: 'Це повідомлення перекладено ШІ',
    more: 'Більше',
    moreEmojis: 'Більше емодзі',
    emojis: 'Емодзі',
    back: 'Назад',
    reply: 'Відповісти',
    delete: 'Видалити',
    deleteConfirm: 'Видалити це повідомлення?',
    cancel: 'Скасувати',
    deletedMessage: 'Видалене повідомлення',
    replyingTo: 'Відповідь {name}',
    placeholder: 'Повідомлення… @ щоб згадати',
    attachPhoto: 'Додати фото',
    removePhoto: 'Прибрати фото',
    photoMessage: 'Фото',
    photoAlt: 'Фото в чаті',
    photoUploadFailed: 'Не вдалося завантажити фото',
    videoNotAllowed: 'Відео не можна надсилати в чат. Будь ласка, додайте фото.',
    photoTooLarge: 'Файл завеликий (максимум 25 МБ).',
    photoNotSupported: 'Цей тип файлу не підтримується. Будь ласка, виберіть фото.',
    noPostPermission: 'Немає дозволу на публікацію.',
    serviceRequest: 'Сервісний запит',
    damageReport: 'Повідомлення про пошкодження',
    room: 'Кімната {roomNumber}',
    claim: 'Взяти',
    markDone: 'Готово',
    requestOpen: 'Відкрито — ще не взято',
    requestClaimed: 'Взято',
    requestClaimedBy: 'Взято {who}',
    requestInProgress: 'В роботі',
    requestInProgressBy: 'В роботі · {who}',
    requestDone: 'Виконано',
    requestCancelled: 'Скасовано',
    damageReported: 'Повідомлено — очікує перевірки',
    damageAcknowledged: 'Підтверджено',
    damageResolved: 'Вирішено',
    damageReportedOption: 'Повідомлено',
    damageAcknowledgedOption: 'Підтверджено',
    damageResolvedOption: 'Вирішено',
  },
  pl: {
    title: 'Czat',
    subtitle: 'Kanał zespołu · PrizeBern',
    loading: 'Ładowanie…',
    empty: 'Brak wiadomości lub zgłoszeń.',
    today: 'Dziś',
    yesterday: 'Wczoraj',
    showOriginal: 'Pokaż oryginał',
    showTranslation: 'Pokaż tłumaczenie',
    aiTranslated: 'Ta wiadomość została przetłumaczona przez AI',
    more: 'Więcej',
    moreEmojis: 'Więcej emoji',
    emojis: 'Emoji',
    back: 'Wstecz',
    reply: 'Odpowiedz',
    delete: 'Usuń',
    deleteConfirm: 'Usunąć tę wiadomość?',
    cancel: 'Anuluj',
    deletedMessage: 'Usunięta wiadomość',
    replyingTo: 'Odpowiedź do {name}',
    placeholder: 'Wiadomość… @ aby wspomnieć',
    attachPhoto: 'Dołącz zdjęcie',
    removePhoto: 'Usuń zdjęcie',
    photoMessage: 'Zdjęcie',
    photoAlt: 'Zdjęcie z czatu',
    photoUploadFailed: 'Nie udało się przesłać zdjęcia',
    videoNotAllowed: 'Nie można wysyłać filmów na czacie. Dołącz zdjęcie.',
    photoTooLarge: 'Plik jest za duży (maks. 25 MB).',
    photoNotSupported: 'Ten typ pliku nie jest obsługiwany. Wybierz zdjęcie.',
    noPostPermission: 'Brak uprawnień do pisania.',
    serviceRequest: 'Zlecenie serwisowe',
    damageReport: 'Zgłoszenie uszkodzenia',
    room: 'Pokój {roomNumber}',
    claim: 'Przejmij',
    markDone: 'Gotowe',
    requestOpen: 'Otwarte — jeszcze nie przejęte',
    requestClaimed: 'Przejęte',
    requestClaimedBy: 'Przejęte przez {who}',
    requestInProgress: 'W toku',
    requestInProgressBy: 'W toku · {who}',
    requestDone: 'Wykonane',
    requestCancelled: 'Anulowane',
    damageReported: 'Zgłoszone — oczekuje na weryfikację',
    damageAcknowledged: 'Potwierdzone',
    damageResolved: 'Rozwiązane',
    damageReportedOption: 'Zgłoszone',
    damageAcknowledgedOption: 'Potwierdzone',
    damageResolvedOption: 'Rozwiązane',
  },
};

export function chatUi(preferredLocale?: string | null): ChatUiStrings {
  const locale = resolveLocale(preferredLocale);
  const s = STRINGS[locale];
  const types = DAMAGE_TYPES[locale];
  const x = EXTRA[locale];
  return {
    ...s,
    ...x,
    openRequests: (n: number) => plural(locale, x.openRequests, n),
    openDamages: (n: number) => plural(locale, x.openDamages, n),
    photosReady: (n: number) => plural(locale, x.photosReady, n),
    photoCount: (urls: string[]) => {
      const video = urls.some(isTeamChatVideoUrl);
      if (urls.length < 2) return video ? x.video : s.photoMessage;
      return (video ? x.photosAndVideos : x.photos).replace('{n}', String(urls.length));
    },
    requestShort: (roomNumber: string) => x.requestShort.replace('{room}', roomNumber),
    damageShort: (roomNumber: string) => x.damageShort.replace('{room}', roomNumber),
    replyingTo: (name: string) => s.replyingTo.replace('{name}', name),
    room: (roomNumber: string) => s.room.replace('{roomNumber}', roomNumber),
    requestClaimedBy: (who: string) => s.requestClaimedBy.replace('{who}', who),
    requestInProgressBy: (who: string) => s.requestInProgressBy.replace('{who}', who),
    damageType: (code: string) => types[code] ?? code.replace(/_/g, ' '),
  };
}

export function dayLabel(iso: string, preferredLocale?: string | null): string {
  const locale = resolveLocale(preferredLocale);
  const s = STRINGS[locale];
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  const same =
    (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, now)) return s.today;
  if (same(d, yesterday)) return s.yesterday;
  const tag =
    locale === 'en'
      ? 'en-CH'
      : locale === 'pt'
        ? 'pt-PT'
        : locale === 'es'
          ? 'es-ES'
          : locale === 'tr'
            ? 'tr-TR'
            : locale === 'uk'
              ? 'uk-UA'
              : locale === 'pl'
                ? 'pl-PL'
                : 'de-CH';
  return d.toLocaleDateString(tag, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** The mouse is on marked text: there the menu of the browser is wanted, it can copy the text. */
export function isOnMarkedText(e: { target: EventTarget }): boolean {
  const marked = window.getSelection();
  return !!marked && !marked.isCollapsed && marked.containsNode(e.target as Node, true);
}
