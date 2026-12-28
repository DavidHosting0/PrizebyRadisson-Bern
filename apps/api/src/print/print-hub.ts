import { Injectable } from '@nestjs/common';

/** A computer asks again at least this often (its request is held open for 25 s). */
const ONLINE_MS = 40_000;

/**
 * What only lives in memory: which print computers are there right now, who is waiting
 * for work, and the finished PDFs until they are picked up. The API runs as one process.
 */
@Injectable()
export class PrintHub {
  private readonly lastSeen = new Map<string, number>();
  private readonly waiting = new Map<string, Set<() => void>>();
  private readonly documents = new Map<string, Buffer>();

  seen(stationId: string, now = Date.now()): void {
    this.lastSeen.set(stationId, now);
  }

  isOnline(stationId: string, now = Date.now()): boolean {
    return now - (this.lastSeen.get(stationId) ?? -Infinity) < ONLINE_MS;
  }

  forget(stationId: string): void {
    this.lastSeen.delete(stationId);
    this.wake(stationId);
  }

  /** Resolves at the next `wake`. Call it before looking for work, so nothing is missed in between. */
  listen(stationId: string): { woken: Promise<void>; stop: () => void } {
    const set = this.waiting.get(stationId) ?? new Set();
    this.waiting.set(stationId, set);
    let resolve!: () => void;
    const woken = new Promise<void>((r) => (resolve = r));
    set.add(resolve);
    return {
      woken,
      stop: () => {
        set.delete(resolve);
        if (set.size === 0 && this.waiting.get(stationId) === set) this.waiting.delete(stationId);
      },
    };
  }

  wake(stationId: string): void {
    for (const resolve of this.waiting.get(stationId) ?? []) resolve();
  }

  keepDocument(jobId: string, pdf: Buffer): void {
    this.documents.set(jobId, pdf);
  }

  document(jobId: string): Buffer | undefined {
    return this.documents.get(jobId);
  }

  dropDocument(jobId: string): void {
    this.documents.delete(jobId);
  }
}
