import type { RadarSourceAdapter } from '../event-radar.types';
import { bernexpoSource } from './bernexpo';
import { bernBigEventsSource, topEventsSource } from './city-lists';
import { eventfrogSource } from './eventfrog';
import { guidleSources } from './guidle';
import { bernSchoolHolidaysSource, fribourgSchoolHolidaysSource, publicHolidaysSource } from './holidays';
import { parliamentSource } from './parliament';
import { gotteronSource, scbSource, ybSource } from './sports';
import { kkThunSource, kursaalBernSource } from './venue-pages';

/** Every built-in source, in the order the sources view shows them. */
export const RADAR_SOURCES: RadarSourceAdapter[] = [
  bernexpoSource,
  parliamentSource,
  ybSource,
  scbSource,
  bernBigEventsSource,
  kursaalBernSource,
  kkThunSource,
  topEventsSource,
  gotteronSource,
  // Event databases for the many smaller events; the sources above win on duplicates.
  ...guidleSources,
  eventfrogSource,
  publicHolidaysSource,
  bernSchoolHolidaysSource,
  fribourgSchoolHolidaysSource,
];
