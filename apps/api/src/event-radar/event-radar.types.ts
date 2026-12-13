import type {
  EventRadarCategory,
  EventRadarCity,
  EventRadarSize,
  EventRadarStatus,
} from '@housekeeping/shared';

/** One event as an adapter found it, before size classification. */
export type RawRadarEvent = {
  /** Stable id within the source (UID, URL or a hash of title + date). */
  externalId: string;
  title: string;
  description?: string | null;
  venue?: string | null;
  city: EventRadarCity;
  latitude?: number | null;
  longitude?: number | null;
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  category: EventRadarCategory;
  expectedVisitors?: number | null;
  /** Size to use when there is no visitor number (e.g. a one-week special session). */
  sizeHint?: EventRadarSize;
  status?: EventRadarStatus;
  url?: string | null;
};

export type RadarSourceAdapter = {
  /** Adapter key, also the EventRadarSource row id. */
  id: string;
  name: string;
  city: EventRadarCity;
  /** Public page a person can open to check the source. */
  homepage: string;
  /** Lower number wins when the same event comes from two sources. */
  priority: number;
  /** Sizes chosen by hand (curated lists): the AI estimate may raise them, never lower them. */
  curatedSize?: boolean;
  fetch(now: Date): Promise<RawRadarEvent[]>;
};
