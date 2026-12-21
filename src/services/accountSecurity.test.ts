import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import {
  FailureCounter,
  LoginRateLimiter,
  SecretFailureLimiter,
} from '../../backend/src/utils/loginRateLimit';
import { parseTrustProxyHops } from '../../backend/src/utils/trustProxy';
import {
  PASSWORD_ALPHABET,
  PASSWORD_LENGTH,
  generatePassword,
} from '../../backend/src/utils/passwordGenerator';
import {
  formatWibDateTime,
  getCurrentMonthKeyWib,
} from '../../backend/src/utils/rotationMonth';
import { createAuthenticateToken } from '../../backend/src/middleware/tokenAuth';
import { createRotationAuth } from '../../backend/src/middleware/rotationAuth';
import {
  GENERIC_LOGIN_FAILURE,
  createLoginHandler,
} from '../../backend/src/services/loginHandler';
import { createRotationHandler } from '../../backend/src/services/rotationHandler';
import type { DbLike } from '../../backend/src/services/dbTypes';

// ---------- helpers ----------

// JWT HS256 minimal (tanpa memuat jsonwebtoken dari luar folder backend agar tsc root bersih).
const b64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');
function signJwt(sub: string, secret: string, expiresInSeconds = 8 * 3600): string {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const iat = Math.floor(Date.now() / 1000);
  const payload = b64url(JSON.stringify({ username: 'x', sub, iat, exp: iat + expiresInSeconds }));
  const signature = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}
function decodeJwtSub(token: string, secret: string): string {
  const [header, payload, signature] = token.split('.');
  const expected = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  expect(signature).toBe(expected);
  return JSON.parse(Buffer.from(payload, 'base64url').toString()).sub;
}

interface FakeRes {
  statusCode: number;
  body: unknown;
  headers: Record<string, string>;
  status(code: number): FakeRes;
  json(payload: unknown): FakeRes;
  set(name: string, value: string): FakeRes;
}

function fakeRes(): FakeRes {
  const res: FakeRes = {
    statusCode: 200,
    body: undefined,
    headers: {},
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(payload) {
      res.body = payload;
      return res;
    },
    set(name, value) {
      res.headers[name.toLowerCase()] = value;
      return res;
    },
  };
  return res;
}

function fakeReq(init: {
  body?: unknown;
  ip?: string;
  headers?: Record<string, string>;
}) {
  const headers = Object.fromEntries(
    Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    body: init.body,
    ip: init.ip ?? '10.0.0.1',
    headers,
    header: (name: string) => headers[name.toLowerCase()],
  };
}

const call = (fn: unknown, req: unknown, res: unknown, next?: () => void) =>
  (fn as (a: unknown, b: unknown, c?: unknown) => Promise<void> | void)(req, res, next);

// ---------- rate limit ----------

