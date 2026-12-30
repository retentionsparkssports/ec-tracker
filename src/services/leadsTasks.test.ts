import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { computeLeadKey, computeContactKey } from '../../backend/src/utils/contactKey';
import {
  addDays,
  createLeadsHandlers,
  isInButtonWindow,
  isInLeadWindow,
  isLeadStatus,
  leadDay,
} from '../../backend/src/services/leadsTasks';
import type { DbLike } from '../../backend/src/services/dbTypes';

interface FakeRes {
  statusCode: number;
  body: any;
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

// 2026-12-16 12:00 WIB
const NOON_WIB = new Date('2026-12-16T05:00:00Z');
const TODAY = '2026-12-16';

function lead(overrides: Record<string, unknown> = {}) {
  return {
    _response_key: 'rk-1',
    EC: 'EC A',
    Parent: 'Dewi',
    Child: 'Ani',
    Notes: 'Tertarik renang',
    Status: 'Leads',
    BU: 'Swim',
    Center: 'PIK',
    Location: 'Jakarta',
    Number: '081288341120',
    DOBDate: '2022-03-04',
    FTSDate: '2026-12-14',
    FTSFull: '2026-12-14 09:15:30',
    ...overrides,
  };
}

interface FakeOptions {
  leads?: Record<string, any>[];
  accountActive?: boolean;
  now?: Date;
}

function setup({ leads = [lead()], accountActive = true, now = NOON_WIB }: FakeOptions = {}) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const clicks: { contact_key: string; task_type: string; clicked_date: string; account: unknown }[] = [];

  const db: DbLike = {
    execute: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.includes('FROM ec_accounts')) {
        return [accountActive ? [{ ec_name: 'EC A' }] : []];
      }
      if (sql.includes('FROM ec_visits') && sql.includes('`_response_key` = ?')) {
        const [key, ec] = params as string[];
        return [leads.filter((r) => r._response_key === key && r.EC === ec)];
      }
      if (sql.includes('FROM ec_visits')) {
        return [leads.filter((r) => r.EC === (params as string[])[0])];
      }
      if (sql.startsWith('INSERT INTO ec_task_clicks')) {
        const [account, key, , type, date] = params as string[];
        if (!clicks.some((c) => c.contact_key === key && c.task_type === type)) {
          clicks.push({ account, contact_key: key, task_type: type, clicked_date: date });
        }
        return [{}];
      }
      if (sql.startsWith('SELECT') && sql.includes('FROM ec_task_clicks') && sql.includes('IN (')) {
        return [clicks];
      }
      if (sql.startsWith('SELECT') && sql.includes('FROM ec_task_clicks')) {
        const [, key, type] = params as string[];
        return [clicks.filter((c) => c.contact_key === key && c.task_type === type)];
      }
      if (sql.startsWith('DELETE FROM ec_task_clicks')) {
        const [, key, type] = params as string[];
        const before = clicks.length;
        const kept = clicks.filter((c) => !(c.contact_key === key && c.task_type === type));
        clicks.splice(0, clicks.length, ...kept);
        return [{ affectedRows: before - kept.length }];
      }
      throw new Error(`SQL tak terduga: ${sql}`);
    },
  };
  const handlers = createLeadsHandlers({ db, now: () => now });
  const req = (extra: Record<string, unknown> = {}) => ({ ecAccountId: '7', ...extra }) as never;
  return { db, calls, clicks, handlers, req };
}

