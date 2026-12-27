import { setTimeout as sleep } from "node:timers/promises";

/** Runs jobs in order, starting at most `max` in any `windowMs`. */
export default class SendQueue {
  private started: number[] = [];
  private tail: Promise<unknown> = Promise.resolve();
  private max: number;
  private windowMs: number;

  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }

  add<T>(job: () => Promise<T>): Promise<T> {
    const run = this.tail.then(async () => {
      const now = Date.now();
      this.started = this.started.filter((t) => now - t < this.windowMs);
      if (this.started.length >= this.max) await sleep(this.started[0] + this.windowMs - now);
      this.started.push(Date.now());
      return job();
    });
    this.tail = run.catch(() => {});
    return run;
  }
}
