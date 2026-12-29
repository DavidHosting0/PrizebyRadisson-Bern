import { intlLocale, resolveLocale, type SupportedLocale, type WeatherKind } from '@housekeeping/shared';
import type { DayEvent } from './day-info';

/** Plural forms by Intl.PluralRules category; a missing category falls back to `other`. */
type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

type Raw = {
  today: string;
  now: string;
  tomorrow: string;
  hour: string;
  week: string;
  /** What the sky is like, and a sentence that fits. */
  sky: Record<WeatherKind | 'clearNight', [string, string]>;
  celebrated: string;
  confetti: string;
  aare: string;
  aareCold: string;
  aareFresh: string;
  aareWarm: string;
  bernese: string;
  nextWord: string;
  sun: string;
  longer: Forms;
  shorter: Forms;
  /** # days, {event} as named below. */
  until: Forms;
  events: Record<DayEvent, string>;
  joy: string;
  /** Whom to thank for the weather and for the Aare. */
  sources: [string, string];
};

const STRINGS: Record<SupportedLocale, Raw> = {
  de: {
    today: 'Heute',
    now: 'Jetzt',
    tomorrow: 'Morgen',
    hour: '{h} Uhr',
    week: 'Woche {week} · Tag {day} von {days}',
    sky: {
      clear: ['Klar', 'Heute sieht man die Alpen'],
      clearNight: ['Klar', 'Heute sieht man die Sterne'],
      cloudy: ['Bewölkt', 'Trocken, gut für die Altstadt'],
      rain: ['Regen', 'Schirme gibt es unter Leihartikel'],
      snow: ['Schneefall', 'Vor dem Eingang kann es glatt sein'],
      fog: ['Nebel', 'Auf dem Gurten scheint oft die Sonne'],
      storm: ['Gewitter', 'Schirme gibt es unter Leihartikel'],
    },
    celebrated: 'Das wird heute gefeiert',
    confetti: 'Konfetti',
    aare: 'Aare: {temp} Grad',
    aareCold: 'Nur für ganz Mutige',
    aareFresh: 'Erfrischend, aber es geht',
    aareWarm: 'Die Badehose nicht vergessen',
    bernese: 'Berndeutsch für: {meaning}',
    nextWord: 'Nächstes Wort',
    sun: 'Sonne von {rise} bis {set}',
    longer: { one: 'Morgen # Minute länger hell', other: 'Morgen # Minuten länger hell' },
    shorter: { one: 'Morgen # Minute kürzer hell', other: 'Morgen # Minuten kürzer hell' },
    until: { one: 'Noch # Tag bis {event}', other: 'Noch # Tage bis {event}' },
    events: {
      valentine: 'zum Valentinstag',
      spring: 'zum Frühlingsanfang',
      summer: 'zum Sommeranfang',
      swissDay: 'zum 1. August',
      onionMarket: 'zum Zibelemärit',
      christmas: 'Weihnachten',
      newYearsEve: 'Silvester',
    },
    joy: 'Vorfreude ist die schönste Freude',
    sources: ['Wetter: MET Norway', 'Aare: BAFU'],
  },
  en: {
    today: 'Today',
    now: 'Now',
    tomorrow: 'Tomorrow',
    hour: '{h}:00',
    week: 'Week {week} · day {day} of {days}',
    sky: {
      clear: ['Clear', 'You can see the Alps today'],
      clearNight: ['Clear', 'You can see the stars tonight'],
      cloudy: ['Cloudy', 'Dry, good for the old town'],
      rain: ['Rain', 'Umbrellas are under loan items'],
      snow: ['Snowfall', 'It may be slippery at the entrance'],
      fog: ['Fog', 'Up on the Gurten the sun often shines'],
      storm: ['Thunderstorm', 'Umbrellas are under loan items'],
    },
    celebrated: 'That is celebrated today',
    confetti: 'Confetti',
    aare: 'Aare: {temp} degrees',
    aareCold: 'Only for the very brave',
    aareFresh: 'Refreshing, but doable',
    aareWarm: 'Do not forget your swimwear',
    bernese: 'Bernese German for: {meaning}',
    nextWord: 'Next word',
    sun: 'Sun from {rise} to {set}',
    longer: { one: '# more minute of daylight tomorrow', other: '# more minutes of daylight tomorrow' },
    shorter: { one: '# less minute of daylight tomorrow', other: '# fewer minutes of daylight tomorrow' },
    until: { one: '# day until {event}', other: '# days until {event}' },
    events: {
      valentine: "Valentine's Day",
      spring: 'the start of spring',
      summer: 'the start of summer',
      swissDay: 'Swiss National Day',
      onionMarket: 'the onion market',
      christmas: 'Christmas Eve',
      newYearsEve: "New Year's Eve",
    },
    joy: 'Looking forward to it is half the fun',
    sources: ['Weather: MET Norway', 'Aare: FOEN'],
  },
  es: {
    today: 'Hoy',
    now: 'Ahora',
    tomorrow: 'Mañana',
    hour: '{h}:00',
    week: 'Semana {week} · día {day} de {days}',
    sky: {
      clear: ['Despejado', 'Hoy se ven los Alpes'],
      clearNight: ['Despejado', 'Hoy se ven las estrellas'],
      cloudy: ['Nublado', 'Seco, ideal para el casco antiguo'],
      rain: ['Lluvia', 'Hay paraguas en los préstamos'],
      snow: ['Nieve', 'La entrada puede estar resbaladiza'],
      fog: ['Niebla', 'En el Gurten suele brillar el sol'],
      storm: ['Tormenta', 'Hay paraguas en los préstamos'],
    },
    celebrated: 'Es lo que se celebra hoy',
    confetti: 'Confeti',
    aare: 'Aare: {temp} grados',
    aareCold: 'Solo para los más valientes',
    aareFresh: 'Refrescante, pero se puede',
    aareWarm: 'No olvides el bañador',
    bernese: 'En dialecto de Berna: {meaning}',
    nextWord: 'Siguiente palabra',
    sun: 'Sol de {rise} a {set}',
    longer: { one: 'Mañana # minuto más de luz', other: 'Mañana # minutos más de luz' },
    shorter: { one: 'Mañana # minuto menos de luz', other: 'Mañana # minutos menos de luz' },
    until: { one: 'Falta # día para {event}', other: 'Faltan # días para {event}' },
    events: {
      valentine: 'San Valentín',
      spring: 'la primavera',
      summer: 'el verano',
      swissDay: 'la fiesta nacional suiza',
      onionMarket: 'el mercado de la cebolla',
      christmas: 'Nochebuena',
      newYearsEve: 'Nochevieja',
    },
    joy: 'Esperarlo ya es media fiesta',
    sources: ['Tiempo: MET Norway', 'Aare: FOEN'],
  },
  pl: {
    today: 'Dziś',
    now: 'Teraz',
    tomorrow: 'Jutro',
    hour: '{h}:00',
    week: 'Tydzień {week} · dzień {day} z {days}',
    sky: {
      clear: ['Bezchmurnie', 'Dziś widać Alpy'],
      clearNight: ['Bezchmurnie', 'Dziś widać gwiazdy'],
      cloudy: ['Pochmurno', 'Sucho, dobrze na spacer po starówce'],
      rain: ['Deszcz', 'Parasole są w wypożyczeniach'],
      snow: ['Śnieg', 'Przed wejściem może być ślisko'],
      fog: ['Mgła', 'Na Gurten często świeci słońce'],
      storm: ['Burza', 'Parasole są w wypożyczeniach'],
    },
    celebrated: 'To dziś świętujemy',
    confetti: 'Konfetti',
    aare: 'Aare: {temp} stopnia',
    aareCold: 'Tylko dla bardzo odważnych',
    aareFresh: 'Orzeźwiająca, ale da się',
    aareWarm: 'Nie zapomnij stroju kąpielowego',
    bernese: 'Po berneńsku: {meaning}',
    nextWord: 'Następne słowo',
    sun: 'Słońce od {rise} do {set}',
    longer: { one: 'Jutro o # minutę dłużej jasno', few: 'Jutro o # minuty dłużej jasno', other: 'Jutro o # minut dłużej jasno' },
    shorter: { one: 'Jutro o # minutę krócej jasno', few: 'Jutro o # minuty krócej jasno', other: 'Jutro o # minut krócej jasno' },
    until: { one: 'Jeszcze # dzień: {event}', other: 'Jeszcze # dni: {event}' },
    events: {
      valentine: 'walentynki',
      spring: 'początek wiosny',
      summer: 'początek lata',
      swissDay: 'święto Szwajcarii',
      onionMarket: 'targ cebulowy',
      christmas: 'Wigilia',
      newYearsEve: 'sylwester',
    },
    joy: 'Czekanie też jest przyjemne',
    sources: ['Pogoda: MET Norway', 'Aare: FOEN'],
  },
  pt: {
    today: 'Hoje',
    now: 'Agora',
    tomorrow: 'Amanhã',
    hour: '{h}:00',
    week: 'Semana {week} · dia {day} de {days}',
    sky: {
      clear: ['Céu limpo', 'Hoje veem-se os Alpes'],
      clearNight: ['Céu limpo', 'Hoje veem-se as estrelas'],
      cloudy: ['Nublado', 'Seco, bom para o centro histórico'],
      rain: ['Chuva', 'Há guarda-chuvas nos empréstimos'],
      snow: ['Neve', 'A entrada pode estar escorregadia'],
      fog: ['Nevoeiro', 'No Gurten há muitas vezes sol'],
      storm: ['Trovoada', 'Há guarda-chuvas nos empréstimos'],
    },
    celebrated: 'É o que se celebra hoje',
    confetti: 'Confetes',
    aare: 'Aare: {temp} graus',
    aareCold: 'Só para os mais corajosos',
    aareFresh: 'Refrescante, mas dá',
    aareWarm: 'Não te esqueças do fato de banho',
    bernese: 'No dialeto de Berna: {meaning}',
    nextWord: 'Palavra seguinte',
    sun: 'Sol das {rise} às {set}',
    longer: { one: 'Amanhã mais # minuto de luz', other: 'Amanhã mais # minutos de luz' },
    shorter: { one: 'Amanhã menos # minuto de luz', other: 'Amanhã menos # minutos de luz' },
    until: { one: 'Falta # dia para {event}', other: 'Faltam # dias para {event}' },
    events: {
      valentine: 'o Dia dos Namorados',
      spring: 'a primavera',
      summer: 'o verão',
      swissDay: 'o dia nacional da Suíça',
      onionMarket: 'o mercado da cebola',
      christmas: 'a véspera de Natal',
      newYearsEve: 'o fim do ano',
    },
    joy: 'Esperar já é meia festa',
    sources: ['Tempo: MET Norway', 'Aare: FOEN'],
  },
  tr: {
    today: 'Bugün',
    now: 'Şimdi',
    tomorrow: 'Yarın',
    hour: '{h}:00',
    week: '{week}. hafta · yılın {day}. günü ({days})',
    sky: {
      clear: ['Açık', 'Bugün Alpler görünüyor'],
      clearNight: ['Açık', 'Bugün yıldızlar görünüyor'],
      cloudy: ['Bulutlu', 'Kuru, eski şehir için güzel'],
      rain: ['Yağmur', 'Şemsiyeler ödünç eşyalarda'],
      snow: ['Kar yağışı', 'Girişin önü kaygan olabilir'],
      fog: ['Sis', 'Gurten tepesinde çoğu zaman güneş var'],
      storm: ['Fırtına', 'Şemsiyeler ödünç eşyalarda'],
    },
    celebrated: 'Bugün bu kutlanıyor',
    confetti: 'Konfeti',
    aare: 'Aare: {temp} derece',
    aareCold: 'Sadece çok cesurlar için',
    aareFresh: 'Serin ama girilir',
    aareWarm: 'Mayonu unutma',
    bernese: 'Bern lehçesinde: {meaning}',
    nextWord: 'Sonraki kelime',
    sun: 'Güneş {rise} – {set}',
    longer: { other: 'Yarın # dakika daha uzun aydınlık' },
    shorter: { other: 'Yarın # dakika daha kısa aydınlık' },
    until: { other: '{event}: # gün kaldı' },
    events: {
      valentine: 'Sevgililer Günü',
      spring: 'İlkbahar',
      summer: 'Yaz',
      swissDay: 'İsviçre Ulusal Günü',
      onionMarket: 'Soğan pazarı',
      christmas: 'Noel arifesi',
      newYearsEve: 'Yılbaşı gecesi',
    },
    joy: 'Beklemek de güzel',
    sources: ['Hava: MET Norway', 'Aare: FOEN'],
  },
  uk: {
    today: 'Сьогодні',
    now: 'Зараз',
    tomorrow: 'Завтра',
    hour: '{h}:00',
    week: 'Тиждень {week} · день {day} з {days}',
    sky: {
      clear: ['Ясно', 'Сьогодні видно Альпи'],
      clearNight: ['Ясно', 'Сьогодні видно зорі'],
      cloudy: ['Хмарно', 'Сухо, гарно для старого міста'],
      rain: ['Дощ', 'Парасолі є в позиках'],
      snow: ['Сніг', 'Перед входом може бути слизько'],
      fog: ['Туман', 'На Гуртені часто світить сонце'],
      storm: ['Гроза', 'Парасолі є в позиках'],
    },
    celebrated: 'Це святкують сьогодні',
    confetti: 'Конфеті',
    aare: 'Ааре: {temp} градуса',
    aareCold: 'Лише для найсміливіших',
    aareFresh: 'Освіжає, але можна',
    aareWarm: 'Не забудьте купальник',
    bernese: 'Бернською: {meaning}',
    nextWord: 'Наступне слово',
    sun: 'Сонце з {rise} до {set}',
    longer: { one: 'Завтра на # хвилину довше світло', few: 'Завтра на # хвилини довше світло', other: 'Завтра на # хвилин довше світло' },
    shorter: { one: 'Завтра на # хвилину менше світла', few: 'Завтра на # хвилини менше світла', other: 'Завтра на # хвилин менше світла' },
    until: { one: 'Ще # день: {event}', few: 'Ще # дні: {event}', other: 'Ще # днів: {event}' },
    events: {
      valentine: 'День Валентина',
      spring: 'початок весни',
      summer: 'початок літа',
      swissDay: 'національне свято Швейцарії',
      onionMarket: 'цибулевий ярмарок',
      christmas: 'Святвечір',
      newYearsEve: 'новорічна ніч',
    },
    joy: 'Чекати теж приємно',
    sources: ['Погода: MET Norway', 'Ааре: FOEN'],
  },
};

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));

export function dayUi(locale: string) {
  const resolved = resolveLocale(locale);
  const raw = STRINGS[resolved];
  const rules = new Intl.PluralRules(intlLocale(resolved));
  const plural = (forms: Forms, count: number) => (forms[rules.select(count)] ?? forms.other).replace('#', String(count));
  return {
    ...raw,
    german: resolved === 'de',
    hour: (h: number) => fill(raw.hour, { h: String(h).padStart(2, '0') }),
    week: (week: number, day: number, days: number) => fill(raw.week, { week, day, days }),
    aare: (temp: string) => fill(raw.aare, { temp }),
    aareSub: (temp: number) => (temp < 14 ? raw.aareCold : temp < 18 ? raw.aareFresh : raw.aareWarm),
    bernese: (meaning: string) => fill(raw.bernese, { meaning }),
    sun: (rise: string, set: string) => fill(raw.sun, { rise, set }),
    daylight: (minutes: number) => plural(minutes >= 0 ? raw.longer : raw.shorter, Math.abs(minutes)),
    until: (days: number, event: DayEvent) => fill(plural(raw.until, days), { event: raw.events[event] }),
  };
}
