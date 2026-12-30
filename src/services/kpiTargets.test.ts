import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { authenticateSync } from '../../backend/src/middleware/syncAuth';
import {
  getFallbackTargets,
  getTargetsForMonth,
} from '../../backend/src/services/kpiTargets';
import { createTargetsHandler } from '../../backend/src/services/targetsHandler';
import type { DbLike } from '../../backend/src/services/dbTypes';

interface FakeRes {
  statusCode: number;
  body: unknown;
  status(code: number): FakeRes;
  json(payload: unknown): FakeRes;
}

function fakeRes(): FakeRes {
  const res: FakeRes = {
    statusCode: 200,
    body: undefined,
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(payload) {
      res.body = payload;
      return res;
    },
  };
  return res;
}

function row(month: string, overrides: Record<string, number | string> = {}) {
  return {
    month,
    daily_leads: 20,
    daily_bookings: 3,
    monthly_leads: 500,
    monthly_bookings: 70,
    ...overrides,
  };
}

function fakeDb(impl: (sql: string, params: unknown[]) => Promise<[unknown]>) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db: DbLike = {
    execute: async (sql, params) => {
      calls.push({ sql, params });
      return impl(sql, params);
    },
  };
  return { db, calls };
}

async function post(body: unknown, db: DbLike) {
  const res = fakeRes();
  await createTargetsHandler({ db })({ body } as never, res as never);
  return res;
}

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.SHEETS_SYNC_SECRET;
});

