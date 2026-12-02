import { describe, expect, it } from 'vitest';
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

const DEC_1_MORNING_WIB = new Date('2026-12-01T01:30:00.000Z'); // 08:30 WIB on 2026-12-01
const DEC_1_AFTERNOON_WIB = new Date('2026-12-01T07:45:00.000Z'); // 14:45 WIB on 2026-12-01
const DEC_1_LATE_NIGHT_WIB = new Date('2026-12-01T16:59:59.000Z'); // 23:59:59 WIB on 2026-12-01
const DEC_2_MIDNIGHT_WIB = new Date('2026-12-01T17:00:00.000Z'); // 00:00:00 WIB on 2026-12-02

describe('Daily Check-in persistence service', () => {
  it('1 & 2. Persists EC001 check-in in localStorage across simulated refresh', () => {
    const storage = createMemoryStorage();

    expect(hasCheckedInToday('ec-001', DEC_1_MORNING_WIB, storage)).toBe(false);

    const saved = saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);
    expect(saved.ecId).toBe('ec-001');
    expect(saved.date).toBe('2026-12-01');
    expect(saved.checkedInAt).toBe('2026-12-01T01:30:00.000Z');

    const rawStored = storage.getItem(CHECKIN_STORAGE_KEY);
    expect(typeof rawStored).toBe('string');

    const reloadedStorage = createMemoryStorage();
    reloadedStorage.setItem(CHECKIN_STORAGE_KEY, rawStored!);

    expect(hasCheckedInToday('ec-001', DEC_1_AFTERNOON_WIB, reloadedStorage)).toBe(true);
    const reloadedRecord = getCheckInRecord('ec-001', '2026-12-01', reloadedStorage);
    expect(reloadedRecord?.checkedInAt).toBe('2026-12-01T01:30:00.000Z');
  });

  it('3 & 4. Preserves records on logout and isolates EC002 from EC001', () => {
    const storage = createMemoryStorage();

    saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);
    expect(hasCheckedInToday('ec-002', DEC_1_MORNING_WIB, storage)).toBe(false);

    const ec2Saved = saveCheckInRecord('ec-002', DEC_1_AFTERNOON_WIB, storage);
    expect(ec2Saved.date).toBe('2026-12-01');
    expect(hasCheckedInToday('ec-002', DEC_1_AFTERNOON_WIB, storage)).toBe(true);

    const ec1Restored = getCheckInRecord('ec-001', '2026-12-01', storage);
    expect(ec1Restored?.checkedInAt).toBe('2026-12-01T01:30:00.000Z');
  });

  it('5. Prevents duplicate check-in for same EC on same Jakarta day and preserves original timestamp', () => {
    const storage = createMemoryStorage();

    const first = saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);
    const second = saveCheckInRecord('ec-001', DEC_1_LATE_NIGHT_WIB, storage);

    expect(first.checkedInAt).toBe('2026-12-01T01:30:00.000Z');
    expect(second.checkedInAt).toBe('2026-12-01T01:30:00.000Z');
    expect(getCheckInHistory('ec-001', storage)).toHaveLength(1);
  });

  it('6 & 7. Unlocks new check-in on next Jakarta calendar day while preserving historical records', () => {
    const storage = createMemoryStorage();

    saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);

    expect(getTodayDateString(DEC_1_LATE_NIGHT_WIB)).toBe('2026-12-01');
    expect(hasCheckedInToday('ec-001', DEC_1_LATE_NIGHT_WIB, storage)).toBe(true);

    expect(getTodayDateString(DEC_2_MIDNIGHT_WIB)).toBe('2026-12-02');
    expect(hasCheckedInToday('ec-001', DEC_2_MIDNIGHT_WIB, storage)).toBe(false);

    const dec2CheckIn = saveCheckInRecord('ec-001', DEC_2_MIDNIGHT_WIB, storage);
    expect(dec2CheckIn.date).toBe('2026-12-02');

    const history = getCheckInHistory('ec-001', storage);
    expect(history).toHaveLength(2);
    expect(history[0].date).toBe('2026-12-02');
    expect(history[1].date).toBe('2026-12-01');
  });

  it('8. Displays check-in time consistently in WIB', () => {
    const storage = createMemoryStorage();
    const saved = saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, storage);
    expect(formatTimeWib(saved.checkedInAt)).toBe('08:30 WIB');

    const midnightSaved = saveCheckInRecord('ec-001', DEC_2_MIDNIGHT_WIB, storage);
    expect(formatTimeWib(midnightSaved.checkedInAt)).toBe('00:00 WIB');
  });

  it('9. Handles missing, malformed, or partially corrupted localStorage safely', () => {
    const storage = createMemoryStorage();
    storage.setItem(CHECKIN_STORAGE_KEY, '{not-valid-json');
    expect(getCheckInRecord('ec-001', '2026-12-01', storage)).toBeNull();
    expect(getCheckInHistory('ec-001', storage)).toHaveLength(0);

    storage.setItem(CHECKIN_STORAGE_KEY, '["bad"]');
    expect(hasCheckedInToday('ec-001', DEC_1_MORNING_WIB, storage)).toBe(false);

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
    expect(history).toHaveLength(1);
    expect(history[0].date).toBe('2026-12-01');
  });

  it('10. Fails gracefully when storage is unavailable or throws on write', () => {
    expect(getCheckInRecord('ec-001', '2026-12-01', null)).toBeNull();
    expect(hasCheckedInToday('ec-001', DEC_1_MORNING_WIB, null)).toBe(false);

    const throwingStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };

    const record = saveCheckInRecord('ec-001', DEC_1_MORNING_WIB, throwingStorage);
    expect(record.ecId).toBe('ec-001');
    expect(record.date).toBe('2026-12-01');
  });
});
