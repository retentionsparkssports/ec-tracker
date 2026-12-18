import { describe, expect, it } from 'vitest';
import {
  WORKING_DAYS_PER_WEEK,
  buildMonthlyMetric,
  countMonthlyUnique,
  getJakartaParts,
  getMonthlyRange,
  getWorkingDays,
} from '../../backend/src/utils/monthlyPerformance';
import {
  normalizePhoneNumber,
  resolveLeadIdentityKey,
} from '../../backend/src/utils/leadIdentity';
import { calculateDailyPerformance } from '../utils/performanceUtils';
import { LeadActivityRecord } from '../types/ec';

const BOOKING = new Set([
  'Booking Tatap Muka',
  'Booking Via Chat',
  'Booking Via Tele',
  'Rescheduled',
  'Cancelled',
]);

interface Row {
  Number: string | null;
  Child: string | null;
  BU: string | null;
  _response_key: string;
  Status: string | null;
  FTSDate: string | null;
  TimeStampDate: string | null;
}

function row(partial: Partial<Row> & { _response_key: string }): Row {
  return {
    Number: '0812-1111-2222',
    Child: 'Alya',
    BU: 'Spark',
    Status: 'New Lead',
    FTSDate: null,
    TimeStampDate: null,
    ...partial,
  };
}

describe('hari kerja', () => {
  it('memakai 6 hari kerja per pekan', () => {
    expect(WORKING_DAYS_PER_WEEK).toBe(6);
  });

  it.each([
    [28, 24],
    [29, 25],
    [30, 26],
    [31, 27],
  ])('bulan %i hari = %i hari kerja', (days, expected) => {
    expect(getWorkingDays(days)).toBe(expected);
  });

  it('Desember 2026: 27 hari kerja, 405 leads, 54 booking', () => {
    const range = getMonthlyRange({ year: 2026, month: 12, day: 18 });
    expect(range.daysInMonth).toBe(31);
    expect(range.workingDaysFullMonth).toBe(27);
    const leads = buildMonthlyMetric('L', 180, 15, range);
    const bookings = buildMonthlyMetric('B', 20, 2, range);
    expect(leads.targetFullMonth).toBe(405);
    expect(bookings.targetFullMonth).toBe(54);
  });

  it('18 Des 2026: 15 hari kerja, 225 leads, 30 booking sampai hari ini', () => {
    const range = getMonthlyRange({ year: 2026, month: 12, day: 18 });
    expect(range.workingDaysToDate).toBe(15);
    expect(buildMonthlyMetric('L', 180, 15, range).targetToDate).toBe(225);
    expect(buildMonthlyMetric('B', 20, 2, range).targetToDate).toBe(30);
  });

  it('tanggal 1 = 1 hari kerja; tanggal terakhir = target bulan penuh', () => {
    const first = getMonthlyRange({ year: 2026, month: 12, day: 1 });
    expect(first.workingDaysToDate).toBe(1);
    for (const [month, days] of [[2, 28], [4, 30], [12, 31]] as const) {
      const last = getMonthlyRange({ year: 2026, month, day: days });
      expect(last.workingDaysToDate).toBe(last.workingDaysFullMonth);
    }
    expect(getMonthlyRange({ year: 2028, month: 2, day: 29 }).daysInMonth).toBe(29);
  });

  it('batas bulan: Desember berganti ke Januari tahun berikutnya', () => {
    const range = getMonthlyRange({ year: 2026, month: 12, day: 5 });
    expect(range.start).toBe('2026-12-01');
    expect(range.nextStart).toBe('2027-01-01');
    expect(range.monthKey).toBe('2026-12');
  });
});

