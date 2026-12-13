import { promises as fs } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { buildRegionTimetable, NETWORK_BBOX, type RegionTimetable } from './gtfs-region';
import { fetchOsmNetwork, type OsmNetwork } from './osm-network';
import { buildShapes, type ShapesFile } from './route-shapes';

/**
 * Runs in a worker thread, so the API keeps answering and the memory goes back to the system:
 * - "region": reads the 1.6 GB of stop times (about 20 s) and keeps the trips through Bern;
 * - "shapes": finds the route on streets and tracks between each pair of stops.
 */
type RegionInput = { task: 'region'; zipFile: string; outFile: string; resourceId: string | null; fileName: string };
type ShapesInput = {
  task: 'shapes';
  regionFile: string;
  shapesFile: string;
  networkFile: string;
  networkMaxAgeMs: number;
  userAgent: string;
};

const log = (message: string) => parentPort?.postMessage({ type: 'log', message });

async function writeJson(file: string, value: unknown) {
  const partial = `${file}.part`;
  await fs.writeFile(partial, JSON.stringify(value));
  await fs.rename(partial, file);
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

async function runRegion(input: RegionInput) {
  const region = await buildRegionTimetable(
    input.zipFile,
    { resourceId: input.resourceId, fileName: input.fileName },
    undefined,
    log,
  );
  await writeJson(input.outFile, region);
  return { trips: region.trips.length, feedVersion: region.source.feedVersion };
}

async function runShapes(input: ShapesInput) {
  const region = await readJson<RegionTimetable>(input.regionFile);
  if (!region) throw new Error('Kein Fahrplan zum Berechnen der Strecken.');
  let network = await readJson<OsmNetwork>(input.networkFile);
  if (!network || network.version !== 1 || Date.now() - Date.parse(network.fetchedAt) > input.networkMaxAgeMs) {
    log('Lade Strassen und Gleise von OpenStreetMap …');
    network = await fetchOsmNetwork(NETWORK_BBOX, input.userAgent);
    await writeJson(input.networkFile, network);
    log(`OpenStreetMap: ${network.ways.length} Wege, ${network.lat.length} Punkte`);
  }
  const previous = await readJson<ShapesFile>(input.shapesFile);
  const sameNetwork = previous?.networkFetchedAt === network.fetchedAt;
  const { shapes, computed, routed } = buildShapes(region, network, sameNetwork ? previous!.shapes : {}, log);
  const file: ShapesFile = { version: 1, builtAt: new Date().toISOString(), networkFetchedAt: network.fetchedAt, shapes };
  await writeJson(input.shapesFile, file);
  return { computed, routed, total: Object.keys(shapes).length };
}

if (parentPort) {
  const input = workerData as RegionInput | ShapesInput;
  (input.task === 'shapes' ? runShapes(input) : runRegion(input))
    .then((result) => parentPort!.postMessage({ type: 'done', ...result }))
    .catch((e) => parentPort!.postMessage({ type: 'error', message: (e as Error).message }));
}
