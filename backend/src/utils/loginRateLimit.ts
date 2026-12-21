// Pembatas percobaan gagal di memori. Fungsi murni dengan jam yang bisa disuntik
// agar mudah diuji. Hanya kegagalan yang dihitung (lihat LoginRateLimiter).

export const WINDOW_MS = 15 * 60 * 1000;
export const DEFAULT_MAX_ENTRIES = 10_000;

interface Entry {
  count: number;
  resetAt: number;
}

export class FailureCounter {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly windowMs: number = WINDOW_MS,
    private readonly maxEntries: number = DEFAULT_MAX_ENTRIES
  ) {}

  /** Jumlah kegagalan aktif untuk kunci ini. */
  count(key: string, now: number): number {
    const entry = this.entries.get(key);
    if (!entry) return 0;
    if (entry.resetAt <= now) {
      this.entries.delete(key);
      return 0;
    }
    return entry.count;
  }

  /** Detik sampai jendela kunci ini berakhir (0 bila tidak ada). */
  secondsUntilReset(key: string, now: number): number {
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= now) return 0;
    return Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  }

  increment(key: string, now: number): void {
    const entry = this.entries.get(key);
    if (entry && entry.resetAt > now) {
      entry.count += 1;
      return;
    }

    this.entries.delete(key);
    this.entries.set(key, { count: 1, resetAt: now + this.windowMs });
    this.enforceLimit(now);
  }

  reset(key: string): void {
    this.entries.delete(key);
  }

  purgeExpired(now: number): void {
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= now) this.entries.delete(key);
    }
  }

  get size(): number {
    return this.entries.size;
  }

  // Memori dibatasi: buang yang kedaluwarsa, lalu yang terlama (urutan Map = urutan masuk).
  private enforceLimit(now: number): void {
    if (this.entries.size <= this.maxEntries) return;
    this.purgeExpired(now);
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
  }
}

export interface LimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function normalizeUsernameKey(username: string): string {
  return username.trim().toLowerCase();
}

export const LOGIN_MAX_FAILURES_USER_IP = 5;
export const LOGIN_MAX_FAILURES_USER = 20;
export const LOGIN_MAX_FAILURES_IP = 100;

export class LoginRateLimiter {
  private readonly byUserIp: FailureCounter;
  private readonly byUser: FailureCounter;
  private readonly byIp: FailureCounter;

  constructor(
    private readonly clock: () => number = Date.now,
    windowMs: number = WINDOW_MS,
    maxEntries: number = DEFAULT_MAX_ENTRIES
  ) {
    this.byUserIp = new FailureCounter(windowMs, maxEntries);
    this.byUser = new FailureCounter(windowMs, maxEntries);
    this.byIp = new FailureCounter(windowMs, maxEntries);
  }

  private keys(username: string, ip: string) {
    const user = normalizeUsernameKey(username);
    return { user, ip, userIp: JSON.stringify([user, ip]) };
  }

  check(username: string, ip: string): LimitDecision {
    const now = this.clock();
    const k = this.keys(username, ip);
    const waits: number[] = [];

    if (this.byUserIp.count(k.userIp, now) >= LOGIN_MAX_FAILURES_USER_IP) {
      waits.push(this.byUserIp.secondsUntilReset(k.userIp, now));
    }
    if (this.byUser.count(k.user, now) >= LOGIN_MAX_FAILURES_USER) {
      waits.push(this.byUser.secondsUntilReset(k.user, now));
    }
    if (this.byIp.count(k.ip, now) >= LOGIN_MAX_FAILURES_IP) {
      waits.push(this.byIp.secondsUntilReset(k.ip, now));
    }

    if (waits.length === 0) return { allowed: true, retryAfterSeconds: 0 };
    return { allowed: false, retryAfterSeconds: Math.max(...waits) };
  }

  recordFailure(username: string, ip: string): void {
    const now = this.clock();
    const k = this.keys(username, ip);
    this.byUserIp.increment(k.userIp, now);
    this.byUser.increment(k.user, now);
    this.byIp.increment(k.ip, now);
  }

  /** Login sukses hanya mereset hitungan username + IP. */
  recordSuccess(username: string, ip: string): void {
    this.byUserIp.reset(this.keys(username, ip).userIp);
  }

  purgeExpired(): void {
    const now = this.clock();
    this.byUserIp.purgeExpired(now);
    this.byUser.purgeExpired(now);
    this.byIp.purgeExpired(now);
  }
}

export const ROTATION_SECRET_MAX_FAILURES_IP = 10;

/** Pembatas kegagalan secret rotasi per IP (kunci terpisah dari login). */
export class SecretFailureLimiter {
  private readonly byIp: FailureCounter;

  constructor(
    private readonly clock: () => number = Date.now,
    private readonly maxFailures: number = ROTATION_SECRET_MAX_FAILURES_IP,
    windowMs: number = WINDOW_MS,
    maxEntries: number = DEFAULT_MAX_ENTRIES
  ) {
    this.byIp = new FailureCounter(windowMs, maxEntries);
  }

  check(ip: string): LimitDecision {
    const now = this.clock();
    if (this.byIp.count(ip, now) < this.maxFailures) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    return { allowed: false, retryAfterSeconds: this.byIp.secondsUntilReset(ip, now) };
  }

  recordFailure(ip: string): void {
    this.byIp.increment(ip, this.clock());
  }

  purgeExpired(): void {
    this.byIp.purgeExpired(this.clock());
  }
}

/** Timer pembersihan berkala; unref agar tidak menahan proses tetap hidup. */
export function startPurgeTimer(
  purgers: Array<{ purgeExpired(): void }>,
  intervalMs: number = 5 * 60 * 1000
): NodeJS.Timeout {
  const timer = setInterval(() => {
    for (const purger of purgers) purger.purgeExpired();
  }, intervalMs);
  timer.unref();
  return timer;
}