async function list(opts?: FakeOptions) {
  const ctx = setup(opts);
  const res = fakeRes();
  await ctx.handlers.list(ctx.req(), res as never);
  return { ...ctx, res };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('helper tanggal Leads', () => {
  it('leadDay = hari ini - tanggal FTS; jendela H+1..H+6', () => {
    expect(leadDay('2026-12-16', '2026-12-16')).toBe(0);
    expect(leadDay('2026-12-16', '2026-12-10')).toBe(6);
    expect(leadDay('2026-12-16', '2026-12-09')).toBe(7);
    expect(leadDay('2027-01-02', '2026-12-30')).toBe(3);
    expect([-1, 0, 1, 6, 7].map(isInLeadWindow)).toEqual([false, false, true, true, false]);
    // jendela per tombol
    expect([0, 1, 2, 3].map((n) => isInButtonWindow('leads_fu_h1', n))).toEqual([false, true, true, false]);
    expect([2, 3, 4, 5].map((n) => isInButtonWindow('leads_fu_h3', n))).toEqual([false, true, true, false]);
    expect([4, 5, 6, 7].map((n) => isInButtonWindow('leads_fu_h5', n))).toEqual([false, true, true, false]);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('Status Leads: tanpa beda huruf besar/kecil, spasi tepi diabaikan', () => {
    for (const ok of ['Leads', 'leads', ' LEADS ', '\tLeads\n']) expect(isLeadStatus(ok)).toBe(true);
    for (const no of ['Booking Via Chat', 'Lead', 'Leads Baru', '', null, undefined]) {
      expect(isLeadStatus(no as never)).toBe(false);
    }
  });
});

describe('computeLeadKey', () => {
  const src = { Number: '081288341120', BU: 'Swim', FTSFull: '2026-12-14 09:15:30' };

  it('sha256 dari lead:nomor|BU|FTS (nomor dinormalkan), 64 karakter hex', () => {
    expect(computeLeadKey(src)).toBe(
      createHash('sha256').update('lead:6281288341120|Swim|2026-12-14 09:15:30').digest('hex')
    );
    expect(computeLeadKey({ ...src, Number: '+62 812-8834-1120' })).toBe(computeLeadKey(src));
  });

  it('tidak bergantung pada nama anak: sama saat nama anak diisi belakangan', () => {
    const before = computeLeadKey({ ...src, Child: '' } as never);
    const after = computeLeadKey({ ...src, Child: 'Ani' } as never);
    expect(before).toBe(after);
    expect(before).not.toBeNull();
  });

  it('dua lead dengan nomor dan BU sama tetapi FTS berbeda menghasilkan dua kunci', () => {
    expect(computeLeadKey(src)).not.toBe(computeLeadKey({ ...src, FTSFull: '2026-12-15 09:15:30' }));
  });

  it('nomor kosong atau FTS kosong menghasilkan null', () => {
    for (const bad of [{ Number: null }, { Number: '' }, { Number: 'abc' }, { FTSFull: null }, { FTSFull: '  ' }]) {
      expect(computeLeadKey({ ...src, ...bad })).toBeNull();
    }
  });

  it('ruang kunci terpisah dari Booking', () => {
    const booking = computeContactKey({
      Number: src.Number,
      Child: 'Ani',
      BU: src.BU,
      TimeStampFull: src.FTSFull,
    });
    expect(computeLeadKey(src)).not.toBe(booking);
  });
});

describe('GET /api/tasks/leads', () => {
  it('SQL: jendela FTS H+1..H+6 (hari ini tidak masuk) dan hanya EC yang login', async () => {
    const { calls } = await list();
    const query = calls.find((c) => c.sql.includes("LOWER(TRIM(`Status`)) = 'leads'"));
    expect(query?.params).toEqual(['EC A', '2026-12-10', '2026-12-16']);
    expect(query?.sql).toContain('`EC` = ?');
    expect(query?.sql).toContain('is_active = 1');
  });

  it.each([
    ['H+0', '2026-12-16', false],
    ['H+1', '2026-12-15', true],
    ['H+6', '2026-12-10', true],
    ['H+7', '2026-12-09', false],
    ['FTS di masa depan', '2026-12-17', false],
  ])('FTS %s', async (_name, ftsDate, shown) => {
    const { res } = await list({ leads: [lead({ FTSDate: ftsDate })] });
    expect(res.body.data).toHaveLength(shown ? 1 : 0);
  });

  it('batas WIB: 23:30 WIB masih hari itu, 00:30 WIB hari berikutnya', async () => {
    const leads = [lead({ FTSDate: '2026-12-10' })];
    const at2330 = await list({ leads, now: new Date('2026-12-16T16:30:00Z') });
    expect(at2330.res.body.data).toHaveLength(1); // H+6
    const at0030 = await list({ leads, now: new Date('2026-12-16T17:30:00Z') });
    expect(at0030.res.body.data).toHaveLength(0); // sudah H+7
  });

  it('Status selain Leads tidak masuk', async () => {
    const { res } = await list({
      leads: [
        lead({ _response_key: 'a', Status: 'Booking Via Chat' }),
        lead({ _response_key: 'b', Status: ' leads ' }),
        lead({ _response_key: 'c', Status: null }),
      ],
    });
    expect(res.body.data.map((d: any) => d.id)).toEqual(['b']);
  });

  it('record milik EC lain tidak masuk', async () => {
    const { res } = await list({ leads: [lead({ EC: 'EC B' })] });
    expect(res.body.data).toEqual([]);
  });

  it('field respons; kolom kosong menjadi string kosong / null; tanpa field program', async () => {
    const { res } = await list();
    expect(res.body.data[0]).toEqual({
      id: 'rk-1',
      parentName: 'Dewi',
      parentWhatsapp: '081288341120',
      childName: 'Ani',
      dob: '2022-03-04',
      fts: '2026-12-14 09:15:30',
      ftsDate: '2026-12-14',
      notes: 'Tertarik renang',
      sparks: 'Swim',
      center: 'PIK',
      clicks: [],
    });
    const empty = await list({
      leads: [lead({ Parent: null, Child: null, DOBDate: null, Notes: null, BU: null, Center: null, Location: null })],
    });
    expect(empty.res.body.data[0]).toMatchObject({
      parentName: '-', childName: '', dob: null, notes: '', sparks: '', center: '',
    });
  });

  it('center hanya dari Center: Location tidak dipakai dan tidak diambil dari DB', async () => {
    const { res, calls } = await list({
      leads: [
        lead({ _response_key: 'a', Center: 'Tangcity Mall', Location: 'Jakarta' }),
        lead({ _response_key: 'b', Center: '', Location: 'Jakarta' }),
        lead({ _response_key: 'c', Center: null, Location: 'Jakarta' }),
      ],
    });
    expect(res.body.data.map((d: any) => d.center)).toEqual(['Tangcity Mall', '', '']);
    expect(JSON.stringify(res.body)).not.toContain('Jakarta');
    expect(res.body.data[0]).not.toHaveProperty('program');
    const sql = calls.find((c) => c.sql.includes('ec_visits'))?.sql ?? '';
    expect(sql).not.toMatch(/`Location`|`Class`/);
  });

  it('urut FTS terbaru dulu diserahkan ke SQL (ORDER BY FTS DESC)', async () => {
    const { calls } = await list();
    expect(calls.find((c) => c.sql.includes('ORDER BY'))?.sql).toMatch(/ORDER BY `FTS` DESC/);
  });

  it('mengembalikan klik lewat contact_key, tetap terbaca saat nama anak diisi belakangan', async () => {
    const ctx = setup({ leads: [lead({ Child: null })] });
    const post = fakeRes();
    await ctx.handlers.click(ctx.req(), post as never, 'rk-1', 'leads_fu_h1');
    expect(post.statusCode).toBe(200);

    // Nama anak diisi di sheet: kunci sama, klik tetap terbaca.
    const ctx2 = createLeadsHandlers({
      db: {
        execute: (sql, params) =>
          ctx.db.execute(sql, params).then(([rows, ...rest]) => [
            Array.isArray(rows) && sql.includes('FROM ec_visits')
              ? rows.map((r) => ({ ...r, Child: 'Ani' }))
              : rows,
            ...rest,
          ]),
      },
      now: () => NOON_WIB,
    });
    const res = fakeRes();
    await ctx2.list(ctx.req(), res as never);
    expect(res.body.data[0].childName).toBe('Ani');
    expect(res.body.data[0].clicks).toEqual([{ taskType: 'leads_fu_h1', clickedDate: TODAY }]);
  });

  it('akun tidak aktif 403, tanpa identitas 401', async () => {
    const inactive = setup({ accountActive: false });
    const res = fakeRes();
    await inactive.handlers.list(inactive.req(), res as never);
    expect(res.statusCode).toBe(403);
    const none = setup();
    const res2 = fakeRes();
    await none.handlers.list({} as never, res2 as never);
    expect(res2.statusCode).toBe(401);
  });

  it('kegagalan DB: 500 dan log hanya kode error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const handlers = createLeadsHandlers({
      db: {
        execute: async (sql) => {
          if (sql.includes('ec_accounts')) return [[{ ec_name: 'EC A' }]];
          throw Object.assign(new Error('SELECT secret 0812...'), { code: 'ER_BAD_FIELD_ERROR' });
        },
      },
    });
    const res = fakeRes();
    await handlers.list({ ecAccountId: '7' } as never, res as never);
    expect(res.statusCode).toBe(500);
    expect(spy.mock.calls.flat().join(' ')).toContain('ER_BAD_FIELD_ERROR');
    expect(spy.mock.calls.flat().join(' ')).not.toContain('0812');
  });
});

