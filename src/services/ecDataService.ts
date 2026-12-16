import {
  DailyCheckIn,
  FollowUpLog,
  LeadActivityRecord,
  TrialRecord,
} from '../types/ec';
import { getTodayDateString } from '../utils/dateUtils';

/**
 * Filters records by EC ID (mirrors future Supabase RLS policy `ec_id = auth.uid()`).
 */
export function filterLeadActivitiesByEc(
  records: LeadActivityRecord[],
  ecId: string
): LeadActivityRecord[] {
  return records.filter((record) => record.ecId === ecId);
}

export function filterTrialsByEc(trials: TrialRecord[], ecId: string): TrialRecord[] {
  return trials.filter((trial) => trial.ecId === ecId);
}

export function getUpcomingTrialsForEc(trials: TrialRecord[], ecId: string): TrialRecord[] {
  return filterTrialsByEc(trials, ecId).filter((trial) => trial.isUpcomingQueue);
}

export function getCompletedTrials(trials: TrialRecord[]): TrialRecord[] {
  return trials.filter(
    (trial) =>
      trial.attendance === 'Hadir' ||
      trial.attendance === 'Tidak Hadir' ||
      trial.attendance === 'Belum Hadir'
  );
}

export function getTodayCheckInForEc(
  checkIns: DailyCheckIn[],
  ecId: string,
  dateStr: string = getTodayDateString()
): DailyCheckIn | null {
  return (
    checkIns.find((entry) => entry.ecId === ecId && entry.date === dateStr) ?? null
  );
}

export function createDailyCheckIn(
  checkIns: DailyCheckIn[],
  ecId: string,
  now: Date = new Date()
): DailyCheckIn[] {
  const today = getTodayDateString(now);
  const existing = getTodayCheckInForEc(checkIns, ecId, today);
  if (existing) {
    return checkIns;
  }

  return [
    ...checkIns,
    {
      ecId,
      date: today,
      checkedInAt: now.toISOString(),
    },
  ];
}

export function getFollowUpLogForTrial(
  logs: FollowUpLog[],
  trialId: string,
  ecId: string
): FollowUpLog | null {
  return logs.find((log) => log.trialId === trialId && log.ecId === ecId) ?? null;
}

export function recordFollowUpClick(
  logs: FollowUpLog[],
  trialId: string,
  ecId: string,
  now: Date = new Date()
): FollowUpLog[] {
  const timestamp = now.toISOString();
  const exists = logs.some((log) => log.trialId === trialId && log.ecId === ecId);

  if (exists) {
    return logs.map((log) =>
      log.trialId === trialId && log.ecId === ecId
        ? { ...log, clickedAt: timestamp }
        : log
    );
  }

  return [
    ...logs,
    {
      trialId,
      ecId,
      clickedAt: timestamp,
    },
  ];
}
