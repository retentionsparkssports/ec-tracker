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

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `Assertion failed: ${message}\n  Expected: ${String(expected)}\n  Actual:   ${String(actual)}`
    );
  }
}

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

const TARGET_DATE = '2026-12-01';

// Scenario 1: Multiple records with the same Number, Child, and BU on the same day
runTest('1. Deduplicates identical Number x Child x BU on the same day', () => {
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

  assertEqual(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE), 1, 'Leads count should be 1');
  assertEqual(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE), 0, 'Booking count should be 0');
});

// Scenario 2: Same phone number but different Child
runTest('2. Counts same phone number with different Child separately', () => {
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

  assertEqual(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE), 2, 'Leads count should be 2');
  assertEqual(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE), 1, 'Booking count should be 1');
});

// Scenario 3: Same Child but different BU
runTest('3. Counts same Child with different BU separately', () => {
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

  assertEqual(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE), 2, 'Leads count should be 2');
  assertEqual(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE), 2, 'Booking count should be 2');
});

// Scenario 4: Empty Child with valid Number and BU
runTest('4. Uses Number x BU when Child is empty and does not merge with named Child', () => {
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

  assertEqual(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE), 2, 'Empty-child pair deduplicates; named child is separate');
});

// Scenario 5: Missing identity fields requiring _response_key fallback
runTest('5. Falls back to _response_key when Number or BU is missing', () => {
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

  assertEqual(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE), 3, 'All 3 fallback keys should count separately');
  assertEqual(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE), 1, 'Fallback booking should count once');
  assertEqual(
    resolveLeadIdentityKey(records[0]) !== resolveLeadIdentityKey(records[1]),
    true,
    'Distinct _response_key values must remain distinct'
  );
});

// Scenario 6: Multiple booking statuses for the same identity on the same day
runTest('6. Deduplicates multiple booking statuses for same identity on the same day', () => {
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

  assertEqual(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE), 1, 'Same identity on same day counts only 1 booking');
});

// Scenario 7: Same identity booking on two different days
runTest('7. Allows same identity to count once per day across two different days', () => {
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

  assertEqual(calculateDailyBookingCount(records, 'ec-001', '2026-11-30'), 1, 'Day 1 booking counts once');
  assertEqual(calculateDailyBookingCount(records, 'ec-001', '2026-12-01'), 1, 'Day 2 booking counts once');
});

// Scenario 8: Records belonging to different ECs
runTest('8. Filters records strictly by logged-in EC', () => {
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

  assertEqual(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE), 1, 'EC001 sees only its own lead');
  assertEqual(calculateDailyLeadsCount(records, 'ec-002', TARGET_DATE), 1, 'EC002 sees only its own lead');
  assertEqual(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE), 1, 'EC001 sees only its own booking');
  assertEqual(calculateDailyBookingCount(records, 'ec-002', TARGET_DATE), 1, 'EC002 sees only its own booking');
});

// Scenario 9: Records with different Status values & blank Status exclusion
runTest('9. Leads count all non-empty Statuses while Bookings only count exact 4 booking statuses', () => {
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

  assertEqual(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE), 7, 'All 7 non-empty statuses count as Leads');
  assertEqual(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE), 4, 'Only the 4 exact booking statuses count as Bookings');
});

// Scenario 10: Timestamps close to midnight UTC for Asia/Jakarta (WIB = UTC+7)
runTest('10. Handles UTC midnight boundaries accurately in Asia/Jakarta timezone', () => {
  // 2026-11-30T16:59:59Z === 2026-11-30 23:59:59 WIB (excluded from 2026-12-01)
  // 2026-11-30T17:00:00Z === 2026-12-01 00:00:00 WIB (included in 2026-12-01)
  // 2026-12-01T16:59:59Z === 2026-12-01 23:59:59 WIB (included in 2026-12-01)
  // 2026-12-01T17:00:00Z === 2026-12-02 00:00:00 WIB (excluded from 2026-12-01)
  assertEqual(extractJakartaDate('2026-11-30T16:59:59.000Z'), '2026-11-30', '16:59:59Z is still Nov 30 WIB');
  assertEqual(extractJakartaDate('2026-11-30T17:00:00.000Z'), '2026-12-01', '17:00:00Z is Dec 01 WIB');
  assertEqual(extractJakartaDate('2026-12-01T16:59:59.000Z'), '2026-12-01', '16:59:59Z next day is still Dec 01 WIB');
  assertEqual(extractJakartaDate('2026-12-01T17:00:00.000Z'), '2026-12-02', '17:00:00Z next day is Dec 02 WIB');
  assertEqual(extractJakartaDate('2026-12-01 00:05:00'), '2026-12-01', 'Naive datetime stays Dec 01 WIB');
  assertEqual(formatTimeWib('2026-11-30T17:05:00.000Z'), '00:05 WIB', 'Formats WIB time in Asia/Jakarta');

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

  assertEqual(calculateDailyLeadsCount(records, 'ec-001', TARGET_DATE), 2, 'Only the 2 WIB Dec 01 leads count');
  assertEqual(calculateDailyBookingCount(records, 'ec-001', TARGET_DATE), 1, 'Only the 1 WIB Dec 01 booking counts');
});

// Verify phone normalization consistency & mock dataset KPIs
runTest('11. Verifies buildInitialMockData KPI totals for EC001 and EC002', () => {
  assertEqual(normalizePhoneNumber('0812-8834-1120'), '6281288341120', '08xx normalizes to 628xx');
  assertEqual(normalizePhoneNumber('+62 812 8834 1120'), '6281288341120', '+62 normalizes to 628xx');

  const refDate = new Date('2026-12-01T03:00:00.000Z'); // 10:00 WIB on 2026-12-01
  const todayJakarta = getTodayDateString(refDate);
  assertEqual(todayJakarta, '2026-12-01', 'Reference date resolves to 2026-12-01 WIB');

  const dataset = buildInitialMockData(refDate);
  const ec1Perf = calculateDailyPerformance(dataset.leadActivities, 'ec-001', todayJakarta);
  const ec2Perf = calculateDailyPerformance(dataset.leadActivities, 'ec-002', todayJakarta);

  assertEqual(ec1Perf.leads.current, 12, 'EC001 mock leads should resolve to 12');
  assertEqual(ec1Perf.leads.percentage, 80, 'EC001 mock leads percentage should be 80%');
  assertEqual(ec1Perf.bookings.current, 1, 'EC001 mock bookings should resolve to 1');
  assertEqual(ec1Perf.bookings.percentage, 50, 'EC001 mock bookings percentage should be 50%');

  assertEqual(ec2Perf.leads.current, 16, 'EC002 mock leads should resolve to 16');
  assertEqual(ec2Perf.bookings.current, 2, 'EC002 mock bookings should resolve to 2');
  assertEqual(ec2Perf.allTargetsReached, true, 'EC002 should reach both daily targets');
});

console.log('All 11 KPI & timezone test suites passed.');