describe('POST klik Leads', () => {
  async function click(opts: FakeOptions, id = 'rk-1', type: any = 'leads_fu_h1') {
    const ctx = setup(opts);
    const res = fakeRes();
    await ctx.handlers.click(ctx.req(), res as never, id, type);
    return { ...ctx, res };
  }

  it('sukses: tersimpan dengan class_date NULL, tanggal klik WIB hari ini', async () => {
    const { res, calls, clicks } = await click({});
    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual({ trialId: 'rk-1', taskType: 'leads_fu_h1', clickedDate: TODAY });
    const insert = calls.find((c) => c.sql.startsWith('INSERT INTO ec_task_clicks'));
    expect(insert?.sql).toMatch(/VALUES \(\?, \?, \?, \?, NULL, \?\)/);
    expect(clicks).toHaveLength(1);
    expect(clicks[0].contact_key).toBe(
      computeLeadKey({ Number: '081288341120', BU: 'Swim', FTSFull: '2026-12-14 09:15:30' })
    );
  });

  it('tombol belum waktunya ditolak (FTS H+2: h3 dan h5 belum, h1 boleh)', async () => {
    const opts = { leads: [lead({ FTSDate: '2026-12-14' })] };
    expect((await click(opts, 'rk-1', 'leads_fu_h1')).res.statusCode).toBe(200);
    expect((await click(opts, 'rk-1', 'leads_fu_h3')).res.statusCode).toBe(409);
    expect((await click(opts, 'rk-1', 'leads_fu_h5')).res.statusCode).toBe(409);
  });

  it('klik di luar jendela tombol ditolak: terlalu awal dan terlalu lambat', async () => {
    const at = (day: number, type: string) =>
      click({ leads: [lead({ FTSDate: addDays(TODAY, -day) })] }, 'rk-1', type);
    // [hari ke-n, tombol, diterima]
    const cases: [number, string, boolean][] = [
      [0, 'leads_fu_h1', false],
      [1, 'leads_fu_h1', true],
      [2, 'leads_fu_h1', true],
      [3, 'leads_fu_h1', false], // terlalu lambat
      [2, 'leads_fu_h3', false], // terlalu awal
      [3, 'leads_fu_h3', true],
      [4, 'leads_fu_h3', true],
      [5, 'leads_fu_h3', false],
      [4, 'leads_fu_h5', false],
      [5, 'leads_fu_h5', true],
      [6, 'leads_fu_h5', true],
      [7, 'leads_fu_h5', false],
    ];
    for (const [day, type, ok] of cases) {
      const { res, clicks } = await at(day, type);
      expect([day, type, res.statusCode]).toEqual([day, type, ok ? 200 : 409]);
      expect(clicks).toHaveLength(ok ? 1 : 0);
    }
  });

  it('Status bukan Leads: 409; EC lain atau id tak ada: 404; di luar jendela: 409', async () => {
    expect((await click({ leads: [lead({ Status: 'Booking Via Chat' })] })).res.statusCode).toBe(409);
    expect((await click({ leads: [lead({ EC: 'EC B' })] })).res.statusCode).toBe(404);
    expect((await click({}, 'tidak-ada')).res.statusCode).toBe(404);
    expect((await click({ leads: [lead({ FTSDate: '2026-12-09' })] })).res.statusCode).toBe(409);
    expect((await click({ leads: [lead({ FTSDate: '2026-12-17' })] })).res.statusCode).toBe(409);
  });

  it('nomor atau FTS kosong: kunci null, 400 dan tidak menulis apa pun', async () => {
    for (const bad of [{ Number: null }, { Number: '' }, { FTSFull: null }]) {
      const { res, clicks } = await click({ leads: [lead(bad)] });
      expect(res.statusCode).toBe(400);
      expect(clicks).toHaveLength(0);
    }
  });

  it('klik ulang tidak menggandakan baris (unik per kunci dan jenis)', async () => {
    const ctx = setup();
    for (let i = 0; i < 2; i++) {
      await ctx.handlers.click(ctx.req(), fakeRes() as never, 'rk-1', 'leads_fu_h1');
    }
    expect(ctx.clicks).toHaveLength(1);
  });

  it('dua lead nomor dan BU sama, FTS beda: klik terpisah', async () => {
    const ctx = setup({
      leads: [
        lead({ _response_key: 'a', FTSFull: '2026-12-14 09:00:00' }),
        lead({ _response_key: 'b', FTSFull: '2026-12-14 10:00:00' }),
      ],
    });
    await ctx.handlers.click(ctx.req(), fakeRes() as never, 'a', 'leads_fu_h1');
    await ctx.handlers.click(ctx.req(), fakeRes() as never, 'b', 'leads_fu_h1');
    expect(new Set(ctx.clicks.map((c) => c.contact_key)).size).toBe(2);
  });

  it('kegagalan DB: 500 dan log hanya kode', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const handlers = createLeadsHandlers({
      db: {
        execute: async () => {
          throw Object.assign(new Error('Duplicate 081288341120'), { code: 'ER_DUP_ENTRY' });
        },
      },
    });
    const res = fakeRes();
    await handlers.click({ ecAccountId: '7' } as never, res as never, 'rk-1', 'leads_fu_h1');
    expect(res.statusCode).toBe(500);
    expect(spy.mock.calls.flat().join(' ')).toContain('ER_DUP_ENTRY');
    expect(spy.mock.calls.flat().join(' ')).not.toContain('081288341120');
  });
});

