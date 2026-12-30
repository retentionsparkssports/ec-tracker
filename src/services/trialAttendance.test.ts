import { describe, expect, it } from 'vitest';
import {
  getTodayJakartaDate,
  isUpcomingQueue,
  normalizeAttendance,
} from '../../backend/src/utils/trialAttendance';
import { getCompletedTrials } from './ecDataService';
import { TrialRecord } from '../types/ec';

const TODAY = '2026-12-15';

describe('CL1 trial attendance and Upcoming status', () => {
  it.each([
    ['TRUE', '2026-12-13', 'Hadir', false],
    ['TRUE', '2026-12-15', 'Hadir', false],
    ['FALSE', '2026-12-13', 'Tidak Hadir', false],
    ['', '2026-12-13', 'Tidak Hadir', false],
    ['FALSE', '2026-12-15', 'Menunggu Trial', true],
    ['', '2026-12-15', 'Menunggu Trial', true],
    ['FALSE', '2026-12-16', 'Menunggu Trial', true],
    ['', '2026-12-16', 'Menunggu Trial', true],
    ['FALSE', '', 'Menunggu Trial', true],
    ['Menunggu Trial', '2026-12-13', 'Menunggu Trial', true],
    ['menunggu trial', '2026-12-13', 'Menunggu Trial', true],
    ['  MENUNGGU TRIAL ', '2026-12-13', 'Menunggu Trial', true],
    // Alias lama selama masa transisi.
    ['Belum Hadir', '2026-12-13', 'Menunggu Trial', true],
    ['belum hadir', '2026-12-16', 'Menunggu Trial', true],
  ] as const)(
    'normalizes source %s on %s and derives Upcoming correctly',
    (source, classDate, expectedAttendance, expectedUpcoming) => {
      const attendance = normalizeAttendance(source, classDate, TODAY);
      expect(attendance).toBe(expectedAttendance);
      expect(
        isUpcomingQueue(attendance, classDate, TODAY, source)
      ).toBe(expectedUpcoming);
    }
  );

  it('maps both the new value and the legacy alias to Menunggu Trial', () => {
    expect(normalizeAttendance('Menunggu Trial', '2026-12-13', TODAY)).toBe('Menunggu Trial');
    expect(normalizeAttendance('Belum Hadir', '2026-12-13', TODAY)).toBe('Menunggu Trial');
    expect(normalizeAttendance('Hadir', '2026-12-13', TODAY)).toBe('Hadir');
    expect(normalizeAttendance('Tidak Hadir', '2026-12-13', TODAY)).toBe('Tidak Hadir');
  });

  it('keeps recognized attendance statuses out of Upcoming regardless of date', () => {
    expect(isUpcomingQueue('Hadir', '2026-12-16', TODAY)).toBe(false);
    expect(isUpcomingQueue('Tidak Hadir', '2026-12-16', TODAY)).toBe(false);
  });

  it('always queues Menunggu Trial regardless of date and keeps legacy NULL safe', () => {
    expect(isUpcomingQueue('Menunggu Trial', 'invalid', TODAY)).toBe(true);
    expect(isUpcomingQueue('Menunggu Trial', '', TODAY)).toBe(true);
    expect(isUpcomingQueue('Menunggu Trial', '2026-12-01', TODAY)).toBe(true);
    expect(isUpcomingQueue(null, '2026-12-15', TODAY)).toBe(true);
    expect(isUpcomingQueue(null, '2026-12-16', TODAY)).toBe(true);
    expect(isUpcomingQueue(null, '2026-12-14', TODAY)).toBe(false);
    expect(isUpcomingQueue(null, '', TODAY)).toBe(false);
    expect(isUpcomingQueue(null, '2026-12-16', TODAY, 'unknown')).toBe(false);
  });

  it('compares Jakarta calendar dates rather than UTC date boundaries', () => {
    expect(getTodayJakartaDate(new Date('2026-12-14T16:59:59.000Z'))).toBe(
      '2026-12-14'
    );
    expect(getTodayJakartaDate(new Date('2026-12-14T17:00:00.000Z'))).toBe(
      '2026-12-15'
    );
    expect(isUpcomingQueue('Menunggu Trial', '2026-12-15', TODAY)).toBe(true);
    expect(isUpcomingQueue(null, '2026-12-14', TODAY)).toBe(false);
  });
});

