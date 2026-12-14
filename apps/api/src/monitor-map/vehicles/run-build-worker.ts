import type { Logger } from '@nestjs/common';
import * as path from 'node:path';
import { Worker } from 'node:worker_threads';

/**
 * Runs one task of gtfs-build-worker in a worker thread, so the API keeps answering and the memory
 * goes back to the system afterwards. Log lines from the worker go to `log` with the label.
 */
export function runBuildWorker(label: string, workerData: Record<string, unknown>, log: Logger): Promise<void> {
  const isTs = __filename.endsWith('.ts');
  const workerFile = path.join(__dirname, `gtfs-build-worker.${isTs ? 'ts' : 'js'}`);
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerFile, {
      workerData,
      execArgv: isTs ? ['--require', 'ts-node/register/transpile-only'] : undefined,
      resourceLimits: { maxOldGenerationSizeMb: 1024 },
    });
    let settled = false;
    worker.on('message', (m: { type: string; message?: string }) => {
      if (m.type === 'log') log.log(`${label}: ${m.message}`);
      else if (m.type === 'done') {
        settled = true;
        resolve();
      } else if (m.type === 'error') {
        settled = true;
        reject(new Error(m.message));
      }
    });
    worker.on('error', (e) => {
      if (!settled) reject(e);
      settled = true;
    });
    worker.on('exit', (code) => {
      if (!settled) reject(new Error(`${label}: Aufbau abgebrochen (Code ${code}).`));
    });
  });
}
