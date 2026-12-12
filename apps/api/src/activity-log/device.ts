/**
 * Short, readable device description from the User-Agent header,
 * e.g. "iPhone · Safari", "Android-Tablet · Chrome", "Windows-PC · Edge".
 */
export function describeDevice(userAgent?: string | null, origin?: string | null): string | null {
  if (!userAgent) return null;
  const ua = userAgent;

  let device: string | null = null;
  if (/iPad/.test(ua)) device = 'iPad';
  else if (/iPhone/.test(ua)) device = 'iPhone';
  else if (/Android/.test(ua)) device = /Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet';
  else if (/CrOS/.test(ua)) device = 'Chromebook';
  else if (/Windows/.test(ua)) device = 'Windows-PC';
  else if (/Macintosh|Mac OS X/.test(ua)) device = 'Mac';
  else if (/Linux/.test(ua)) device = 'Linux-PC';

  if (origin?.startsWith('chrome-extension://')) {
    return device ? `Chrome-Erweiterung · ${device}` : 'Chrome-Erweiterung';
  }

  let browser: string | null = null;
  if (/Edg(A|iOS)?\//.test(ua)) browser = 'Edge';
  else if (/OPR\//.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser\//.test(ua)) browser = 'Samsung Internet';
  else if (/Firefox\/|FxiOS\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\/|CriOS\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua)) browser = 'Safari';

  if (device && browser) return `${device} · ${browser}`;
  return device ?? browser ?? 'Unbekanntes Gerät';
}
