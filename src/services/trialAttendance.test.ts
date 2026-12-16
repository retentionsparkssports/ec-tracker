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
    ['FALSE', '2026-12-15', 'Belum Hadir', true],
    ['', '2026-12-15', 'Belum Hadir', true],
    ['FALSE', '2026-12-16', 'Belum Hadir', true],
    ['', '2026-12-16', 'Belum Hadir', true],
    ['FALSE', '', 'Belum Hadir', true],
    ['Belum Hadir', '2026-12-13', 'Belum Hadir', true],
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

  it('keeps recognized attendance statuses out of Upcoming regardless of date', () => {
    expect(isUpcomingQueue('Hadir', '2026-12-16', TODAY)).toBe(false);
    expect(isUpcomingQueue('Tidak Hadir', '2026-12-16', TODAY)).toBe(false);
  });

  it('always queues Belum Hadir regardless of date and keeps legacy NULL safe', () => {
    expect(isUpcomingQueue('Belum Hadir', 'invalid', TODAY)).toBe(true);
    expect(isUpcomingQueue('Belum Hadir', '', TODAY)).toBe(true);
    expect(isUpcomingQueue('Belum Hadir', '2026-12-01', TODAY)).toBe(true);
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
    expect(isUpcomingQueue('Belum Hadir', '2026-12-15', TODAY)).toBe(true);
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

  it('includes Hadir, Tidak Hadir and Belum Hadir but excludes legacy NULL records', () => {
    expect(
      getCompletedTrials([
        makeTrial('hadir', 'Hadir'),
        makeTrial('tidak-hadir', 'Tidak Hadir'),
        makeTrial('belum-hadir', 'Belum Hadir'),
        makeTrial('legacy-null', null),
      ]).map((trial) => trial.id)
    ).toEqual(['hadir', 'tidak-hadir', 'belum-hadir']);
  });
});