describe('Completed trial results', () => {
  const makeTrial = (
    id: string,
    attendance: TrialRecord['attendance']
  ): TrialRecord => ({
    id,
    ecId: 'ec-001',
    childName: id,
    parentName: '-',
    parentWhatsapp: '',
    businessUnit: '-',
    centerName: '-',
    trialDate: TODAY,
    trialTime: '-',
    bookingCreatedDate: TODAY,
    isUpcomingQueue: false,
    trialStatus:
      attendance === 'Hadir' || attendance === 'Tidak Hadir'
        ? 'Sudah Trial'
        : 'Belum Trial',
    attendance,
    paymentConversion: null,
    noPaidReason: null,
  });

  const at = (
    id: string,
    attendance: TrialRecord['attendance'],
    trialDate: string
  ): TrialRecord => ({ ...makeTrial(id, attendance), trialDate });
  const ids = (list: TrialRecord[]) => list.map((trial) => trial.id);

  it('trial kemarin Hadir dan Menunggu Trial masuk Hasil; legacy NULL tidak', () => {
    expect(
      ids(
        getCompletedTrials(
          [
            at('hadir', 'Hadir', '2026-12-14'),
            at('menunggu', 'Menunggu Trial', '2026-12-14'),
            at('legacy-null', null, '2026-12-14'),
          ],
          TODAY
        )
      )
    ).toEqual(['hadir', 'menunggu']);
  });

  it('trial besok (Menunggu Trial) dan hari ini (Hadir) tidak masuk Hasil', () => {
    expect(
      getCompletedTrials(
        [
          at('besok', 'Menunggu Trial', '2026-12-16'),
          at('hari-ini-hadir', 'Hadir', TODAY),
          at('hari-ini-menunggu', 'Menunggu Trial', TODAY),
          at('besok-hadir', 'Hadir', '2027-01-02'),
        ],
        TODAY
      )
    ).toEqual([]);
  });

  it('Tidak Hadir masuk Hasil di tanggal berapa pun, termasuk Hari H dan masa depan', () => {
    expect(
      ids(
        getCompletedTrials(
          [
            at('lalu', 'Tidak Hadir', '2026-12-01'),
            at('hari-h', 'Tidak Hadir', TODAY),
            at('depan', 'Tidak Hadir', '2027-01-02'),
          ],
          TODAY
        )
      )
    ).toEqual(['lalu', 'hari-h', 'depan']);
  });

  it('ClassDate kosong atau tidak valid tidak masuk Hasil, juga untuk Tidak Hadir', () => {
    expect(
      getCompletedTrials(
        [
          at('kosong', 'Tidak Hadir', ''),
          at('ngawur', 'Hadir', '2026-13-40'),
          at('format', 'Menunggu Trial', '14/12/2026'),
        ],
        TODAY
      )
    ).toEqual([]);
  });

  it('pergantian tengah malam WIB memindahkan trial dari Tugas ke Hasil', () => {
    const trial = at('t', 'Menunggu Trial', '2026-12-14');
    const before = getTodayJakartaDate(new Date('2026-12-14T16:59:00.000Z')); // 23:59 WIB 14 Des
    const after = getTodayJakartaDate(new Date('2026-12-14T17:01:00.000Z')); // 00:01 WIB 15 Des
    expect(before).toBe('2026-12-14');
    expect(after).toBe('2026-12-15');
    expect(getCompletedTrials([trial], before)).toEqual([]);
    expect(ids(getCompletedTrials([trial], after))).toEqual(['t']);
  });
});
