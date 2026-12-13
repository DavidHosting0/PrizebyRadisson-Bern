import * as path from 'node:path';

/** Folder for the Monitor Map's downloaded and computed files (timetable, routes, traffic). */
export function monitorMapDataDir(): string {
  return process.env.MONITOR_MAP_DATA_DIR || path.join(process.cwd(), 'var', 'monitor-map');
}
