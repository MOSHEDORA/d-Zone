export class Timestamp {
  readonly seconds: number;
  readonly nanoseconds: number;

  constructor(seconds: number, nanoseconds = 0) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }

  static now(): Timestamp {
    const ms = Date.now();
    return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1_000_000);
  }

  static fromDate(date: Date): Timestamp {
    const ms = date.getTime();
    return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1_000_000);
  }

  static fromMillis(ms: number): Timestamp {
    return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1_000_000);
  }

  static coerce(value: unknown): Timestamp {
    if (value instanceof Timestamp) return value;
    if (value && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
      return Timestamp.fromMillis((value as { toMillis: () => number }).toMillis());
    }
    if (typeof value === 'string') {
      const parsed = Date.parse(value);
      if (!Number.isNaN(parsed)) return Timestamp.fromMillis(parsed);
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return Timestamp.fromMillis(value);
    }
    return Timestamp.now();
  }

  toMillis(): number {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1_000_000);
  }

  toDate(): Date {
    return new Date(this.toMillis());
  }

  toJSON(): string {
    return this.toDate().toISOString();
  }
}

export function normalizeTimestamps<T>(record: T): T {
  if (!record || typeof record !== 'object') return record;
  if (Array.isArray(record)) {
    return record.map((item) => normalizeTimestamps(item)) as unknown as T;
  }
  const obj = { ...(record as Record<string, unknown>) };
  for (const key of ['createdAt', 'updatedAt', 'addedAt']) {
    if (key in obj && obj[key] != null && !(obj[key] instanceof Timestamp)) {
      obj[key] = Timestamp.coerce(obj[key]);
    }
  }
  return obj as T;
}
