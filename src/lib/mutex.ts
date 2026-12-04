/**
 * Serialises async work. Geofence and location tasks can fire concurrently; running
 * them one at a time keeps alarm state consistent and prevents duplicate alarms.
 */
export class Mutex {
  private tail: Promise<unknown> = Promise.resolve();

  run<T>(work: () => Promise<T>): Promise<T> {
    const result = this.tail.then(work, work);
    this.tail = result.catch(() => undefined);
    return result;
  }
}