describe('"hari ini" dalam WIB', () => {
  it('23:59 WIB masih tanggal yang sama; 00:00 WIB sudah berganti', () => {
    // 2026-12-31 16:59:59Z = 23:59:59 WIB
    expect(getJakartaParts(new Date('2026-12-31T16:59:59Z'))).toEqual({ year: 2026, month: 12, day: 31 });
    // 2026-12-31 17:00:00Z = 00:00:00 WIB 1 Jan 2027
    expect(getJakartaParts(new Date('2026-12-31T17:00:00Z'))).toEqual({ year: 2027, month: 1, day: 1 });
  });

  it('tengah malam WIB di tengah bulan menaikkan target sampai hari ini', () => {
    const before = getJakartaParts(new Date('2026-12-17T16:59:59Z')); // 17 Des 23:59 WIB
    const after = getJakartaParts(new Date('2026-12-17T17:00:00Z')); // 18 Des 00:00 WIB
    expect(before.day).toBe(17);
    expect(after.day).toBe(18);
    expect(getMonthlyRange(before).workingDaysToDate).toBe(15); // round(14.57)
    expect(getMonthlyRange(after).workingDaysToDate).toBe(15); // round(15.43)
    expect(getMonthlyRange({ ...after, day: 19 }).workingDaysToDate).toBe(16); // round(16.29)
  });
});

describe('warna mengikuti target sampai hari ini', () => {
  const range = getMonthlyRange({ year: 2026, month: 12, day: 18 }); // 225 / 30
  it('hijau >= target, kuning >= 50%, merah selain itu', () => {
    expect(buildMonthlyMetric('L', 225, 15, range).tone).toBe('green');
    expect(buildMonthlyMetric('L', 113, 15, range).tone).toBe('yellow'); // 50,2%
    expect(buildMonthlyMetric('L', 111, 15, range).tone).toBe('red'); // 49,3%
    // jauh di bawah target bulan penuh tetapi di atas target sampai hari ini => hijau
    const m = buildMonthlyMetric('L', 230, 15, range);
    expect(m.tone).toBe('green');
    expect(m.percentageOfFullMonth).toBe(57);
  });
});

