import { describe, expect, it } from 'vitest';
import { buildInitialMockData } from '../data/mockData';
import { LeadActivityRecord } from '../types/ec';
import {
  extractJakartaDate,
  formatTimeWib,
  getTodayDateString,
} from './dateUtils';
import {
  normalizePhoneNumber,
  resolveLeadIdentityKey,
} from './leadIdentityUtils';
import {
  calculateDailyBookingCount,
  calculateDailyLeadsCount,
  calculateDailyPerformance,
} from './performanceUtils';

const TARGET_DATE = '2026-12-01';

describe('KPI Leads & Bookings calculation with Asia/Jakarta timezone', () => {
  it('1. Deduplicates identical Number x Child x BU on the same day', () => {
    const records: LeadActivityRecord[] = [
      {
        _response_key: 'r1',
        ecId: 'ec-001',
        Number: '0812-1111-2222',
        Child: 'Alya Putri',
        BU: 'Spark Sports Academy',
        Status: 'New Lead',
        FTS: '2026-12-01T08:00:00+07:00',
        TimeStamp: '2026-12-01T08:00:00+07:00',
      },
      {
        _response_key: 'r2',
        ecId: 'ec-001',
        Number: '+62 812 1111 2222',
        Child: '  alya   putri ',
        BU: 'spark sports academy',
        Status: 'Follow Up',
        FTS: '2026-12-01T14:30:00+07:00',
        TimeStamp: '2026-12-01T14:30:00+07:00',
      },
    ];

    expect(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE)).toBe(1);
    expect(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE)).toBe(0);
  });

  it('2. Counts same phone number with different Child separately', () => {
    const records: LeadActivityRecord[] = [
      {
        _response_key: 'r1',
        ecId: 'ec-001',
        Number: '0812-1111-2222',
        Child: 'Anak Pertama',
        BU: 'Spark Sports Academy',
        Status: 'New Lead',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T09:00:00+07:00',
      },
      {
        _response_key: 'r2',
        ecId: 'ec-001',
        Number: '6281211112222',
        Child: 'Anak Kedua',
        BU: 'Spark Sports Academy',
        Status: 'Booking Tatap Muka',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T10:00:00+07:00',
      },
    ];

    expect(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE)).toBe(2);
    expect(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE)).toBe(1);
  });

  it('3. Counts same Child with different BU separately', () => {
    const records: LeadActivityRecord[] = [
      {
        _response_key: 'r1',
        ecId: 'ec-001',
        Number: '0812-3333-4444',
        Child: 'Kenzo',
        BU: 'Spark Sports Academy',
        Status: 'Booking Via Chat',
        FTS: '2026-12-01T10:00:00+07:00',
        TimeStamp: '2026-12-01T10:00:00+07:00',
      },
      {
        _response_key: 'r2',
        ecId: 'ec-001',
        Number: '0812-3333-4444',
        Child: 'Kenzo',
        BU: 'Coding Bee Academy',
        Status: 'Booking Via Schedule',
        FTS: '2026-12-01T11:00:00+07:00',
        TimeStamp: '2026-12-01T11:00:00+07:00',
      },
    ];

    expect(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE)).toBe(2);
    expect(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE)).toBe(2);
  });

  it('4. Uses Number x BU when Child is empty and does not merge with named Child', () => {
    const records: LeadActivityRecord[] = [
      {
        _response_key: 'r1',
        ecId: 'ec-001',
        Number: '0813-5555-6666',
        Child: '',
        BU: 'Kidea Preschool',
        Status: 'New Lead',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T09:00:00+07:00',
      },
      {
        _response_key: 'r2',
        ecId: 'ec-001',
        Number: '+6281355556666',
        Child: null,
        BU: 'kidea preschool',
        Status: 'Follow Up',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T10:00:00+07:00',
      },
      {
        _response_key: 'r3',
        ecId: 'ec-001',
        Number: '0813-5555-6666',
        Child: 'Budi',
        BU: 'Kidea Preschool',
        Status: 'Contacted',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T11:00:00+07:00',
      },
    ];

    expect(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE)).toBe(2);
  });

  it('5. Falls back to _response_key when Number or BU is missing', () => {
    const records: LeadActivityRecord[] = [
      {
        _response_key: 'fallback-a',
        ecId: 'ec-001',
        Number: null,
        Child: 'Rafa',
        BU: 'Coding Bee Academy',
        Status: 'New Lead',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T09:00:00+07:00',
      },
      {
        _response_key: 'fallback-b',
        ecId: 'ec-001',
        Number: '',
        Child: 'Rafa',
        BU: 'Coding Bee Academy',
        Status: 'Booking Tatap Muka',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T12:00:00+07:00',
      },
      {
        _response_key: 'fallback-c',
        ecId: 'ec-001',
        Number: '0811223344',
        Child: 'Gavin',
        BU: null,
        Status: 'Interested',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T13:00:00+07:00',
      },
    ];

    expect(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE)).toBe(3);
    expect(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE)).toBe(1);
    expect(resolveLeadIdentityKey(records[0])).not.toBe(resolveLeadIdentityKey(records[1]));
  });

  it('6. Deduplicates multiple booking statuses for same identity on the same day', () => {
    const records: LeadActivityRecord[] = [
      {
        _response_key: 'b1',
        ecId: 'ec-001',
        Number: '0818-2211-9043',
        Child: 'Clarissa Tan',
        BU: 'Kidea Preschool',
        Status: 'Booking Tatap Muka',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T09:00:00+07:00',
      },
      {
        _response_key: 'b2',
        ecId: 'ec-001',
        Number: '+6281822119043',
        Child: 'clarissa tan',
        BU: 'kidea preschool',
        Status: 'Booking Via Schedule',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T11:00:00+07:00',
      },
      {
        _response_key: 'b3',
        ecId: 'ec-001',
        Number: '6281822119043',
        Child: 'Clarissa Tan',
        BU: 'Kidea Preschool',
        Status: 'Rescheduled',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T16:00:00+07:00',
      },
    ];

    expect(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE)).toBe(1);
  });

  it('7. Allows same identity to count once per day across two different days', () => {
    const records: LeadActivityRecord[] = [
      {
        _response_key: 'day1',
        ecId: 'ec-001',
        Number: '0818-2211-9043',
        Child: 'Clarissa Tan',
        BU: 'Kidea Preschool',
        Status: 'Booking Via Chat',
        FTS: '2026-11-30',
        TimeStamp: '2026-11-30T15:00:00+07:00',
      },
      {
        _response_key: 'day2',
        ecId: 'ec-001',
        Number: '0818-2211-9043',
        Child: 'Clarissa Tan',
        BU: 'Kidea Preschool',
        Status: 'Rescheduled',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T10:00:00+07:00',
      },
    ];

    expect(calculateDailyBookingCount(records, 'ec-001', '2026-11-30')).toBe(1);
    expect(calculateDailyBookingCount(records, 'ec-001', '2026-12-01')).toBe(1);
  });

  it('8. Filters records strictly by logged-in EC', () => {
    const records: LeadActivityRecord[] = [
      {
        _response_key: 'ec1-rec',
        ecId: 'ec-001',
        Number: '0812-0000-1111',
        Child: 'Anak A',
        BU: 'Spark Sports Academy',
        Status: 'Booking Tatap Muka',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T10:00:00+07:00',
      },
      {
        _response_key: 'ec2-rec',
        ecId: 'ec-002',
        Number: '0812-0000-1111',
        Child: 'Anak A',
        BU: 'Spark Sports Academy',
        Status: 'Booking Via Chat',
        FTS: '2026-12-01',
        TimeStamp: '2026-12-01T11:00:00+07:00',
      },
    ];

    expect(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE)).toBe(1);
    expect(calculateDailyLeadsCount(records, 'ec-002', TARGET_DATE)).toBe(1);
    expect(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE)).toBe(1);
    expect(calculateDailyBookingCount(records, 'ec-002', TARGET_DATE)).toBe(1);
  });

  it('9. Counts all non-empty Statuses as Leads while only 4 booking statuses count as Bookings', () => {
    const records: LeadActivityRecord[] = [
      { _response_key: 's1', ecId: 'ec-001', Number: '08120001', Child: 'C1', BU: 'BU1', Status: 'New Lead', FTS: '2026-12-01', TimeStamp: '2026-12-01T09:00:00+07:00' },
      { _response_key: 's2', ecId: 'ec-001', Number: '08120002', Child: 'C2', BU: 'BU1', Status: 'No Answer', FTS: '2026-12-01', TimeStamp: '2026-12-01T09:10:00+07:00' },
      { _response_key: 's3', ecId: 'ec-001', Number: '08120003', Child: 'C3', BU: 'BU1', Status: 'Booking Tatap Muka', FTS: '2026-12-01', TimeStamp: '2026-12-01T09:20:00+07:00' },
      { _response_key: 's4', ecId: 'ec-001', Number: '08120004', Child: 'C4', BU: 'BU1', Status: 'Booking Via Schedule', FTS: '2026-12-01', TimeStamp: '2026-12-01T09:30:00+07:00' },
      { _response_key: 's5', ecId: 'ec-001', Number: '08120005', Child: 'C5', BU: 'BU1', Status: 'Booking Via Chat', FTS: '2026-12-01', TimeStamp: '2026-12-01T09:40:00+07:00' },
      { _response_key: 's6', ecId: 'ec-001', Number: '08120006', Child: 'C6', BU: 'BU1', Status: 'Rescheduled', FTS: '2026-12-01', TimeStamp: '2026-12-01T09:50:00+07:00' },
      { _response_key: 's7', ecId: 'ec-001', Number: '08120007', Child: 'C7', BU: 'BU1', Status: 'Paid', FTS: '2026-12-01', TimeStamp: '2026-12-01T10:00:00+07:00' },
      { _response_key: 's8', ecId: 'ec-001', Number: '08120008', Child: 'C8', BU: 'BU1', Status: '', FTS: '2026-12-01', TimeStamp: '2026-12-01T10:10:00+07:00' },
      { _response_key: 's9', ecId: 'ec-001', Number: '08120009', Child: 'C9', BU: 'BU1', Status: null, FTS: '2026-12-01', TimeStamp: '2026-12-01T10:20:00+07:00' },
      { _response_key: 's10', ecId: 'ec-001', Number: '08120010', Child: 'C10', BU: 'BU1', Status: '   ', FTS: '2026-12-01', TimeStamp: '2026-12-01T10:30:00+07:00' },
    ];

    expect(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE)).toBe(7);
    expect(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE)).toBe(4);
  });

  it('10. Handles UTC midnight boundaries accurately in Asia/Jakarta timezone', () => {
    expect(extractJakartaDate('2026-11-30T16:59:59.000Z')).toBe('2026-11-30');
    expect(extractJakartaDate('2026-11-30T17:00:00.000Z')).toBe('2026-12-01');
    expect(extractJakartaDate('2026-12-01T16:59:59.000Z')).toBe('2026-12-01');
    expect(extractJakartaDate('2026-12-01T17:00:00.000Z')).toBe('2026-12-02');
    expect(extractJakartaDate('2026-12-01 00:05:00')).toBe('2026-12-01');
    expect(formatTimeWib('2026-11-30T17:05:00.000Z')).toBe('00:05 WIB');

    const records: LeadActivityRecord[] = [
      {
        _response_key: 'utc-before-wib-midnight',
        ecId: 'ec-001',
        Number: '081210001',
        Child: 'Before Midnight WIB',
        BU: 'Spark Sports Academy',
        Status: 'Booking Tatap Muka',
        FTS: '2026-11-30T16:59:59.000Z',
        TimeStamp: '2026-11-30T16:59:59.000Z',
      },
      {
        _response_key: 'utc-at-wib-midnight',
        ecId: 'ec-001',
        Number: '081210002',
        Child: 'At Midnight WIB',
        BU: 'Spark Sports Academy',
        Status: 'Booking Via Chat',
        FTS: '2026-11-30T17:00:00.000Z',
        TimeStamp: '2026-11-30T17:00:00.000Z',
      },
      {
        _response_key: 'utc-end-wib-day',
        ecId: 'ec-001',
        Number: '081210003',
        Child: 'End of WIB Day',
        BU: 'Coding Bee Academy',
        Status: 'New Lead',
        FTS: '2026-12-01T16:59:59.000Z',
        TimeStamp: '2026-12-01T16:59:59.000Z',
      },
      {
        _response_key: 'utc-next-wib-day',
        ecId: 'ec-001',
        Number: '081210004',
        Child: 'Next WIB Day',
        BU: 'Coding Bee Academy',
        Status: 'Booking Via Schedule',
        FTS: '2026-12-01T17:00:00.000Z',
        TimeStamp: '2026-12-01T17:00:00.000Z',
      },
    ];

    expect(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE)).toBe(2);
    expect(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE)).toBe(1);
  });

  it('11. Verifies buildInitialMockData KPI totals and preserves KPI phone normalization', () => {
    expect(normalizePhoneNumber('0812-8834-1120')).toBe('6281288341120');
    expect(normalizePhoneNumber('+62 812 8834 1120')).toBe('6281288341120');

    const refDate = new Date('2026-12-01T03:00:00.000Z'); // 10:00 WIB on 2026-12-01
    const todayJakarta = getTodayDateString(refDate);
    expect(todayJakarta).toBe('2026-12-01');

    const dataset = buildInitialMockData(refDate);
    const ec1Perf = calculateDailyPerformance(dataset.leadActivities, 'ec-001', todayJakarta);
    const ec2Perf = calculateDailyPerformance(dataset.leadActivities, 'ec-002', todayJakarta);

    expect(ec1Perf.leads.current).toBe(12);
    expect(ec1Perf.leads.percentage).toBe(80);
    expect(ec1Perf.bookings.current).toBe(1);
    expect(ec1Perf.bookings.percentage).toBe(50);

    expect(ec2Perf.leads.current).toBe(16);
    expect(ec2Perf.bookings.current).toBe(2);
    expect(ec2Perf.allTargetsReached).toBe(true);
  });
});
