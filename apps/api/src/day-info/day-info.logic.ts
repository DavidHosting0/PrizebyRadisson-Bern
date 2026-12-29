import { hotelLocalHour, type WeatherKind, type WeatherPointDto } from '@housekeeping/shared';

const HOUR_MS = 3_600_000;

/** MET Norway names its symbols like "lightrainshowers_day" or "heavysnowandthunder". */
export function weatherKind(symbol: string): WeatherKind {
  if (symbol.includes('thunder')) return 'storm';
  if (symbol.includes('snow') || symbol.includes('sleet')) return 'snow';
  if (symbol.includes('rain')) return 'rain';
  if (symbol.startsWith('fog')) return 'fog';
  return symbol.startsWith('clearsky') || symbol.startsWith('fair') ? 'clear' : 'cloudy';
}

type ForecastEntry = {
  time: string;
  data: {
    instant: { details: { air_temperature?: number } };
    next_1_hours?: { summary: { symbol_code: string } };
    next_6_hours?: { summary: { symbol_code: string } };
  };
};

/** Locationforecast 2.0 ("compact"): one entry per hour for the next two days, then every six hours. */
export function parseForecast(json: unknown): WeatherPointDto[] {
  const series = (json as { properties?: { timeseries?: ForecastEntry[] } })?.properties?.timeseries;
  if (!Array.isArray(series)) throw new Error('forecast without timeseries');
  return series.flatMap(({ time, data }) => {
    const temp = data.instant.details.air_temperature;
    const symbol = (data.next_1_hours ?? data.next_6_hours)?.summary.symbol_code;
    if (temp === undefined || !symbol) return [];
    return [{ at: time, kind: weatherKind(symbol), temp: Math.round(temp) }];
  });
}

const zurichDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' });

/** Now, in three hours, in six hours and tomorrow at 13:00; null once the forecast is too old for "now". */
export function pickWeather(series: WeatherPointDto[], now: Date): WeatherPointDto[] | null {
  const hourOf = (offset: number) => {
    const start = Math.floor(now.getTime() / HOUR_MS + offset) * HOUR_MS;
    return series.find((p) => Date.parse(p.at) === start);
  };
  const current = hourOf(0);
  if (!current) return null;
  const today = zurichDay.format(now);
  const tomorrow = series.find((p) => {
    const at = new Date(p.at);
    return at > now && hotelLocalHour(at) === 13 && zurichDay.format(at) !== today;
  });
  return [current, hourOf(3), hourOf(6), tomorrow].filter((p) => p !== undefined);
}

const HYDRO = 'https://environment.ld.admin.ch/foen/hydro';

/** Newest measurement of the federal station «Aare – Bern, Schönau». */
export const AARE_QUERY = `SELECT ?temp ?at WHERE { GRAPH <https://lindas.admin.ch/foen/hydro> {
  <${HYDRO}/river/observation/2135> <${HYDRO}/dimension/waterTemperature> ?temp ; <${HYDRO}/dimension/measurementTime> ?at .
} }`;

export function parseAare(json: unknown, now: Date): number {
  const row = (json as { results?: { bindings?: { temp: { value: string }; at: { value: string } }[] } })?.results?.bindings?.[0];
  const temp = Number(row?.temp.value);
  if (!row || !Number.isFinite(temp)) throw new Error('no water temperature');
  if (now.getTime() - Date.parse(row.at.value) > 6 * HOUR_MS) throw new Error(`last measurement ${row.at.value}`);
  return Math.round(temp * 10) / 10;
}
