import { FollowUpLog, TrialRecord } from '../types/ec';
import { getTodayDateString } from '../utils/dateUtils';
import {
  normalizeIdentityText,
  normalizePhoneNumber,
} from '../utils/leadIdentityUtils';
import { StorageLike } from './checkInStorageService';

export const FOLLOWUP_STORAGE_KEY = 'ec_tracker_whatsapp_followups_v1';

export interface PersistedFollowUpRecord extends FollowUpLog {
  ecId: string;
  trialId: string;
  childName: string;
  parentName: string | null;
  parentWhatsapp: string;
  clickedAt: string; // ISO 8601 timestamp
  clickedDate: string; // YYYY-MM-DD (Asia/Jakarta)
}

export interface SaveFollowUpInput {
  childName: string;
  parentName?: string | null;
  parentWhatsapp: string;
  clickedAt?: Date | string;
}

export type StoredFollowUpMap = Record<string, PersistedFollowUpRecord>;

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

/**
 * Resolves a deterministic, stable identifier for a trial record.
 * Never depends on array index or mutable display order.
 *
 * Priority hierarchy:
 * 1. Permanent database ID (`trial.id`) — primary identity in production
 * 2. Google Sheets source key (`trial._response_key`) — fallback before DB ID exists
 * 3. Temporary composite fallback from EC, normalized phone, child, BU, and trial date
 *    (strictly for legacy prototype compatibility; not intended as a permanent production ID)
 */
export function resolveTrialStableId(
  trial: Pick<
    TrialRecord,
    | 'id'
    | '_response_key'
    | 'ecId'
    | 'childName'
    | 'parentWhatsapp'
    | 'businessUnit'
    | 'trialDate'
  >
): string {
  if (typeof trial.id === 'string' && trial.id.trim().length > 0) {
    return trial.id.trim();
  }

  if (
    typeof trial._response_key === 'string' &&
    trial._response_key.trim().length > 0
  ) {
    return trial._response_key.trim();
  }

  const normEc = trial.ecId.trim();
  const normPhone = normalizePhoneNumber(trial.parentWhatsapp);
  const normChild = normalizeIdentityText(trial.childName);
  const normBu = normalizeIdentityText(trial.businessUnit);
  const normDate = trial.trialDate.trim();

  return `trial:${normEc}:${normPhone}:${normChild}:${normBu}:${normDate}`;
}

export function buildFollowUpKey(ecId: string, trialId: string): string {
  return `${ecId.trim()}::${trialId.trim()}`;
}

function isValidJakartaDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime());
}

function isValidFollowUpRecord(entry: unknown): entry is PersistedFollowUpRecord {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return false;
  }

  const candidate = entry as Record<string, unknown>;
  return (
    typeof candidate.ecId === 'string' &&
    candidate.ecId.trim().length > 0 &&
    typeof candidate.trialId === 'string' &&
    candidate.trialId.trim().length > 0 &&
    typeof candidate.childName === 'string' &&
    typeof candidate.parentWhatsapp === 'string' &&
    isValidIsoTimestamp(candidate.clickedAt) &&
    isValidJakartaDate(candidate.clickedDate)
  );
}

