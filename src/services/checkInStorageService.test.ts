import { formatTimeWib, getTodayDateString } from '../utils/dateUtils';
import {
  CHECKIN_STORAGE_KEY,
  StorageLike,
  getCheckInHistory,
  getCheckInRecord,
  hasCheckedInToday,
  saveCheckInRecord,
} from './checkInStorageService';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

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

const DEC_1_MORNING_WIB = new Date('2026-12-01T01:30:00.000Z'); // 08:30 WIB on 2026-12-01
const DEC_1_AFTERNOON_WIB = new Date('2026-12-01T07:45:00.000Z'); // 14:45 WIB on 2026-12-01
const DEC_1_LATE_NIGHT_WIB = new Date('2026-12-01T16:59:59.000Z'); // 23:59:59 WIB on 2026-12-01
const DEC_2_MIDNIGHT_WIB = new Date('2026-12-01T17:00:00.000Z'); // 00:00:00 WIB on 2026-12-02

// 1 & 2: EC001 checks in and persists across simulated refresh
runTest('1 & 2. EC001 check-in persists in localStorage across refresh', () => {
  const storage = createMemoryStorage();

  assertEqual(hasCheckedInToday('ec-001', DEC_1_MORNING_WIB, storage), false, 'Before check-in should be false');

  const saved = saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);
  assertEqual(saved.ecId, 'ec-001', 'Saved ecId matches');
  assertEqual(saved.date, '2026-12-01', 'Saved Jakarta date matches');
  assertEqual(saved.checkedInAt, '2026-12-01T01:30:00.000Z', 'Saved ISO timestamp matches');

  // Simulate app reload by reading freshly from serialized JSON in storage
  const rawStored = storage.getItem(CHECKIN_STORAGE_KEY);
  assertEqual(typeof rawStored, 'string', 'Record is serialized into localStorage');

  const reloadedStorage = createMemoryStorage();
  reloadedStorage.setItem(CHECKIN_STORAGE_KEY, rawStored!);

  assertEqual(hasCheckedInToday('ec-001', DEC_1_AFTERNOON_WIB, reloadedStorage), true, 'After refresh still checked in');
  const reloadedRecord = getCheckInRecord('ec-001', '2026-12-01', reloadedStorage);
  assertEqual(reloadedRecord?.checkedInAt, '2026-12-01T01:30:00.000Z', 'Timestamp preserved after refresh');
});

// 3 & 4: Logout/Login and EC isolation (EC001 vs EC002)
runTest('3 & 4. Logout preserves records and EC002 status is independent from EC001', () => {
  const storage = createMemoryStorage();

  saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);

  // Logout does not clear storage; EC002 logs in on same day
  assertEqual(hasCheckedInToday('ec-002', DEC_1_MORNING_WIB, storage), false, 'EC002 should not be checked in yet');

  // EC002 checks in independently
  const ec2Saved = saveCheckInRecord('ec-002', DEC_1_AFTERNOON_WIB, storage);
  assertEqual(ec2Saved.date, '2026-12-01', 'EC002 check-in date is 2026-12-01');
  assertEqual(hasCheckedInToday('ec-002', DEC_1_AFTERNOON_WIB, storage), true, 'EC002 is now checked in');

  // EC001 logs back in and still sees its original morning check-in
  const ec1Restored = getCheckInRecord('ec-001', '2026-12-01', storage);
  assertEqual(ec1Restored?.checkedInAt, '2026-12-01T01:30:00.000Z', 'EC001 original check-in restored after switching accounts');
});

// 5: EC001 cannot check in twice on the same day
runTest('5. Prevents duplicate check-in for same EC on same Jakarta day and preserves original timestamp', () => {
  const storage = createMemoryStorage();

  const first = saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);
  const second = saveCheckInRecord('ec-001', DEC_1_LATE_NIGHT_WIB, storage);

  assertEqual(first.checkedInAt, '2026-12-01T01:30:00.000Z', 'First check-in timestamp stored');
  assertEqual(second.checkedInAt, '2026-12-01T01:30:00.000Z', 'Second check-in on same day does not overwrite timestamp');
  assertEqual(getCheckInHistory('ec-001', storage).length, 1, 'Only 1 record exists for Dec 1');
});

