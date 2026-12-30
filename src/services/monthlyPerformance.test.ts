import { describe, expect, it } from 'vitest';
import {
  buildMonthlyMetric,
  countMonthlyUnique,
  getJakartaParts,
  getMonthlyRange,
  countWorkingDays,
  isWorkingDay,
} from '../../backend/src/utils/monthlyPerformance';
import {
  normalizePhoneNumber,
  resolveLeadIdentityKey,
} from '../../backend/src/utils/leadIdentity';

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

describe('hari kerja Selasa-Minggu', () => {
  it('Senin libur, hari lain kerja', () => {
    // 2026-12-14 Senin, 15 Selasa, 20 Minggu, 21 Senin
    expect(isWorkingDay(2026, 12, 14)).toBe(false);
    expect(isWorkingDay(2026, 12, 15)).toBe(true);
    expect(isWorkingDay(2026, 12, 20)).toBe(true);
    expect(isWorkingDay(2026, 12, 21)).toBe(false);
  });

  it('Desember 2026 dan Januari 2027: masing-masing 4 Senin dikurangi dari 31 hari = 27', () => {
    // Des 2026: Senin 7, 14, 21, 28. Jan 2027: Senin 4, 11, 18, 25.
    expect(countWorkingDays(2026, 12, 31)).toBe(27);
    expect(countWorkingDays(2027, 1, 31)).toBe(27);
    expect(getMonthlyRange({ year: 2026, month: 12, day: 18 }).workingDaysFullMonth).toBe(
      countWorkingDays(2026, 12, 31)
    );
  });

  it('targetToDate = harian x hari kerja dari tanggal 1 sampai hari ini (awal, tengah, akhir)', () => {
    // Des 2026: 1 Selasa. Senin = 7, 14, 21, 28.
    const at = (day: number) => getMonthlyRange({ year: 2026, month: 12, day });
    expect(at(1).workingDaysToDate).toBe(1);
    expect(at(7).workingDaysToDate).toBe(6); // 1-6 kerja, 7 Senin libur
    expect(at(8).workingDaysToDate).toBe(7);
    expect(at(18).workingDaysToDate).toBe(16); // 18 hari - Senin 7 dan 14
    expect(at(31).workingDaysToDate).toBe(27);
    expect(buildMonthlyMetric('L', 180, 15, 360, at(18)).targetToDate).toBe(240);
    expect(buildMonthlyMetric('B', 20, 2, 48, at(18)).targetToDate).toBe(32);
    expect(buildMonthlyMetric('L', 0, 15, 360, at(1)).targetToDate).toBe(15);
    expect(buildMonthlyMetric('L', 0, 15, 360, at(31)).targetToDate).toBe(405);
  });

  it('targetFullMonth = angka bulanan dari tabel, bukan harian x hari kerja', () => {
    const range = getMonthlyRange({ year: 2026, month: 12, day: 18 });
    expect(buildMonthlyMetric('L', 180, 15, 360, range).targetFullMonth).toBe(360);
    expect(buildMonthlyMetric('B', 20, 2, 50, range).targetFullMonth).toBe(50);
  });

  it('batas WIB: 23:30 WIB Senin tetap Senin, 00:30 WIB Selasa tetap Selasa', () => {
    // 2026-12-14 adalah Senin. 23:30 WIB = 16:30Z hari yang sama; 00:30 WIB 15 Des = 17:30Z 14 Des.
    const mondayLate = getJakartaParts(new Date('2026-12-14T16:30:00Z'));
    const tuesdayEarly = getJakartaParts(new Date('2026-12-14T17:30:00Z'));
    expect(mondayLate).toEqual({ year: 2026, month: 12, day: 14 });
    expect(tuesdayEarly).toEqual({ year: 2026, month: 12, day: 15 });
    expect(isWorkingDay(mondayLate.year, mondayLate.month, mondayLate.day)).toBe(false);
    expect(isWorkingDay(tuesdayEarly.year, tuesdayEarly.month, tuesdayEarly.day)).toBe(true);
    expect(getMonthlyRange(mondayLate).workingDaysToDate).toBe(
      getMonthlyRange(tuesdayEarly).workingDaysToDate - 1
    );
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
});

describe('warna mengikuti target sampai hari ini', () => {
  const range = getMonthlyRange({ year: 2026, month: 12, day: 18 }); // 240 sampai hari ini
  it('hijau >= target, kuning >= 50%, merah selain itu', () => {
    expect(buildMonthlyMetric('L', 240, 15, 405, range).tone).toBe('green');
    expect(buildMonthlyMetric('L', 120, 15, 405, range).tone).toBe('yellow'); // 50%
    expect(buildMonthlyMetric('L', 117, 15, 405, range).tone).toBe('red'); // 48,75%
    // jauh di bawah target bulan penuh tetapi di atas target sampai hari ini => hijau
    const m = buildMonthlyMetric('L', 245, 15, 405, range);
    expect(m.tone).toBe('green');
    expect(m.percentageOfFullMonth).toBe(60);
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

  it('untuk satu hari, hitungan bulanan menghitung identitas yang sama', () => {
    const day = '2026-12-01';
    const rows = [
      { n: '0812-1', c: 'Alya', s: 'Booking Via Chat' },
      { n: '+62 812 1', c: 'alya', s: 'Follow Up' },
      { n: '0812-2', c: 'Budi', s: 'New Lead' },
    ].map((r, i) => ({
      Number: r.n, Child: r.c, BU: 'Spark', _response_key: `k${i}`,
      Status: r.s, FTSDate: day, TimeStampDate: day,
    }));
    const monthly = countMonthlyUnique(rows, '2026-12', resolveLeadIdentityKey, BOOKING);
    expect(monthly.leads).toBe(2);
    expect(monthly.bookings).toBe(1);
  });

  it('rute harian memakai target dari tabel (getTargetsForMonth) dan query yang sama', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('backend/src/routes/ecVisits.ts', 'utf8');
    expect(src).not.toMatch(/DAILY_(LEADS|BOOKINGS)_TARGET/);
    expect(src).toContain('getTargetsForMonth(pool, requestedDate.slice(0, 7))');
    expect(src).toContain('"/performance",');
    expect(src).toContain('(`FTS` >= ? AND `FTS` < ?)'.replace(/`/g, '\\`'));
  });
});
