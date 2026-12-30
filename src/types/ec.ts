export type NavTab = 'home' | 'tasks' | 'results' | 'poi';

export interface EcProfile {
  id: string;
  username: string;
  name: string;
}

export interface DailyCheckIn {
  ecId: string;
  date: string; // YYYY-MM-DD (Asia/Jakarta)
  checkedInAt: string; // ISO timestamp
}

export const BOOKING_STATUSES = [
  'Booking Tatap Muka',
  'Booking Via Chat',
  'Booking Via Tele',
  'Rescheduled',
  'Cancelled',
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
export type AttendanceStatus = 'Hadir' | 'Tidak Hadir' | 'Menunggu Trial' | null;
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

/** Tombol Booking yang kliknya disimpan di MySQL (ENUM ec_task_clicks.task_type). */
export type BookingClickType =
  | 'book_confirm'
  | 'h3_reminder'
  | 'h1_reminder'
  | 'h0_reminder'
  | 'fu_after_trial';

/** Tombol FU Tugas Leads: H+1, H+3, H+5 dihitung dari tanggal FTS. */
export type LeadClickType = 'leads_fu_h1' | 'leads_fu_h3' | 'leads_fu_h5';

/** Semua nilai ENUM ec_task_clicks.task_type. */
export type TaskClickType = BookingClickType | LeadClickType;

/** WA Confirm tidak disimpan: statusnya hanya dari sheet. */
export type TaskType = 'wa_confirm' | BookingClickType;

export interface TaskClick {
  taskType: BookingClickType;
  classDate: string; // ClassDate saat diklik, YYYY-MM-DD
  clickedDate: string; // YYYY-MM-DD (Asia/Jakarta)
}

/** Satu booking dari GET /api/tasks. */
export interface TaskTrial {
  id: string; // _response_key
  ecId: string;
  childName: string; // kosong jika tidak ada di sheet
  parentName: string;
  parentWhatsapp: string;
  businessUnit: string;
  centerName: string;
  trialDate: string; // YYYY-MM-DD
  trialTime: string | null; // HH:mm
  attendance: AttendanceStatus;
  waConfirm: string | null;
  nbd: string | null;
  timeStamp: string | null;
  bookingDate: string | null; // NBD, atau TimeStamp jika NBD kosong
  isCancelled: boolean;
  clicks: TaskClick[];
}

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

export interface MonthlyKpiMetric {
  label: string;
  current: number;
  targetFullMonth: number;
  targetToDate: number;
  percentage: number; // terhadap target sampai hari ini
  percentageOfFullMonth: number;
  barWidthPercentage: number;
  isTargetReached: boolean;
  tone: KpiTone; // mengikuti target sampai hari ini
  statusLabel: string;
}

export interface MonthlyPerformanceSummary {
  /** 'sheet' = dari tabel target; 'fallback' = angka cadangan backend. */
  targetSource?: 'sheet' | 'fallback';
  month: string; // YYYY-MM
  workingDaysFullMonth: number;
  workingDaysToDate: number;
  leads: MonthlyKpiMetric;
  bookings: MonthlyKpiMetric;
}

/** Klik tombol Leads. Tanpa classDate: Leads tidak punya jadwal trial. */
export interface LeadClick {
  taskType: LeadClickType;
  clickedDate: string; // YYYY-MM-DD (Asia/Jakarta)
}

/** Satu Leads dari GET /api/tasks/leads. */
export interface LeadTask {
  id: string; // _response_key
  parentName: string;
  parentWhatsapp: string;
  childName: string; // kosong jika tidak ada
  dob: string | null; // YYYY-MM-DD
  fts: string; // 'YYYY-MM-DD HH:mm:ss' (WIB)
  ftsDate: string; // YYYY-MM-DD (WIB)
  notes: string;
  sparks: string; // BU, mis. "Swim"
  center: string;
  clicks: LeadClick[];
}
