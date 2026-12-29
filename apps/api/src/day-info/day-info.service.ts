import { Injectable, Logger } from '@nestjs/common';
import type { DayInfoDto, WeatherPointDto } from '@housekeeping/shared';
import { OUTBOUND_USER_AGENT } from '../data-keys/opensky-auth.service';
import { AARE_QUERY, parseAare, parseForecast, pickWeather } from './day-info.logic';
import { KeptAnswer } from './kept-answer';

const MINUTE_MS = 60_000;
const RETRY_MS = 5 * MINUTE_MS;

/** Weather in Bern (MET Norway, CC BY 4.0) and the Aare (BAFU, open use), asked by the server once for everybody. */
@Injectable()
export class DayInfoService {
  private readonly log = new Logger(DayInfoService.name);

  private readonly forecast = new KeptAnswer<WeatherPointDto[]>(
    async () => {
      const res = await this.ask('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=46.948&lon=7.447');
      // They ask to come back only when their answer has run out.
      return { value: parseForecast(await res.json()), validUntil: Date.parse(res.headers.get('expires') ?? '') || 0 };
    },
    (message) => this.log.warn(`Weather: ${message}`),
    RETRY_MS,
    12 * 60 * MINUTE_MS,
  );

  private readonly aare = new KeptAnswer<number>(
    async () => {
      const res = await this.ask(`https://lindas.admin.ch/query?query=${encodeURIComponent(AARE_QUERY)}`, 'application/sparql-results+json');
      return { value: parseAare(await res.json(), new Date()), validUntil: Date.now() + 30 * MINUTE_MS };
    },
    (message) => this.log.warn(`Aare: ${message}`),
    RETRY_MS,
    3 * 60 * MINUTE_MS,
  );

  async get(): Promise<DayInfoDto> {
    const [series, aare] = await Promise.all([this.forecast.get(), this.aare.get()]);
    return { weather: series && pickWeather(series, new Date()), aare };
  }

  private async ask(url: string, accept = 'application/json'): Promise<Response> {
    const res = await fetch(url, {
      headers: { 'User-Agent': OUTBOUND_USER_AGENT, Accept: accept },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  }
}