describe('login rate limit', () => {
  let now = 1_000_000;
  const clock = () => now;
  beforeEach(() => {
    now = 1_000_000;
  });

  it('username+IP: 5 gagal diizinkan, setelahnya diblok', () => {
    const limiter = new LoginRateLimiter(clock);
    for (let i = 0; i < 5; i += 1) {
      expect(limiter.check('putri_agnes', '1.1.1.1').allowed).toBe(true);
      limiter.recordFailure('putri_agnes', '1.1.1.1');
    }
    const blocked = limiter.check('putri_agnes', '1.1.1.1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(900);
  });

  it('EC lain di IP yang sama tidak terkunci oleh kegagalan satu username', () => {
    const limiter = new LoginRateLimiter(clock);
    for (let i = 0; i < 5; i += 1) limiter.recordFailure('putri_agnes', '1.1.1.1');
    expect(limiter.check('lilis_suryani', '1.1.1.1').allowed).toBe(true);
    expect(limiter.check('putri_agnes', '2.2.2.2').allowed).toBe(true);
  });

  it('username saja: 20 gagal dari IP berbeda memblok username itu', () => {
    const limiter = new LoginRateLimiter(clock);
    for (let i = 0; i < 20; i += 1) limiter.recordFailure('putri_agnes', `9.9.9.${i}`);
    expect(limiter.check('putri_agnes', '8.8.8.8').allowed).toBe(false);
    expect(limiter.check('lilis_suryani', '8.8.8.8').allowed).toBe(true);
  });

  it('IP saja: 100 gagal dari username berbeda memblok IP itu', () => {
    const limiter = new LoginRateLimiter(clock);
    for (let i = 0; i < 99; i += 1) limiter.recordFailure(`user_${i}`, '3.3.3.3');
    expect(limiter.check('user_baru', '3.3.3.3').allowed).toBe(true);
    limiter.recordFailure('user_99', '3.3.3.3');
    expect(limiter.check('user_baru', '3.3.3.3').allowed).toBe(false);
    expect(limiter.check('user_baru', '4.4.4.4').allowed).toBe(true);
  });

  it('username dinormalisasi (trim, huruf kecil)', () => {
    const limiter = new LoginRateLimiter(clock);
    for (let i = 0; i < 5; i += 1) limiter.recordFailure('  Putri_Agnes ', '1.1.1.1');
    expect(limiter.check('putri_agnes', '1.1.1.1').allowed).toBe(false);
  });

  it('jendela 15 menit kedaluwarsa', () => {
    const limiter = new LoginRateLimiter(clock);
    for (let i = 0; i < 5; i += 1) limiter.recordFailure('a_b', '1.1.1.1');
    expect(limiter.check('a_b', '1.1.1.1').allowed).toBe(false);
    now += 15 * 60 * 1000 + 1;
    expect(limiter.check('a_b', '1.1.1.1').allowed).toBe(true);
  });

  it('login sukses mereset hitungan username+IP', () => {
    const limiter = new LoginRateLimiter(clock);
    for (let i = 0; i < 4; i += 1) limiter.recordFailure('a_b', '1.1.1.1');
    limiter.recordSuccess('a_b', '1.1.1.1');
    for (let i = 0; i < 4; i += 1) limiter.recordFailure('a_b', '1.1.1.1');
    expect(limiter.check('a_b', '1.1.1.1').allowed).toBe(true);
  });

  it('jumlah entri dibatasi dan entri kedaluwarsa dibersihkan', () => {
    const counter = new FailureCounter(1000, 3);
    for (let i = 0; i < 10; i += 1) counter.increment(`k${i}`, 0);
    expect(counter.size).toBe(3);
    counter.purgeExpired(5000);
    expect(counter.size).toBe(0);
  });

  it('pembatas secret rotasi: 10 gagal per IP lalu diblok', () => {
    const limiter = new SecretFailureLimiter(clock);
    for (let i = 0; i < 10; i += 1) limiter.recordFailure('5.5.5.5');
    expect(limiter.check('5.5.5.5').allowed).toBe(false);
    expect(limiter.check('6.6.6.6').allowed).toBe(true);
  });
});

describe('TRUST_PROXY_HOPS', () => {
  it.each([
    [undefined, 1],
    ['', 1],
    ['abc', 1],
    ['-1', 1],
    ['1.5', 1],
    ['2', 2],
    [' 3 ', 3],
    ['0', 0],
  ])('%j -> %i', (raw, expected) => {
    expect(parseTrustProxyHops(raw)).toBe(expected);
  });
});

// ---------- login handler ----------

interface LoginAccount {
  id: number;
  ec_name: string;
  username: string;
  password_hash: string;
  status: 'active' | 'inactive';
}

function loginSetup(accounts: LoginAccount[]) {
  let now = 5_000_000;
  const limiter = new LoginRateLimiter(() => now);
  const execute = vi.fn(async (_sql: string, params: unknown[]) => {
    const rows = accounts.filter((a) => a.username === params[0]);
    return [rows] as [unknown];
  });
  const compare = vi.fn(async (plain: string, hash: string) => hash === `hash:${plain}`);
  const handler = createLoginHandler({
    db: { execute } as DbLike,
    limiter,
    getSecret: () => 'jwt-test-secret',
    compare,
    getDummyHash: async () => 'dummy-hash',
  });
  return { handler, limiter, compare, execute, advance: (ms: number) => (now += ms) };
}

const ACTIVE: LoginAccount = {
  id: 7,
  ec_name: 'Putri Agnes',
  username: 'putri_agnes',
  password_hash: 'hash:benar123',
  status: 'active',
};

describe('login handler', () => {
  it('sukses mengembalikan token dengan sub = id akun', async () => {
    const { handler } = loginSetup([ACTIVE]);
    const res = fakeRes();
    await call(handler, fakeReq({ body: { username: 'putri_agnes', password: 'benar123' } }), res);
    expect(res.statusCode).toBe(200);
    const body = res.body as { token: string };
    expect(decodeJwtSub(body.token, 'jwt-test-secret')).toBe('7');
  });

  it('username tidak ada, inactive, dan password salah: respons 401 identik', async () => {
    const { handler, compare } = loginSetup([
      ACTIVE,
      { ...ACTIVE, id: 8, username: 'lilis_suryani', status: 'inactive', password_hash: 'hash:x' },
    ]);
    const attempts = [
      { username: 'tidak_ada', password: 'apa_saja' },
      { username: 'lilis_suryani', password: 'x' },
      { username: 'putri_agnes', password: 'salah' },
    ];
    const bodies: unknown[] = [];
    for (const [i, body] of attempts.entries()) {
      const res = fakeRes();
      await call(handler, fakeReq({ body, ip: `7.7.7.${i}` }), res);
      expect(res.statusCode).toBe(401);
      bodies.push(res.body);
    }
    expect(bodies[0]).toEqual(bodies[1]);
    expect(bodies[1]).toEqual(bodies[2]);
    expect((bodies[0] as { message: string }).message).toBe(GENERIC_LOGIN_FAILURE);
    // tiap percobaan menjalankan tepat satu perbandingan bcrypt (hash palsu bila akun tidak dipakai)
    expect(compare).toHaveBeenCalledTimes(3);
    expect(compare.mock.calls[0][1]).toBe('dummy-hash');
    expect(compare.mock.calls[1][1]).toBe('dummy-hash');
  });

  it('429 dengan Retry-After setelah 5 gagal, dan password tidak diperiksa lagi', async () => {
    const { handler, compare, execute } = loginSetup([ACTIVE]);
    for (let i = 0; i < 5; i += 1) {
      const res = fakeRes();
      await call(handler, fakeReq({ body: { username: 'putri_agnes', password: 'salah' } }), res);
      expect(res.statusCode).toBe(401);
    }
    compare.mockClear();
    execute.mockClear();

    const res = fakeRes();
    // password BENAR pun ditolak saat terkunci, dan tidak ada query/bcrypt
    await call(handler, fakeReq({ body: { username: 'putri_agnes', password: 'benar123' } }), res);
    expect(res.statusCode).toBe(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(compare).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });

  it('login sukses mereset hitungan username+IP', async () => {
    const { handler } = loginSetup([ACTIVE]);
    const attempt = async (password: string) => {
      const res = fakeRes();
      await call(handler, fakeReq({ body: { username: 'putri_agnes', password } }), res);
      return res.statusCode;
    };
    for (let i = 0; i < 4; i += 1) expect(await attempt('salah')).toBe(401);
    expect(await attempt('benar123')).toBe(200);
    for (let i = 0; i < 4; i += 1) expect(await attempt('salah')).toBe(401);
    expect(await attempt('benar123')).toBe(200);
  });

  it('input melewati batas panjang -> 400 dan tidak dihitung', async () => {
    const { handler, limiter } = loginSetup([ACTIVE]);
    const res1 = fakeRes();
    await call(handler, fakeReq({ body: { username: 'a'.repeat(101), password: 'x' } }), res1);
    const res2 = fakeRes();
    await call(handler, fakeReq({ body: { username: 'putri_agnes', password: 'p'.repeat(129) } }), res2);
    expect(res1.statusCode).toBe(400);
    expect(res2.statusCode).toBe(400);
    expect(limiter.check('putri_agnes', '10.0.0.1').allowed).toBe(true);
  });

  it('error DB menghasilkan 500 generik dan tidak mencetak password ke log', async () => {
    const spies = (['log', 'error', 'warn', 'info'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined)
    );
    const handler = createLoginHandler({
      db: { execute: async () => { throw new Error('boom rahasia123'); } } as DbLike,
      limiter: new LoginRateLimiter(),
      getSecret: () => 'jwt-test-secret',
    });
    const res = fakeRes();
    await call(handler, fakeReq({ body: { username: 'putri_agnes', password: 'rahasia123' } }), res);
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(spies.map((s) => s.mock.calls))).not.toContain('rahasia123');
    spies.forEach((s) => s.mockRestore());
  });
});

// ---------- authenticateToken ----------

describe('authenticateToken memeriksa status akun', () => {
  const SECRET = 'jwt-test-secret';
  const token = (sub: string) => signJwt(sub, SECRET);

  function setup(rows: Array<{ status: string }> | Error) {
    const execute = vi.fn(async () => {
      if (rows instanceof Error) throw rows;
      return [rows] as [unknown];
    });
    const middleware = createAuthenticateToken({
      db: { execute } as DbLike,
      getSecret: () => SECRET,
    });
    return { middleware, execute };
  }

  async function run(middleware: unknown, authorization?: string) {
    const req = { headers: authorization ? { authorization } : {} } as { headers: Record<string, string>; ecAccountId?: string };
    const res = fakeRes();
    const next = vi.fn();
    await call(middleware, req, res, next);
    return { req, res, next };
  }

  it('akun active lolos dan mengisi ecAccountId', async () => {
    const { middleware, execute } = setup([{ status: 'active' }]);
    const { req, res, next } = await run(middleware, `Bearer ${token('5')}`);
    expect(next).toHaveBeenCalledOnce();
    expect(req.ecAccountId).toBe('5');
    expect(res.statusCode).toBe(200);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('akun inactive ditolak 401 dengan pesan sama seperti token tidak valid', async () => {
    const inactive = await run(setup([{ status: 'inactive' }]).middleware, `Bearer ${token('5')}`);
    const garbage = await run(setup([{ status: 'active' }]).middleware, 'Bearer abc.def.ghi');
    expect(inactive.res.statusCode).toBe(401);
    expect(inactive.next).not.toHaveBeenCalled();
    expect(inactive.res.body).toEqual(garbage.res.body);
  });

  it('akun yang sudah dihapus ditolak 401', async () => {
    const { res, next } = await run(setup([]).middleware, `Bearer ${token('9')}`);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('kegagalan DB menghasilkan 500 generik', async () => {
    const { res, next } = await run(setup(new Error('sql detail')).middleware, `Bearer ${token('5')}`);
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('sql detail');
    expect(next).not.toHaveBeenCalled();
  });

  it('tanpa token -> 401 tanpa query DB', async () => {
    const { middleware, execute } = setup([{ status: 'active' }]);
    const { res } = await run(middleware);
    expect(res.statusCode).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });

  it('semua rute check-in memakai authenticateToken yang memeriksa status', () => {
    const src = readFileSync('backend/src/routes/checkIns.ts', 'utf8');
    expect(src).toContain('from "../middleware/authenticateToken"');
    const routes = src.match(/router\.(get|post)\([^)]*\)?/g) ?? [];
    const guarded = src.match(/router\.(get|post)\("[^"]*", authenticateToken/g) ?? [];
    expect(routes.length).toBeGreaterThan(0);
    expect(guarded.length).toBe(routes.length);

    const wiring = readFileSync('backend/src/middleware/authenticateToken.ts', 'utf8');
    expect(wiring).toContain('createAuthenticateToken');
  });
});

// ---------- pembuat password & bulan ----------

describe('password generator', () => {
  it('12 karakter, hanya alfabet yang diizinkan, tanpa karakter membingungkan', () => {
    expect(PASSWORD_LENGTH).toBe(12);
    for (let i = 0; i < 300; i += 1) {
      const password = generatePassword();
      expect(password).toHaveLength(12);
      expect(password).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
      expect(password).not.toMatch(/[IOlo01]/);
    }
  });

  it('alfabet 24+24+8 = 56 karakter unik; indeks dipetakan penuh', () => {
    expect(new Set(PASSWORD_ALPHABET).size).toBe(56);
    expect(PASSWORD_ALPHABET).toHaveLength(56);
    let call = 0;
    const password = generatePassword((max) => {
      expect(max).toBe(56);
      call += 1;
      return call - 1;
    });
    expect(password).toBe(PASSWORD_ALPHABET.slice(0, 12));
  });
});

describe('bulan dan waktu WIB', () => {
  it('bulan WIB berganti tepat tengah malam WIB', () => {
    expect(getCurrentMonthKeyWib(new Date('2026-12-31T16:59:59Z'))).toBe('2026-12');
    expect(getCurrentMonthKeyWib(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01');
  });

  it('formatWibDateTime menulis string WIB eksplisit', () => {
    expect(formatWibDateTime(new Date('2026-12-21T05:04:03Z'))).toBe('2026-12-21 12:04:03');
    expect(formatWibDateTime(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01 00:00:00');
  });
});

// ---------- middleware secret rotasi ----------

describe('autentikasi endpoint rotasi', () => {
  const SECRET = 's'.repeat(40);
  function run(env: string | undefined, headerSecret: string | undefined, limiter = new SecretFailureLimiter()) {
    const mw = createRotationAuth({ getSecret: () => env, limiter });
    const res = fakeRes();
    const next = vi.fn();
    const headers: Record<string, string> = headerSecret ? { 'x-rotation-secret': headerSecret } : {};
    mw(fakeReq({ headers, ip: '1.2.3.4' }) as never, res as never, next);
    return { res, next };
  }

  it('secret benar lolos', () => {
    const { next, res } = run(SECRET, SECRET);
    expect(next).toHaveBeenCalledOnce();
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('secret salah atau kosong -> 401 generik', () => {
    for (const provided of ['x'.repeat(40), undefined, SECRET + 'x']) {
      const { res, next } = run(SECRET, provided);
      expect(res.statusCode).toBe(401);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('JWT EC dan secret sync tidak diterima sebagai secret rotasi', () => {
    const ecToken = signJwt('1', 'jwt-test-secret');
    expect(run(SECRET, ecToken).res.statusCode).toBe(401);
    expect(run(SECRET, 'sync-secret-yang-berbeda-dan-panjang-sekali').res.statusCode).toBe(401);
  });

  it('env tidak ada atau < 32 karakter -> 503 (fail closed), bahkan untuk secret yang cocok', () => {
    expect(run(undefined, 'abc').res.statusCode).toBe(503);
    expect(run('pendek', 'pendek').res.statusCode).toBe(503);
    expect(run('a'.repeat(31), 'a'.repeat(31)).res.statusCode).toBe(503);
  });

  it('10 secret salah dari satu IP -> 429', () => {
    const limiter = new SecretFailureLimiter();
    for (let i = 0; i < 10; i += 1) expect(run(SECRET, 'salah', limiter).res.statusCode).toBe(401);
    const blocked = run(SECRET, 'salah', limiter);
    expect(blocked.res.statusCode).toBe(429);
    expect(Number(blocked.res.headers['retry-after'])).toBeGreaterThan(0);
  });
});

// ---------- handler rotasi ----------

interface Row {
  id: number;
  ec_name: string;
  username: string;
  password_hash: string;
  status: 'active' | 'inactive';
  last_password_rotated_at: string | null;
}

function fakeAccountsDb(initial: Row[], options: { staleMonth?: boolean; failOnInsert?: Error } = {}) {
  const rows = initial.map((r) => ({ ...r }));
  let nextId = 100;
  const execute = vi.fn(async (sql: string, params: unknown[]) => {
    const text = sql.replace(/\s+/g, ' ');
    if (text.startsWith('SELECT id, username, status')) {
      const row = rows.find((r) => r.ec_name.toLowerCase() === String(params[0]).toLowerCase());
      if (!row) return [[]] as [unknown];
      const month = options.staleMonth ? null : row.last_password_rotated_at?.slice(0, 7) ?? null;
      return [[{ id: row.id, username: row.username, status: row.status, rotated_month: month }]] as [unknown];
    }
    if (text.startsWith('SELECT id FROM ec_accounts WHERE username')) {
      return [rows.filter((r) => r.username === params[0]).map((r) => ({ id: r.id }))] as [unknown];
    }
    if (text.startsWith('INSERT INTO ec_accounts')) {
      if (options.failOnInsert) throw options.failOnInsert;
      const [ec_name, username, password_hash, last] = params as string[];
      rows.push({ id: nextId++, ec_name, username, password_hash, status: 'active', last_password_rotated_at: last });
      return [{ affectedRows: 1 }] as [unknown];
    }
    if (text.includes("SET status = 'inactive'") || text.includes("SET status = 'active'")) {
      const row = rows.find((r) => r.id === params[0])!;
      row.status = text.includes("'inactive'") ? 'inactive' : 'active';
      return [{ affectedRows: 1 }] as [unknown];
    }
    if (text.startsWith('UPDATE ec_accounts SET password_hash')) {
      const [hash, at, id, month] = params as [string, string, number, string?];
      const row = rows.find((r) => r.id === id)!;
      if (month !== undefined && row.last_password_rotated_at?.slice(0, 7) === month) {
        return [{ affectedRows: 0 }] as [unknown];
      }
      row.password_hash = hash;
      row.status = 'active';
      row.last_password_rotated_at = at;
      return [{ affectedRows: 1 }] as [unknown];
    }
    throw new Error(`SQL tidak dikenal: ${text}`);
  });
  return { rows, execute };
}

const NOW = new Date('2026-12-21T05:00:00Z'); // 21 Des 2026 12:00 WIB

function rotationSetup(initial: Row[] = [], options: Parameters<typeof fakeAccountsDb>[1] = {}) {
  const fake = fakeAccountsDb(initial, options);
  let counter = 0;
  const handler = createRotationHandler({
    db: { execute: fake.execute } as DbLike,
    now: () => NOW,
    generate: () => `Pass${String(++counter).padStart(4, '0')}Xy`,
    hash: async (plain) => `HASH(${plain})`,
  });
  return { ...fake, handler };
}

async function rotate(handler: unknown, body: unknown) {
  const res = fakeRes();
  await call(handler, fakeReq({ body }), res);
  return res;
}

const LILIS: Row = {
  id: 2, ec_name: 'Lilis Suryani', username: 'lilis_suryani',
  password_hash: 'old', status: 'active', last_password_rotated_at: '2026-11-03 09:00:00',
};
const acct = (ec_name: string, username: string, status: 'active' | 'inactive' = 'active') => ({ ec_name, username, status });

describe('endpoint rotasi', () => {
  it('payload: bulan bukan bulan WIB sekarang, ganda, force di luar accounts, field asing -> 400', async () => {
    const { handler, execute } = rotationSetup();
    const bad: unknown[] = [
      { month: '2026-11', accounts: [acct('A B', 'a_b')] },
      { month: '2027-01', accounts: [acct('A B', 'a_b')] },
      { month: '2026-13', accounts: [acct('A B', 'a_b')] },
      { month: '2026-12', accounts: [acct('A B', 'a_b'), acct('A B', 'c_d')] },
      { month: '2026-12', accounts: [acct('A B', 'a_b'), acct('C D', 'a_b')] },
      { month: '2026-12', accounts: [acct('A B', 'a_b')], force_usernames: ['x_y'] },
      { month: '2026-12', accounts: [acct('A B', 'a_b')], extra: 1 },
      { month: '2026-12', accounts: [{ ...acct('A B', 'a_b'), email: 'x@y.z' }] },
      { month: '2026-12', accounts: [acct('A B', 'Huruf_Besar')] },
      { month: '2026-12', accounts: [acct('A B', '1abc')] },
      { month: '2026-12', accounts: [] },
      { month: '2026-12', accounts: [acct('x'.repeat(101), 'a_b')] },
    ];
    for (const body of bad) {
      const res = await rotate(handler, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect(execute).not.toHaveBeenCalled();
  });

  it('batas 100 akun', async () => {
    const { handler } = rotationSetup();
    const many = Array.from({ length: 101 }, (_, i) => acct(`EC ${i}`, `ec_${i}x`));
    expect((await rotate(handler, { month: '2026-12', accounts: many })).statusCode).toBe(400);
  });

  it('akun baru dibuat: rotated + created + password, INSERT tanpa kolom role', async () => {
    const { handler, rows, execute } = rotationSetup();
    const res = await rotate(handler, { month: '2026-12', accounts: [acct('Putri Agnes', 'putri_agnes')] });
    const body = res.body as { results: Array<Record<string, unknown>>; summary: Record<string, number> };
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(body.results[0]).toMatchObject({ status: 'rotated', created: true, username: 'putri_agnes' });
    expect(typeof body.results[0].password).toBe('string');
    expect(rows[0]).toMatchObject({ username: 'putri_agnes', status: 'active', last_password_rotated_at: '2026-12-21 12:00:00' });
    expect(rows[0].password_hash).toBe(`HASH(${body.results[0].password})`);
    expect(body.summary).toEqual({ rotated: 1, skipped_same_month: 0, skipped_inactive: 0, error: 0 });
    const insertSql = String(execute.mock.calls.find((c) => String(c[0]).includes('INSERT'))?.[0]);
    expect(insertSql).not.toMatch(/role/i);
  });

  it('akun inactive yang belum ada diabaikan; yang ada di-set inactive tanpa password', async () => {
    const { handler, rows } = rotationSetup([LILIS]);
    const res = await rotate(handler, {
      month: '2026-12',
      accounts: [acct('Lilis Suryani', 'lilis_suryani', 'inactive'), acct('Baru Orang', 'baru_orang', 'inactive')],
    });
    const body = res.body as { results: Array<Record<string, unknown>>; summary: Record<string, number> };
    expect(body.results.map((r) => r.status)).toEqual(['skipped_inactive', 'skipped_inactive']);
    expect(body.results.every((r) => !('password' in r))).toBe(true);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('inactive');
    expect(rows[0].password_hash).toBe('old');
    expect(rows[0].last_password_rotated_at).toBe('2026-11-03 09:00:00');
  });

  it('username berbeda dengan di DB -> username_mismatch tanpa perubahan', async () => {
    const { handler, rows } = rotationSetup([LILIS]);
    const res = await rotate(handler, { month: '2026-12', accounts: [acct('Lilis Suryani', 'lilis_baru')] });
    const result = (res.body as { results: Array<Record<string, unknown>> }).results[0];
    expect(result).toMatchObject({ status: 'error', error: 'username_mismatch' });
    expect('password' in result).toBe(false);
    expect(rows[0]).toEqual(LILIS);
  });

  it('username dipakai akun lain -> username_taken, akun lain tetap diproses', async () => {
    const { handler, rows } = rotationSetup([LILIS]);
    const res = await rotate(handler, {
      month: '2026-12',
      accounts: [acct('Orang Baru', 'lilis_suryani'), acct('Dua Orang', 'dua_orang')],
    });
    const body = res.body as { results: Array<Record<string, unknown>> };
    expect(body.results[0]).toMatchObject({ status: 'error', error: 'username_taken' });
    expect(body.results[1]).toMatchObject({ status: 'rotated', created: true });
    expect(rows.find((r) => r.username === 'dua_orang')).toBeDefined();
  });

  it('ER_DUP_ENTRY saat INSERT -> username_taken; kegagalan lain -> internal_error generik', async () => {
    const dup = Object.assign(new Error('Duplicate entry password=Rahasia'), { code: 'ER_DUP_ENTRY' });
    const first = rotationSetup([], { failOnInsert: dup });
    const spies = (['log', 'error', 'warn', 'info'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined)
    );
    const r1 = await rotate(first.handler, { month: '2026-12', accounts: [acct('A Satu', 'a_satu')] });
    expect((r1.body as { results: Array<Record<string, unknown>> }).results[0]).toMatchObject({ status: 'error', error: 'username_taken' });

    const second = rotationSetup([], { failOnInsert: new Error('Rahasia sql detail') });
    const r2 = await rotate(second.handler, { month: '2026-12', accounts: [acct('A Dua', 'a_dua'), acct('A Tiga', 'a_tiga')] });
    const results = (r2.body as { results: Array<Record<string, unknown>> }).results;
    expect(results[0]).toMatchObject({ status: 'error', error: 'internal_error' });
    expect(JSON.stringify(r2.body)).not.toContain('Rahasia');
    expect(JSON.stringify(spies.map((s) => s.mock.calls))).not.toContain('Rahasia');
    spies.forEach((s) => s.mockRestore());
  });

  it('bulan sama dilewati; force merotasi ulang; bulan lalu dirotasi', async () => {
    const { handler, rows } = rotationSetup([LILIS]);
    const body1 = (await rotate(handler, { month: '2026-12', accounts: [acct('Lilis Suryani', 'lilis_suryani')] })).body as { results: Array<Record<string, unknown>> };
    expect(body1.results[0]).toMatchObject({ status: 'rotated', created: false });
    const firstHash = rows[0].password_hash;
    expect(rows[0].last_password_rotated_at).toBe('2026-12-21 12:00:00');

    const body2 = (await rotate(handler, { month: '2026-12', accounts: [acct('Lilis Suryani', 'lilis_suryani')] })).body as { results: Array<Record<string, unknown>> };
    expect(body2.results[0].status).toBe('skipped_same_month');
    expect('password' in body2.results[0]).toBe(false);
    expect(rows[0].password_hash).toBe(firstHash);

    const body3 = (await rotate(handler, { month: '2026-12', accounts: [acct('Lilis Suryani', 'lilis_suryani')], force_usernames: ['lilis_suryani'] })).body as { results: Array<Record<string, unknown>> };
    expect(body3.results[0]).toMatchObject({ status: 'rotated' });
    expect(rows[0].password_hash).not.toBe(firstHash);
    expect(body3.results[0].password).not.toBe(body1.results[0].password);
  });

  it('balapan: bila SELECT usang, UPDATE bersyarat tidak merotasi dua kali', async () => {
    const racing = rotationSetup([{ ...LILIS, last_password_rotated_at: '2026-12-02 08:00:00' }], { staleMonth: true });
    const res = await rotate(racing.handler, { month: '2026-12', accounts: [acct('Lilis Suryani', 'lilis_suryani')] });
    expect((res.body as { results: Array<Record<string, unknown>> }).results[0].status).toBe('skipped_same_month');
    expect(racing.rows[0].password_hash).toBe('old');
  });

  it('akun inactive di DB tetapi active di sheet: bulan lalu dirotasi dan diaktifkan', async () => {
    const { handler, rows } = rotationSetup([{ ...LILIS, status: 'inactive' }]);
    const res = await rotate(handler, { month: '2026-12', accounts: [acct('Lilis Suryani', 'lilis_suryani')] });
    expect((res.body as { results: Array<Record<string, unknown>> }).results[0].status).toBe('rotated');
    expect(rows[0].status).toBe('active');
  });

  it('password hanya pada status rotated; ringkasan benar', async () => {
    const { handler } = rotationSetup([LILIS, { ...LILIS, id: 3, ec_name: 'Sudah Rotasi', username: 'sudah_rotasi', last_password_rotated_at: '2026-12-01 08:00:00' }]);
    const res = await rotate(handler, {
      month: '2026-12',
      accounts: [
        acct('Lilis Suryani', 'lilis_suryani'),
        acct('Sudah Rotasi', 'sudah_rotasi'),
        acct('Mundur Orang', 'mundur_orang', 'inactive'),
        acct('Baru Banget', 'baru_banget'),
      ],
    });
    const body = res.body as { results: Array<Record<string, unknown>>; summary: Record<string, number> };
    for (const r of body.results) {
      expect('password' in r).toBe(r.status === 'rotated');
    }
    expect(body.summary).toEqual({ rotated: 2, skipped_same_month: 1, skipped_inactive: 1, error: 0 });
  });

  it('password dan hash tidak muncul di log/console selama rotasi', async () => {
    const spies = (['log', 'error', 'warn', 'info', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined)
    );
    const { handler } = rotationSetup([LILIS]);
    const res = await rotate(handler, {
      month: '2026-12',
      accounts: [acct('Lilis Suryani', 'lilis_suryani'), acct('Baru Banget', 'baru_banget')],
    });
    const passwords = (res.body as { results: Array<{ password?: string }> }).results
      .map((r) => r.password)
      .filter((p): p is string => Boolean(p));
    expect(passwords).toHaveLength(2);
    const logged = JSON.stringify(spies.map((s) => s.mock.calls));
    for (const password of passwords) {
      expect(logged).not.toContain(password);
      expect(logged).not.toContain(`HASH(${password})`);
    }
    spies.forEach((s) => s.mockRestore());
  });
});

// ---------- kebocoran lewat penanganan error global ----------

describe('penanganan error global', () => {
  afterEach(() => vi.restoreAllMocks());

  it('server.ts punya error handler yang tidak mencetak objek error/stack/body', () => {
    const src = readFileSync('backend/src/server.ts', 'utf8');
    const start = src.indexOf('Unhandled request error');
    expect(start).toBeGreaterThan(-1);
    const block = src.slice(start - 200, start + 400);
    expect(block).not.toMatch(/console\.error\([^)]*error\s*\)/);
    expect(block).not.toMatch(/\.stack|req\.body|JSON\.stringify\(error/);
    expect(src).toContain('app.set("trust proxy", parseTrustProxyHops(process.env.TRUST_PROXY_HOPS))');
  });

  it('endpoint rotasi dan login tidak pernah mencetak req.body atau respons', () => {
    for (const file of [
      'backend/src/services/rotationHandler.ts',
      'backend/src/services/loginHandler.ts',
      'backend/src/middleware/rotationAuth.ts',
      'backend/src/middleware/tokenAuth.ts',
      'backend/src/routes/accountRotation.ts',
      'backend/src/routes/auth.ts',
    ]) {
      const src = readFileSync(file, 'utf8');
      const consoleCalls = src.match(/console\.\w+\([^;]*;/gs) ?? [];
      for (const callText of consoleCalls) {
        expect(callText, `${file}: ${callText}`).not.toMatch(/req\.body|res\.body|password|hash|results|parsed/i);
      }
    }
  });
});