function readAllFollowUps(
  storage: StorageLike | null = getDefaultStorage()
): StoredFollowUpMap {
  if (!storage) return {};

  try {
    const raw = storage.getItem(FOLLOWUP_STORAGE_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    const sanitized: StoredFollowUpMap = {};
    for (const value of Object.values(parsed as Record<string, unknown>)) {
      if (isValidFollowUpRecord(value)) {
        const canonicalKey = buildFollowUpKey(value.ecId, value.trialId);
        sanitized[canonicalKey] = {
          ecId: value.ecId.trim(),
          trialId: value.trialId.trim(),
          childName: value.childName.trim(),
          parentName:
            typeof value.parentName === 'string' && value.parentName.trim()
              ? value.parentName.trim()
              : null,
          parentWhatsapp: value.parentWhatsapp.trim(),
          clickedAt: value.clickedAt,
          clickedDate: value.clickedDate,
        };
      }
    }

    return sanitized;
  } catch {
    return {};
  }
}

function writeAllFollowUps(
  records: StoredFollowUpMap,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;

  try {
    storage.setItem(FOLLOWUP_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write errors (e.g. quota exceeded or private browsing)
  }
}

/**
 * Seeds initial demo follow-up records into localStorage only if the storage key
 * has never been initialized before. Preserves user-modified or cleared data once initialized.
 */
export function seedFollowUpRecordsIfUninitialized(
  initialLogs: FollowUpLog[],
  trials: TrialRecord[],
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;

  try {
    if (storage.getItem(FOLLOWUP_STORAGE_KEY) !== null) {
      return;
    }

    const trialLookup = new Map<string, TrialRecord>();
    for (const trial of trials) {
      trialLookup.set(buildFollowUpKey(trial.ecId, resolveTrialStableId(trial)), trial);
    }

    const initialMap: StoredFollowUpMap = {};
    for (const log of initialLogs) {
      const key = buildFollowUpKey(log.ecId, log.trialId);
      const matchedTrial = trialLookup.get(key);
      const parsedDate = new Date(log.clickedAt);
      const effectiveDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

      initialMap[key] = {
        ecId: log.ecId.trim(),
        trialId: log.trialId.trim(),
        childName: (log.childName ?? matchedTrial?.childName ?? '').trim(),
        parentName: log.parentName ?? matchedTrial?.parentName ?? null,
        parentWhatsapp: normalizePhoneNumber(
          log.parentWhatsapp ?? matchedTrial?.parentWhatsapp ?? ''
        ) || (log.parentWhatsapp ?? matchedTrial?.parentWhatsapp ?? '').trim(),
        clickedAt: effectiveDate.toISOString(),
        clickedDate: getTodayDateString(effectiveDate),
      };
    }

    writeAllFollowUps(initialMap, storage);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Retrieves a persisted WhatsApp follow-up record for a specific EC and trial identifier.
 */
export function getFollowUpRecord(
  ecId: string,
  trialId: string,
  storage: StorageLike | null = getDefaultStorage()
): PersistedFollowUpRecord | null {
  const cleanEcId = ecId.trim();
  const cleanTrialId = trialId.trim();
  if (!cleanEcId || !cleanTrialId) return null;

  const allRecords = readAllFollowUps(storage);
  const key = buildFollowUpKey(cleanEcId, cleanTrialId);
  return allRecords[key] ?? null;
}

/**
 * Saves a WhatsApp follow-up click record in localStorage using (ecId + trialId) as unique key.
 * Preserves the original click timestamp if the same trial has already been clicked by this EC.
 */
export function saveFollowUpRecord(
  ecId: string,
  trialId: string,
  data: SaveFollowUpInput,
  storage: StorageLike | null = getDefaultStorage()
): PersistedFollowUpRecord {
  const cleanEcId = ecId.trim();
  const cleanTrialId = trialId.trim();

  const allRecords = readAllFollowUps(storage);
  const key = buildFollowUpKey(cleanEcId, cleanTrialId);

  const existing = allRecords[key];
  if (existing) {
    return existing;
  }

  const rawDate = data.clickedAt ?? new Date();
  const parsedDate = rawDate instanceof Date ? rawDate : new Date(rawDate);
  const effectiveDate = Number.isNaN(parsedDate.getTime())
    ? new Date()
    : parsedDate;

  const normalizedPhone = normalizePhoneNumber(data.parentWhatsapp);

  const newRecord: PersistedFollowUpRecord = {
    ecId: cleanEcId,
    trialId: cleanTrialId,
    childName: data.childName.trim(),
    parentName:
      typeof data.parentName === 'string' && data.parentName.trim()
        ? data.parentName.trim()
        : null,
    parentWhatsapp: normalizedPhone || data.parentWhatsapp.trim(),
    clickedAt: effectiveDate.toISOString(),
    clickedDate: getTodayDateString(effectiveDate),
  };

  allRecords[key] = newRecord;
  writeAllFollowUps(allRecords, storage);

  return newRecord;
}

/**
 * Removes the WA-opened marker for a specific EC and trial.
 * This restores the follow-up state to Pending and clears its click timestamp.
 */
export function removeFollowUpRecord(
  ecId: string,
  trialId: string,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const cleanEcId = ecId.trim();
  const cleanTrialId = trialId.trim();
  if (!cleanEcId || !cleanTrialId) return false;

  const allRecords = readAllFollowUps(storage);
  const key = buildFollowUpKey(cleanEcId, cleanTrialId);

  if (!allRecords[key]) return false;

  delete allRecords[key];
  writeAllFollowUps(allRecords, storage);
  return true;
}

/**
 * Returns true if the given EC has previously clicked WhatsApp follow-up for this trial.
 */
export function hasFollowUpBeenOpened(
  ecId: string,
  trialId: string,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  return getFollowUpRecord(ecId, trialId, storage) !== null;
}

/**
 * Returns all persisted WhatsApp follow-up records for the given EC, sorted newest click first.
 */
export function getFollowUpHistory(
  ecId: string,
  storage: StorageLike | null = getDefaultStorage()
): PersistedFollowUpRecord[] {
  const cleanEcId = ecId.trim();
  if (!cleanEcId) return [];

  const allRecords = readAllFollowUps(storage);
  return Object.values(allRecords)
    .filter((record) => record.ecId === cleanEcId)
    .sort((a, b) => b.clickedAt.localeCompare(a.clickedAt));
}


/**
 * Removes legacy browser records for one EC only after the backend confirms
 * that the migration request succeeded. Other EC entries remain untouched.
 */
export function clearLegacyFollowUpsForEc(
  ecId: string,
  storage: StorageLike | null = getDefaultStorage()
): void {
  const cleanEcId = ecId.trim();
  if (!cleanEcId) return;

  const allRecords = readAllFollowUps(storage);
  for (const [key, record] of Object.entries(allRecords)) {
    if (record.ecId === cleanEcId) {
      delete allRecords[key];
    }
  }
  writeAllFollowUps(allRecords, storage);
}