describe('DELETE klik Leads (undo)', () => {
  async function undo(opts: FakeOptions, id = 'rk-1', type: any = 'leads_fu_h1', clickFirst = true) {
    const ctx = setup(opts);
    if (clickFirst) await ctx.handlers.click(ctx.req(), fakeRes() as never, 'rk-1', 'leads_fu_h1');
    const res = fakeRes();
    await ctx.handlers.undo(ctx.req(), res as never, id, type);
    return { ...ctx, res };
  }

  it('sukses menghapus klik', async () => {
    const { res, clicks } = await undo({});
    expect(res.body).toEqual({ success: true, data: { deleted: true } });
    expect(clicks).toHaveLength(0);
  });

  it('tanpa klik sebelumnya: deleted false', async () => {
    const { res } = await undo({}, 'rk-1', 'leads_fu_h1', false);
    expect(res.body.data.deleted).toBe(false);
  });

  it('undo hanya selama jendela tombol berjalan; di luar jendela ditolak dan klik tetap', async () => {
    const ctx = setup({ leads: [lead({ FTSDate: addDays(TODAY, -2) })] }); // n=2: jendela h1 berjalan
    await ctx.handlers.click(ctx.req(), fakeRes() as never, 'rk-1', 'leads_fu_h1');
    expect(ctx.clicks).toHaveLength(1);

    const inside = fakeRes();
    await ctx.handlers.undo(ctx.req(), inside as never, 'rk-1', 'leads_fu_h1');
    expect(inside.body.data.deleted).toBe(true);

    // klik lagi, lalu hari berganti sampai n=3: jendela h1 sudah lewat
    await ctx.handlers.click(ctx.req(), fakeRes() as never, 'rk-1', 'leads_fu_h1');
    const later = setup({ leads: [lead({ FTSDate: addDays(TODAY, -3) })] });
    later.clicks.push(...ctx.clicks);
    const late = fakeRes();
    await later.handlers.undo(later.req(), late as never, 'rk-1', 'leads_fu_h1');
    expect(late.statusCode).toBe(409);
    expect(later.calls.some((c) => c.sql.startsWith('DELETE'))).toBe(false);
    expect(later.clicks).toHaveLength(1);

    // terlalu awal: h3 pada n=2
    const early = fakeRes();
    await ctx.handlers.undo(ctx.req(), early as never, 'rk-1', 'leads_fu_h3');
    expect(early.statusCode).toBe(409);
  });

  it('Status bukan Leads / EC lain / di luar jendela / kunci null ditolak dan klik tetap', async () => {
    const base = setup();
    await base.handlers.click(base.req(), fakeRes() as never, 'rk-1', 'leads_fu_h1');
    const cases: [Record<string, unknown>, number][] = [
      [{ Status: 'Booking Via Tele' }, 409],
      [{ EC: 'EC B' }, 404],
      [{ FTSDate: '2026-12-09' }, 409],
      [{ Number: null }, 400],
    ];
    for (const [override, status] of cases) {
      const ctx = setup({ leads: [lead(override)] });
      const res = fakeRes();
      await ctx.handlers.undo(ctx.req(), res as never, 'rk-1', 'leads_fu_h1');
      expect(res.statusCode).toBe(status);
      expect(ctx.calls.some((c) => c.sql.startsWith('DELETE'))).toBe(false);
    }
  });
});

