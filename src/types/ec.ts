export type NavTab = 'home' | 'trials' | 'results' | 'poi';

export interface EcProfile {
  id: string;
  code: string; // e.g., 'EC001'
  name: string;
  email: string;
  region: string;
  primaryCenter: string;
  avatarInitials: string;
}

export interface EcAccountRecord extends EcProfile {
  password: string; // Prototype-only; replaced by Supabase Auth in production
}

export interface DailyCheckIn {
  ecId: string;
  date: string; // YYYY-MM-DD
  checkedInAt: string; // ISO timestamp
}

export interface LeadRecord {
  id: string;
  ecId: string;
  parentName: string;
  childName: string;
  source: 'Instagram Ads' | 'Walk-in' | 'Referral' | 'WhatsApp Center' | 'School Event';
  createdDate: string; // YYYY-MM-DD
}

export type TrialScheduleStatus = 'Belum Trial' | 'Sudah Trial';
export type AttendanceStatus = 'Hadir' | 'Tidak Hadir' | null;
export type PaymentConversionStatus = 'Paid' | 'Not Paid' | null;

export interface TrialRecord {
  id: string;
  ecId: string;
  childName: string;
  parentName: string;
  parentWhatsapp: string;
  businessUnit: string;
  centerName: string;
  trialDate: string; // YYYY-MM-DD
  trialTime: string; // e.g. '15:30 WIB'
  bookingCreatedDate: string; // YYYY-MM-DD (used to compute Daily Booking count)
  isUpcomingQueue: boolean; // True when record appears in Upcoming Trials & Follow-up queue
  trialStatus: TrialScheduleStatus;
  attendance: AttendanceStatus;
  paymentConversion: PaymentConversionStatus;
  noPaidReason: string | null;
}

export interface FollowUpLog {
  trialId: string;
  ecId: string;
  clickedAt: string; // ISO timestamp
}

export type CountdownTone = 'green' | 'yellow' | 'red';

export interface TrialCountdownInfo {
  daysDiff: number;
  label: string; // e.g., 'H-3', 'H-1', 'H', 'H+1'
  tone: CountdownTone;
  statusHint: string;
  isOverdue: boolean;
  isToday: boolean;
  isHMinusOne: boolean;
}

export type TrialFilterOption =
  | 'all'
  | 'h-1'
  | 'today'
  | 'overdue'
  | 'followup-pending'
  | 'followup-done';

export type ResultFilterOption =
  | 'all'
  | 'belum-trial'
  | 'sudah-trial'
  | 'paid'
  | 'not-paid'
  | 'tidak-hadir';

export type KpiTone = 'red' | 'yellow' | 'green';

export interface DailyKpiMetric {
  label: string;
  current: number;
  target: number;
  percentage: number;
  barWidthPercentage: number;
  isTargetReached: boolean;
  tone: KpiTone;
  statusLabel: string;
}

export interface DailyPerformanceSummary {
  leads: DailyKpiMetric;
  bookings: DailyKpiMetric;
  summaryText: string;
  allTargetsReached: boolean;
}
