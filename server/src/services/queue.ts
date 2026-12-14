/** Tiny in-process job queue with bounded concurrency. Ingestion is CPU/memory heavy; two at a time is plenty. */
export class JobQueue {
  private running = 0;
  private readonly waiting: (() => Promise<void>)[] = [];
  private idleResolvers: (() => void)[] = [];

  constructor(private readonly concurrency = 2) {}

  enqueue(job: () => Promise<void>): void {
    this.waiting.push(job);
    this.pump();
  }

  private pump(): void {
    while (this.running < this.concurrency && this.waiting.length) {
      const job = this.waiting.shift()!;
      this.running++;
      job()
        .catch(() => undefined)
        .finally(() => {
          this.running--;
          this.pump();
          if (this.running === 0 && this.waiting.length === 0) this.idleResolvers.splice(0).forEach((r) => r());
        });
    }
  }

  /** Resolves when nothing is running or queued. Used by tests and graceful shutdown. */
  idle(): Promise<void> {
    return this.running === 0 && this.waiting.length === 0 ? Promise.resolve() : new Promise((r) => this.idleResolvers.push(r));
  }
}