// 6 & 7: Next Jakarta calendar day allows new check-in & preserves history
runTest('6 & 7. Next Jakarta calendar day unlocks new check-in while preserving historical records', () => {
  const storage = createMemoryStorage();

  saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);

  // At 23:59:59 WIB (16:59:59 UTC), it is still Dec 1 in Asia/Jakarta
  assertEqual(getTodayDateString(DEC_1_LATE_NIGHT_WIB), '2026-12-01', '23:59:59 WIB is still Dec 1');
  assertEqual(hasCheckedInToday('ec-001', DEC_1_LATE_NIGHT_WIB, storage), true, 'Still checked in at 23:59:59 WIB');

  // At 00:00:00 WIB (17:00:00 UTC), Jakarta date rolls over to Dec 2
  assertEqual(getTodayDateString(DEC_2_MIDNIGHT_WIB), '2026-12-02', '00:00:00 WIB is Dec 2');
  assertEqual(hasCheckedInToday('ec-001', DEC_2_MIDNIGHT_WIB, storage), false, 'New check-in available on Dec 2 WIB');

  const dec2CheckIn = saveCheckInRecord('ec-001', DEC_2_MIDNIGHT_WIB, storage);
  assertEqual(dec2CheckIn.date, '2026-12-02', 'Dec 2 check-in recorded');

  const history = getCheckInHistory('ec-001', storage);
  assertEqual(history.length, 2, 'Both Dec 1 and Dec 2 records are retained');
  assertEqual(history[0].date, '2026-12-02', 'Newest date appears first');
  assertEqual(history[1].date, '2026-12-01', 'Historical Dec 1 record remains intact');
});

// 8: Check-in time is consistently displayed in WIB regardless of host timezone
runTest('8. Displays check-in time consistently in WIB', () => {
  const storage = createMemoryStorage();
  const saved = saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);
  assertEqual(formatTimeWib(saved.checkedInAt), '08:30 WIB', 'Displays 08:30 WIB consistently');

  const midnightSaved = saveCheckInRecord('ec-001', DEC_2_MIDNIGHT_WIB, storage);
  assertEqual(formatTimeWib(midnightSaved.checkedInAt), '00:00 WIB', 'Displays 00:00 WIB consistently');
});

// 9: Corrupted or invalid localStorage recovery
runTest('9. Handles missing, malformed, or partially corrupted localStorage safely', () => {
  const storage = createMemoryStorage();
  storage.setItem(CHECKIN_STORAGE_KEY, '{not-valid-json');
  assertEqual(getCheckInRecord('ec-001', '2026-12-01', storage), null, 'Malformed JSON returns null safely');
  assertEqual(getCheckInHistory('ec-001', storage).length, 0, 'Malformed JSON history is empty array');

  // Array instead of object map
  storage.setItem(CHECKIN_STORAGE_KEY, '["bad"]');
  assertEqual(hasCheckedInToday('ec-001', DEC_1_MORNING_WIB, storage), false, 'Array payload returns false safely');

  // Partially corrupted map keeps valid records and drops invalid entries
  storage.setItem(
    CHECKIN_STORAGE_KEY,
    JSON.stringify({
      'ec-001::2026-12-01': {
        ecId: 'ec-001',
        date: '2026-12-01',
        checkedInAt: '2026-12-01T01:30:00.000Z',
      },
      'corrupt-entry': {
        ecId: 'ec-001',
        date: 'bad-date',
        checkedInAt: 'not-a-timestamp',
      },
    })
  );

  const history = getCheckInHistory('ec-001', storage);
  assertEqual(history.length, 1, 'Drops corrupted entry while preserving valid record');
  assertEqual(history[0].date, '2026-12-01', 'Valid entry preserved');
});

console.log('All Daily Check-in persistence tests passed.');
