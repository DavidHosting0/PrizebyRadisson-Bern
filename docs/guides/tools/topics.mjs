// One colour per topic (a functional area of the software, not a role).
// The colour carries the cover, chapter numbers, steps and pins. It must carry
// white text and print well.

export const TOPICS = {
  vorlage: { code: 'VOR', name: 'Vorlage', folder: '00 Vorlage', color: '#334155', order: 0, nameEn: 'Template' },
  grundlagen: { code: 'GRU', name: 'Grundlagen', folder: '01 Grundlagen', color: '#334155', order: 1, nameEn: 'Basics' },
  gaeste: { code: 'GST', name: 'Gäste & Anreise', folder: '02 Gäste & Anreise', color: '#0E7490', order: 2, nameEn: 'Guests & Arrivals' },
  zimmer: { code: 'ZIM', name: 'Zimmer & Reinigung', folder: '03 Zimmer & Reinigung', color: '#15803D', order: 3, nameEn: 'Rooms & Cleaning' },
  service: { code: 'SRV', name: 'Service & Anliegen', folder: '04 Service & Anliegen', color: '#C2410C', order: 4, nameEn: 'Service & Requests' },
  schicht: { code: 'SCH', name: 'Schicht & Team', folder: '05 Schicht & Team', color: '#7E2A73', order: 5, nameEn: 'Shifts & Team' },
  kueche: { code: 'KUE', name: 'Küche & Frühstück', folder: '06 Küche & Frühstück', color: '#A16207', order: 6, nameEn: 'Kitchen & Breakfast' },
  planung: { code: 'PLN', name: 'Planung & Bewertungen', folder: '07 Planung & Bewertungen', color: '#BE185D', order: 7, nameEn: 'Planning & Reviews' },
  puzzel: { code: 'PUZ', name: 'Puzzel', folder: '08 Puzzel', color: '#1D4ED8', order: 8, nameEn: 'Puzzel' },
  inventur: { code: 'INV', name: 'Inventur', folder: '09 Inventur', color: '#7C2D12', order: 9, brand: 'Prize Inventur', nameEn: 'Inventory' },
  admin: { code: 'ADM', name: 'Administration', folder: '10 Administration', color: '#4D7C0F', order: 10, nameEn: 'Administration' },
};

/**
 * A topic with its name and PDF folder in one language ("de" or "en"). The English
 * folder is the German number with the English name ("03 Rooms & Cleaning").
 */
export function topicIn(key, lang = 'de') {
  const topic = TOPICS[key];
  if (!topic || lang === 'de') return topic;
  return { ...topic, name: topic.nameEn, folder: `${topic.folder.slice(0, 2)} ${topic.nameEn}` };
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}

/** Mix a colour with white (amount 0..1 = share of white). */
export function tint(hex, amount) {
  const rgb = hexToRgb(hex);
  return rgbToHex(rgb.map((v) => v + (255 - v) * amount));
}

/** Mix a colour with black (amount 0..1 = share of black). */
export function shade(hex, amount) {
  const rgb = hexToRgb(hex);
  return rgbToHex(rgb.map((v) => v * (1 - amount)));
}

export function topicPalette(topicKey) {
  const topic = TOPICS[topicKey];
  if (!topic) throw new Error(`Unknown topic "${topicKey}". Known: ${Object.keys(TOPICS).join(', ')}`);
  return {
    c: topic.color,
    dark: shade(topic.color, 0.28),
    tint: tint(topic.color, 0.93),
    tint2: tint(topic.color, 0.82),
    soft: tint(topic.color, 0.55),
  };
}
