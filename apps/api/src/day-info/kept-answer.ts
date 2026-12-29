/** One outside source: asked only when its last answer has run out, which still counts for a while if asking fails. */
export class KeptAnswer<T> {
  private value: T | null = null;
  private loadedAt = 0;
  private nextAt = 0;
  private running: Promise<void> | null = null;

  constructor(
    private readonly load: () => Promise<{ value: T; validUntil: number }>,
    private readonly onError: (message: string) => void,
    private readonly retryMs: number,
    private readonly keepMs: number,
  ) {}

  async get(): Promise<T | null> {
    if (Date.now() >= this.nextAt) {
      this.running ??= this.refresh().finally(() => {
        this.running = null;
      });
      await this.running;
    }
    return Date.now() - this.loadedAt < this.keepMs ? this.value : null;
  }

  private async refresh(): Promise<void> {
    try {
      const { value, validUntil } = await this.load();
      this.value = value;
      this.loadedAt = Date.now();
      this.nextAt = Math.max(validUntil, Date.now() + this.retryMs);
    } catch (e) {
      this.nextAt = Date.now() + this.retryMs;
      this.onError((e as Error).message);
    }
  }
}