describe('route, ENUM, dan migrasi 015', () => {
  const route = readFileSync('backend/src/routes/tasks.ts', 'utf8');
  const migration = readFileSync('backend/database/migrations/015_leads_task_clicks.sql', 'utf8');
  const enumValues = (text: string) => [...text.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);

  it('taskTypeSchema zod memuat 8 nilai yang sama dengan ENUM di migrasi 015', () => {
    const schema = /taskTypeSchema = z\.enum\(\[([\s\S]*?)\]\)/.exec(route)?.[1] ?? '';
    const zod = [...schema.matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]);
    const sqlEnum = /ENUM\(([\s\S]*?)\)/.exec(migration)?.[1] ?? '';
    expect(zod).toHaveLength(8);
    expect(zod).toEqual(enumValues(sqlEnum));
  });

  it('migrasi 015: 4 nilai lama tetap di depan dengan urutan sama, class_date NULL, tanpa DROP/DELETE', () => {
    const sqlEnum = enumValues(/ENUM\(([\s\S]*?)\)/.exec(migration)?.[1] ?? '');
    expect(sqlEnum.slice(0, 4)).toEqual(['book_confirm', 'h3_reminder', 'h1_reminder', 'fu_after_trial']);
    expect(sqlEnum.slice(4)).toEqual(['h0_reminder', 'leads_fu_h1', 'leads_fu_h3', 'leads_fu_h5']);
    expect(migration).toMatch(/MODIFY class_date DATE NULL/);
    const code = migration.replace(/--.*$/gm, '');
    expect(code).not.toMatch(/DROP|DELETE|TRUNCATE|UPDATE /i);
  });

  it('klik Leads dialihkan ke handler Leads; POST dan DELETE Booking tetap memakai requireClickableTrial', () => {
    expect(route).toContain('isLeadClickType(parsed.data.taskType)');
    expect(route).toContain('isLeadClickType(taskType.data)');
    expect(route).toContain('router.get("/leads", authenticateToken, leads.list)');
    expect(route.match(/requireClickableTrial\(/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it('sync kunjungan tidak diubah: tidak menyebut Leads atau kunci Leads', () => {
    const sync = readFileSync('backend/src/routes/sync.ts', 'utf8');
    expect(sync).not.toMatch(/computeLeadKey|leadsTasks|leads_fu/);
  });

  it('kode Booking yang membaca class_date tetap: class_date null tidak pernah cocok', async () => {
    const { pickPreferredClick } = await import('../../backend/src/utils/taskClicks');
    const click = (id: number, classDate: string | null) => ({
      id, contact_key: 'k', task_type: 't', class_date: classDate, created_at: `2026-12-1${id} 00:00:00.000000`,
    });
    const picked = pickPreferredClick([click(1, null), click(2, '2026-12-20')], new Set(['2026-12-20']));
    expect(picked.id).toBe(2);
    expect(pickPreferredClick([click(1, null)], new Set(['2026-12-20'])).id).toBe(1);
  });
});
