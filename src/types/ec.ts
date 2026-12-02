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
  date: string; // YYYY-MM-DD (Asia/Jakarta)
  checkedInAt: string; // ISO timestamp
}

export const BOOKING_STATUSES = [
  'Booking Tatap Muka',
  'Booking Via Schedule',
  'Booking Via Chat',
  'Rescheduled',
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * Unified lead & booking activity record matching the Sparks EC Visit Sync schema
 * for future Google Sheets -> Supabase synchronization.
 */
export interface LeadActivityRecord {
  _response_key: string;
  ecId: string; // EC identity matching EcProfile.id
  ecCode?: string; // Optional EC code reference (e.g., 'EC001')
  Number: string | null;
  Child: string | null;
  BU: string | null;
  Status: string | null;
  FTS: string | null; // Source date/timestamp for Daily Leads
  TimeStamp: string | null; // Source date/timestamp for Daily Booking
}

export type TrialScheduleStatus = 'Belum Trial' | 'Sudah Trial';
export type AttendanceStatus = 'Hadir' | 'Tidak Hadir' | null;
export type PaymentConversionStatus = 'Paid' | 'Not Paid' | null;

export interface TrialRecord {
  /** Primary permanent record ID from database */
  id: string;
  /** Optional fallback source key from Google Sheets sync when DB id is not yet assigned */
  _response_key?: string | null;
  ecId: string;
  childName: string;
  parentName: string;
  parentWhatsapp: string;
  businessUnit: string;
  centerName: string;
  trialDate: string; // YYYY-MM-DD (Asia/Jakarta)
  trialTime: string; // e.g. '15:30 WIB'
  bookingCreatedDate: string; // YYYY-MM-DD
  isUpcomingQueue: boolean; // True when record appears in Upcoming Trials & Follow-up queue
  trialStatus: TrialScheduleStatus;
  attendance: AttendanceStatus;
  paymentConversion: PaymentConversionStatus;
  noPaidReason: string | null;
}

export interface FollowUpLog {
  trialId: string;
  ecId: string;
  childName?: string;
  parentName?: string | null;
  parentWhatsapp?: string;
  clickedAt: string; // ISO 8601 timestamp
  clickedDate?: string; // YYYY-MM-DD (Asia/Jakarta)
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
