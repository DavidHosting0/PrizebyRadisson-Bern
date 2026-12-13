import { promises as fs } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { buildRegionTimetable } from './gtfs-region';

/**
 * Runs in a worker thread: reading the 1.6 GB of stop times takes about 20 seconds and a few
 * hundred MB of memory. In a worker the API keeps answering, and the memory is returned to
 * the system when the worker ends.
 */
type Input = { zipFile: string; outFile: string; resourceId: string | null; fileName: string };

async function run() {
  const input = workerData as Input;
  const region = await buildRegionTimetable(
    input.zipFile,
    { resourceId: input.resourceId, fileName: input.fileName },
    undefined,
    (message) => parentPort?.postMessage({ type: 'log', message }),
  );
  const partial = `${input.outFile}.part`;
  await fs.writeFile(partial, JSON.stringify(region));
  await fs.rename(partial, input.outFile);
  parentPort?.postMessage({ type: 'done', trips: region.trips.length, feedVersion: region.source.feedVersion });
}

if (parentPort) {
  run().catch((e) => parentPort!.postMessage({ type: 'error', message: (e as Error).message }));
}
