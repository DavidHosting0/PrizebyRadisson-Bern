import type { Bbox } from '../vehicles/gtfs-region';

/**
 * Area for the road traffic layer: Bern with its motorway ring and the approaches (A1 to Schönbühl
 * and Mühleberg, A6 to Rubigen, A12 to Flamatt). Same box as scripts/build-tmc-bern.mjs.
 */
export const TRAFFIC_BBOX: Bbox = { minLat: 46.84, maxLat: 47.06, minLon: 7.26, maxLon: 7.66 };