describe('authenticateSync (timingSafeEqual)', () => {
  function run(provided: string | undefined) {
    const res = fakeRes();
    const next = vi.fn();
    authenticateSync(
      { header: () => provided } as never,
      res as never,
      next as never
    );
    return { res, next };
  }

  it('secret benar lanjut; salah, kosong, atau beda panjang 401', () => {
    process.env.SHEETS_SYNC_SECRET = 'rahasia-sinkron-123';
    expect(run('rahasia-sinkron-123').next).toHaveBeenCalledTimes(1);
    for (const wrong of ['salah', 'rahasia-sinkron-124', 'rahasia-sinkron-123-lebih-panjang', '', undefined]) {
      const { res, next } = run(wrong);
      expect(res.statusCode).toBe(401);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('env tidak diset: 500 (perilaku lama)', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { res, next } = run('apa-saja');
    expect(res.statusCode).toBe(500);
    expect(next).not.toHaveBeenCalled();
  });

  it('memakai crypto.timingSafeEqual, bukan !==', () => {
    const src = readFileSync('backend/src/middleware/syncAuth.ts', 'utf8');
    expect(src).toContain('timingSafeEqual');
    expect(src).not.toMatch(/providedSecret\s*!==/);
  });
});

describe('POST /api/sync/targets', () => {
  const valid = {
    month: '2026-12',
    daily_leads: 15,
    daily_bookings: 2,
    monthly_leads: 360,
    monthly_bookings: 48,
  };

  it('sukses: satu upsert untuk semua baris, respons upserted = jumlah baris', async () => {
    const { db, calls } = fakeDb(async () => [{}]);
    const res = await post({ targets: [valid, { ...valid, month: '2027-01' }] }, db);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ success: true, upserted: 2 });
    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain('ON DUPLICATE KEY UPDATE');
    expect(calls[0].params).toEqual(['2026-12', 15, 2, 360, 48, '2027-01', 15, 2, 360, 48]);
  });

  it.each([
    ['bulan salah (13)', { targets: [{ ...valid, month: '2026-13' }] }],
    ['bulan salah (format)', { targets: [{ ...valid, month: '2026-1' }] }],
    ['bulan duplikat', { targets: [valid, valid] }],
    ['angka negatif', { targets: [{ ...valid, daily_leads: -1 }] }],
    ['angka desimal', { targets: [{ ...valid, daily_leads: 1.5 }] }],
    ['angka terlalu besar', { targets: [{ ...valid, monthly_leads: 100001 }] }],
    ['angka berupa teks', { targets: [{ ...valid, daily_leads: '15' }] }],
    ['field kurang', { targets: [{ month: '2026-12', daily_leads: 1 }] }],
    ['tanpa baris', { targets: [] }],
    ['lebih dari 24 baris', {
      targets: Array.from({ length: 25 }, (_, i) => ({
        ...valid,
        month: `${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
      })),
    }],
    ['body kosong', undefined],
  ])('400 untuk %s tanpa menyentuh database', async (_name, body) => {
    const { db, calls } = fakeDb(async () => [{}]);
    const res = await post(body, db);
    expect(res.statusCode).toBe(400);
    expect((res.body as { message: string }).message).toContain('Payload target tidak valid');
    expect(calls).toHaveLength(0);
  });

  it('24 baris dan batas angka 0 dan 100000 diterima', async () => {
    const { db } = fakeDb(async () => [{}]);
    const targets = Array.from({ length: 24 }, (_, i) => ({
      ...valid,
      month: `${2026 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`,
      daily_leads: 0,
      monthly_leads: 100000,
    }));
    const res = await post({ targets }, db);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ success: true, upserted: 24 });
  });

  it('kegagalan database: 500 dan log hanya kode error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { db } = fakeDb(async () => {
      throw Object.assign(new Error('SQL rahasia'), { code: 'ER_LOCK_DEADLOCK', sql: 'INSERT ...' });
    });
    const res = await post({ targets: [valid] }, db);
    expect(res.statusCode).toBe(500);
    expect(spy).toHaveBeenCalledWith('Gagal menyimpan target KPI:', 'ER_LOCK_DEADLOCK');
    expect(JSON.stringify(res.body)).not.toContain('rahasia');
  });

  it('terpasang di /api/sync/targets dengan authenticateSync; rute sync kunjungan tidak diubah', () => {
    const server = readFileSync('backend/src/server.ts', 'utf8');
    expect(server).toContain('app.use("/api/sync/targets", targetsSyncRouter);');
    expect(server).toContain('app.use("/api/sync/sheets", syncRouter);');
    const route = readFileSync('backend/src/routes/targetsSync.ts', 'utf8');
    expect(route).toContain('authenticateSync');
    expect(readFileSync('backend/src/routes/sync.ts', 'utf8')).not.toContain('kpi_targets');
  });

  it('migrasi 014 membuat kpi_targets dengan kunci utama month', () => {
    const sql = readFileSync('backend/database/migrations/014_create_kpi_targets.sql', 'utf8');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS kpi_targets');
    expect(sql).toContain('PRIMARY KEY (`month`)');
    for (const column of ['daily_leads', 'daily_bookings', 'monthly_leads', 'monthly_bookings']) {
      expect(sql).toContain(`${column} INT UNSIGNED NOT NULL`);
    }
    expect(sql).toContain('ON UPDATE CURRENT_TIMESTAMP');
  });
});

describe('getTargetsForMonth', () => {
  it('memakai data tabel bila ada (sumber sheet)', async () => {
    const { db, calls } = fakeDb(async () => [[row('2026-12')]]);
    expect(await getTargetsForMonth(db, '2026-12')).toEqual({
      dailyLeads: 20,
      dailyBookings: 3,
      monthlyLeads: 500,
      monthlyBookings: 70,
      source: 'sheet',
    });
    expect(calls[0].params).toEqual(['2026-12']);
  });

  it('bulan tanpa baris: cadangan harian 15 dan 2, bulanan = harian x hari kerja Selasa-Minggu', async () => {
    const { db } = fakeDb(async () => [[]]);
    // Des 2026: 27 hari kerja; Feb 2026: 28 hari dengan 4 Senin = 24.
    expect(await getTargetsForMonth(db, '2026-12')).toEqual({
      dailyLeads: 15,
      dailyBookings: 2,
      monthlyLeads: 405,
      monthlyBookings: 54,
      source: 'fallback',
    });
    expect(getFallbackTargets('2026-02')).toMatchObject({ monthlyLeads: 360, monthlyBookings: 48 });
  });

  it('tabel belum dibuat (ER_NO_SUCH_TABLE): memakai cadangan', async () => {
    const { db } = fakeDb(async () => {
      throw Object.assign(new Error('x'), { code: 'ER_NO_SUCH_TABLE' });
    });
    expect((await getTargetsForMonth(db, '2026-12')).source).toBe('fallback');
  });

  it('error database lain tetap dilempar', async () => {
    const { db } = fakeDb(async () => {
      throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' });
    });
    await expect(getTargetsForMonth(db, '2026-12')).rejects.toThrow();
  });

  it('bulan dari tanggal ?date= memilih baris bulan itu (harian)', async () => {
    const { db, calls } = fakeDb(async () => [[]]);
    await getTargetsForMonth(db, '2026-11-30'.slice(0, 7));
    expect(calls[0].params).toEqual(['2026-11']);
  });
});
