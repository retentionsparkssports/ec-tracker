import { DailyCheckIn } from '../types/ec';
import { getTodayDateString } from '../utils/dateUtils';

export const CHECKIN_STORAGE_KEY = 'ec_tracker_daily_checkins_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type StoredCheckInMap = Record<string, DailyCheckIn>;

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore security/access errors in restricted contexts
  }
  return null;
}

export function buildCheckInKey(ecId: string, jakartaDate: string): string {
  return `${ecId.trim()}::${jakartaDate.trim()}`;
}

function isValidJakartaDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
}

function isValidCheckInRecord(entry: unknown): entry is DailyCheckIn {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return false;
  }

  const candidate = entry as Record<string, unknown>;
  return (
    typeof candidate.ecId === 'string' &&
    candidate.ecId.trim().length > 0 &&
    isValidJakartaDate(candidate.date) &&
    isValidIsoTimestamp(candidate.checkedInAt)
  );
}

function readAllCheckIns(storage: StorageLike | null = getDefaultStorage()): StoredCheckInMap {
  if (!storage) return {};

  try {
    const raw = storage.getItem(CHECKIN_STORAGE_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    const sanitized: StoredCheckInMap = {};
    for (const value of Object.values(parsed as Record<string, unknown>)) {
      if (isValidCheckInRecord(value)) {
        const canonicalKey = buildCheckInKey(value.ecId, value.date);
        sanitized[canonicalKey] = {
          ecId: value.ecId.trim(),
          date: value.date,
          checkedInAt: value.checkedInAt,
        };
      }
    }

    return sanitized;
  } catch {
    // Corrupted JSON or storage read error: fail safely without breaking UI
    return {};
  }
}

function writeAllCheckIns(
  records: StoredCheckInMap,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;

  try {
    storage.setItem(CHECKIN_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write errors (e.g. quota exceeded or private browsing)
  }
}

/**
 * Retrieves a persisted check-in record for a specific EC ID and Asia/Jakarta calendar date.
 */
export function getCheckInRecord(
  ecId: string,
  jakartaDate: string = getTodayDateString(),
  storage: StorageLike | null = getDefaultStorage()
): DailyCheckIn | null {
  const cleanEcId = ecId.trim();
  if (!cleanEcId || !isValidJakartaDate(jakartaDate)) {
    return null;
  }

  const allRecords = readAllCheckIns(storage);
  const key = buildCheckInKey(cleanEcId, jakartaDate);
  return allRecords[key] ?? null;
}

/**
 * Persists a daily check-in record in localStorage using (ecId + Asia/Jakarta date) as unique key.
 * If the EC has already checked in for that Jakarta date, returns the existing record unchanged
 * so the original check-in timestamp is preserved.
 */
export function saveCheckInRecord(
  ecId: string,
  timestamp: Date | string = new Date(),
  storage: StorageLike | null = getDefaultStorage()
): DailyCheckIn {
  const cleanEcId = ecId.trim();
  const parsedDate =
    timestamp instanceof Date ? timestamp : new Date(timestamp);
  const effectiveDate = Number.isNaN(parsedDate.getTime())
    ? new Date()
    : parsedDate;

  const jakartaDate = getTodayDateString(effectiveDate);
  const allRecords = readAllCheckIns(storage);
  const key = buildCheckInKey(cleanEcId, jakartaDate);

  const existing = allRecords[key];
  if (existing) {
    return existing;
  }

  const newRecord: DailyCheckIn = {
    ecId: cleanEcId,
    date: jakartaDate,
    checkedInAt: effectiveDate.toISOString(),
  };

  allRecords[key] = newRecord;
  writeAllCheckIns(allRecords, storage);

  return newRecord;
}

/**
 * Checks whether the given EC has already checked in for today's Asia/Jakarta calendar date.
 */
export function hasCheckedInToday(
  ecId: string,
  referenceNow: Date = new Date(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const jakartaDate = getTodayDateString(referenceNow);
  return getCheckInRecord(ecId, jakartaDate, storage) !== null;
}

/**
 * Returns all persisted historical check-in records for a specific EC, sorted newest date first.
 */
export function getCheckInHistory(
  ecId: string,
  storage: StorageLike | null = getDefaultStorage()
): DailyCheckIn[] {
  const cleanEcId = ecId.trim();
  if (!cleanEcId) return [];

  const allRecords = readAllCheckIns(storage);
  return Object.values(allRecords)
    .filter((record) => record.ecId === cleanEcId)
    .sort((a, b) => b.date.localeCompare(a.date));
}
