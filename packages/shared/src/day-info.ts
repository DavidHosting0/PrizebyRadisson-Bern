/** Weather in Bern and the Aare, for the card behind the picture next to the greeting in the browser extension. */
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog' | 'storm';

export type WeatherPointDto = {
  /** Start of the hour. */
  at: string;
  kind: WeatherKind;
  /** Whole degrees. */
  temp: number;
};

/** A part is null while its source cannot be reached; the card then leaves it out. */
export type DayInfoDto = {
  /** Now, in three hours, in six hours, tomorrow at midday. */
  weather: WeatherPointDto[] | null;
  /** Degrees with one decimal. */
  aare: number | null;
};
