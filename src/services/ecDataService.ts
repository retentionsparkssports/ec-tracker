import {
  DailyCheckIn,
  FollowUpLog,
  LeadActivityRecord,
  TrialRecord,
} from '../types/ec';
import { calculateTrialCountdown, getTodayDateString } from '../utils/dateUtils';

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

/**
 * Sorts trials so H (Today) and H-1 appear at the top,
 * followed by Overdue (H+1, H+2...) and future trials (H-2, H-3...).
 */
export function sortUpcomingTrials(
  trials: TrialRecord[],
  referenceDateStr: string = getTodayDateString()
): TrialRecord[] {
  const getPriorityRank = (daysDiff: number): number => {
    if (daysDiff === 0) return 0; // Today (H)
    if (daysDiff === 1) return 1; // H-1
    if (daysDiff < 0) return 2; // Overdue (H+1, H+2...)
    return 3; // H-2, H-3, ...
  };

  return [...trials].sort((a, b) => {
    const cA = calculateTrialCountdown(a.trialDate, referenceDateStr);
    const cB = calculateTrialCountdown(b.trialDate, referenceDateStr);

    const rankA = getPriorityRank(cA.daysDiff);
    const rankB = getPriorityRank(cB.daysDiff);

    if (rankA !== rankB) {
      return rankA - rankB;
    }

    // Within overdue, show most recently overdue first (-1 before -2)
    if (cA.daysDiff < 0 && cB.daysDiff < 0) {
      return cB.daysDiff - cA.daysDiff;
    }

    // Within future (>=2), show nearest date first (2 before 3)
    if (cA.daysDiff !== cB.daysDiff) {
      return cA.daysDiff - cB.daysDiff;
    }

    return a.trialTime.localeCompare(b.trialTime);
  });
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