describe('dedup bulanan', () => {
  it('lead yang sama di dua hari berbeda dihitung satu kali dalam sebulan', () => {
    const rows = [
      row({ _response_key: 'a', FTSDate: '2026-12-03' }),
      row({ _response_key: 'b', Number: '+62 812 1111 2222', Child: ' ALYA ', FTSDate: '2026-12-10' }),
      row({ _response_key: 'c', Number: '0812-9999-0000', Child: 'Budi', FTSDate: '2026-12-10' }),
    ];
    const monthly = countMonthlyUnique(rows, '2026-12', resolveLeadIdentityKey, BOOKING);
    expect(monthly.leads).toBe(2);

    // jumlah hasil harian akan 3 (1 + 1 + 1 pada hari berbeda/sama): bulanan lebih kecil
    const perDay = ['2026-12-03', '2026-12-10'].map(
      (d) => countMonthlyUnique(rows.map((r) => ({ ...r, FTSDate: r.FTSDate === d ? d : null })), '2026-12', resolveLeadIdentityKey, BOOKING).leads
    );
    expect(perDay.reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('memakai aturan nomor x BU (tanpa anak) dan _response_key bila tidak lengkap', () => {
    const rows = [
      row({ _response_key: 'a', Child: null, FTSDate: '2026-12-03' }),
      row({ _response_key: 'b', Child: '', FTSDate: '2026-12-04' }),
      row({ _response_key: 'c', Number: null, FTSDate: '2026-12-05' }),
      row({ _response_key: 'c', Number: null, FTSDate: '2026-12-06' }),
    ];
    expect(countMonthlyUnique(rows, '2026-12', resolveLeadIdentityKey, BOOKING).leads).toBe(2);
  });

  it('hanya tanggal FTS di bulan itu yang dihitung (batas awal/akhir bulan)', () => {
    const rows = [
      row({ _response_key: 'a', Number: '081', FTSDate: '2026-11-30' }),
      row({ _response_key: 'b', Number: '082', FTSDate: '2026-12-01' }),
      row({ _response_key: 'c', Number: '083', FTSDate: '2026-12-31' }),
      row({ _response_key: 'd', Number: '084', FTSDate: '2027-01-01' }),
    ];
    expect(countMonthlyUnique(rows, '2026-12', resolveLeadIdentityKey, BOOKING).leads).toBe(2);
  });
});

describe('booking bulanan', () => {
  it('memakai TimeStamp, bukan NBD, dan hanya status booking', () => {
    const rows = [
      // TimeStamp di Desember, (NBD tidak ada di tipe baris: tidak mungkin terbaca)
      row({ _response_key: 'a', Number: '081', Status: 'Booking Via Chat', FTSDate: '2026-11-20', TimeStampDate: '2026-12-02' }),
      // TimeStamp November => bukan booking Desember
      row({ _response_key: 'b', Number: '082', Status: 'Booking Via Chat', FTSDate: '2026-12-02', TimeStampDate: '2026-11-30' }),
      // status bukan booking
      row({ _response_key: 'c', Number: '083', Status: 'Follow Up', FTSDate: '2026-12-02', TimeStampDate: '2026-12-02' }),
      // Cancelled tetap dihitung seperti harian
      row({ _response_key: 'd', Number: '084', Status: 'Cancelled', FTSDate: '2026-12-02', TimeStampDate: '2026-12-09' }),
    ];
    const c = countMonthlyUnique(rows, '2026-12', resolveLeadIdentityKey, BOOKING);
    expect(c.bookings).toBe(2);
    expect(c.leads).toBe(3);
  });

  it('kueri backend tidak membaca kolom NBD', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('backend/src/routes/ecVisits.ts', 'utf8');
    expect(src).not.toMatch(/NBD/);
  });
});

describe('KPI harian tidak berubah', () => {
  it('kunci identitas backend tetap sama (nilai tetap)', () => {
    expect(
      resolveLeadIdentityKey({ Number: '0812-1111-2222', Child: ' Alya  Putri', BU: 'Spark', _response_key: 'x' })
    ).toBe(JSON.stringify(['ncb', '6281211112222', 'alya putri', 'spark']));
    expect(resolveLeadIdentityKey({ Number: '0812', Child: null, BU: 'S', _response_key: 'x' })).toBe(
      JSON.stringify(['nb', '62812', 's'])
    );
    expect(resolveLeadIdentityKey({ Number: null, Child: 'a', BU: 'S', _response_key: ' rk1 ' })).toBe(
      JSON.stringify(['rk', 'rk1'])
    );
    expect(normalizePhoneNumber('812-3')).toBe('628123');
  });

  it('untuk satu hari, hitungan bulanan = hitungan harian frontend', () => {
    const day = '2026-12-01';
    const raw = [
      { n: '0812-1', c: 'Alya', s: 'Booking Via Chat' },
      { n: '+62 812 1', c: 'alya', s: 'Follow Up' },
      { n: '0812-2', c: 'Budi', s: 'New Lead' },
    ];
    const records: LeadActivityRecord[] = raw.map((r, i) => ({
      _response_key: `k${i}`,
      ecId: 'ec-1',
      Number: r.n,
      Child: r.c,
      BU: 'Spark',
      Status: r.s,
      FTS: `${day}T08:00:00+07:00`,
      TimeStamp: `${day}T08:00:00+07:00`,
    }));
    const daily = calculateDailyPerformance(records, 'ec-1', day);
    const monthly = countMonthlyUnique(
      records.map((r) => ({
        Number: r.Number, Child: r.Child, BU: r.BU, _response_key: r._response_key,
        Status: r.Status, FTSDate: day, TimeStampDate: day,
      })),
      '2026-12',
      resolveLeadIdentityKey,
      BOOKING
    );
    expect(monthly.leads).toBe(daily.leads.current);
    expect(monthly.bookings).toBe(daily.bookings.current);
  });

  it('rute harian masih memakai konstanta dan query yang sama', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('backend/src/routes/ecVisits.ts', 'utf8');
    expect(src).toContain('const DAILY_LEADS_TARGET = 15;');
    expect(src).toContain('const DAILY_BOOKINGS_TARGET = 2;');
    expect(src).toContain('"/performance",');
    expect(src).toContain('(`FTS` >= ? AND `FTS` < ?)'.replace(/`/g, '\\`'));
  });
});
