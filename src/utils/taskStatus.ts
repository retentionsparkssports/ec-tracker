import { LeadClick, LeadClickType, TaskClick, TaskTrial, TaskType } from '../types/ec';
import { daysBetween } from './dateUtils';

/** Nilai kolom WAConfirm yang dianggap selesai (dibandingkan setelah trim dan huruf kecil). */
export const WA_CONFIRM_DONE_VALUES = ['sudah'];

const H3_MIN_BOOKING_GAP_DAYS = 7;
const H1_MIN_BOOKING_GAP_DAYS = 1;

/** locked = abu, todo = merah, done = hijau, missed = Terlewat. */
export type TaskState = 'locked' | 'todo' | 'done' | 'missed';

/** Jenis tombol di kartu: tombol Booking atau tombol FU Leads. */
export type ButtonType = TaskType | LeadClickType;

export interface TaskButton {
  type: ButtonType;
  state: TaskState;
  /** Catatan klik yang masih berlaku; null jika belum diklik atau sudah di-reset. */
  click: TaskClick | LeadClick | null;
  /** Hanya Leads: false bila jendela tombol sudah lewat (klik tidak bisa dibatalkan). */
  canUndo?: boolean;
}

export interface TaskCardData {
  trial: TaskTrial;
  daysUntil: number; // ClassDate - hari ini
  buttons: TaskButton[]; // kosong untuk Cancelled
}

export interface TaskSummary {
  taskCount: number; // jumlah tombol merah
  cardCount: number; // jumlah kartu yang punya tombol merah
}

/** Rentang hari (ClassDate - hari ini) saat tombol merah; di atasnya abu, di bawahnya Terlewat. */
export const TODO_WINDOW: Record<TaskType, { from: number; to: number }> = {
  wa_confirm: { from: Infinity, to: 0 },
  book_confirm: { from: Infinity, to: 0 },
  h3_reminder: { from: 3, to: 0 },
  // Hari H tanpa klik H-1: H-1 menjadi Terlewat dan tombol Hari H Reminder menggantikannya.
  h1_reminder: { from: 1, to: 1 },
  h0_reminder: { from: 0, to: 0 },
  // Tidak ditampilkan di Tugas lagi; rentang ini dipakai tombol FU di halaman Hasil (H+1 sampai H+13).
  fu_after_trial: { from: -1, to: -13 },
};

function getVisibleTypes(trial: TaskTrial): TaskType[] {
  // Tanpa tanggal booking, jarak tidak diketahui (NaN) sehingga H-3 dan H-1 tidak muncul.
  const bookingGap = trial.bookingDate
    ? daysBetween(trial.bookingDate, trial.trialDate)
    : NaN;

  const types: TaskType[] = ['wa_confirm', 'book_confirm'];
  if (bookingGap >= H3_MIN_BOOKING_GAP_DAYS) types.push('h3_reminder');
  if (bookingGap >= H1_MIN_BOOKING_GAP_DAYS) types.push('h1_reminder');
  return types;
}

/** Klik pengingat hanya berlaku untuk jadwal saat diklik; Book Confirm tidak di-reset. */
export function findValidClick(trial: TaskTrial, type: TaskType): TaskClick | null {
  return (
    trial.clicks.find(
      (click) =>
        click.taskType === type &&
        (type === 'book_confirm' || click.classDate === trial.trialDate)
    ) ?? null
  );
}

export function getTaskButtons(trial: TaskTrial, todayStr: string): TaskButton[] {
  if (trial.isCancelled) return [];

  const daysUntil = daysBetween(todayStr, trial.trialDate);

  const visibleTypes = getVisibleTypes(trial);
  // Hari H Reminder hanya pada Hari H, bila tombol H-1 tersedia tetapi tidak pernah diklik.
  if (
    daysUntil === 0 &&
    visibleTypes.includes('h1_reminder') &&
    findValidClick(trial, 'h1_reminder') === null
  ) {
    visibleTypes.push('h0_reminder');
  }

  return visibleTypes.map((type) => {
    const click = findValidClick(trial, type);
    const isDone =
      type === 'wa_confirm'
        ? WA_CONFIRM_DONE_VALUES.includes((trial.waConfirm ?? '').trim().toLowerCase())
        : click !== null;
    const { from, to } = TODO_WINDOW[type];

    let state: TaskState = 'todo';
    if (isDone) state = 'done';
    else if (daysUntil > from) state = 'locked';
    else if (daysUntil < to) state = 'missed';

    return { type, state, click };
  });
}

function hasTodo(card: TaskCardData): boolean {
  return card.buttons.some((button) => button.state === 'todo');
}

/** Urutan: bertombol merah, tanpa tombol merah, Cancelled; lalu ClassDate terdekat dengan hari ini. */
export function buildTaskCards(trials: TaskTrial[], todayStr: string): TaskCardData[] {
  const rank = (card: TaskCardData) =>
    card.trial.isCancelled ? 2 : hasTodo(card) ? 0 : 1;

  return trials
    .map((trial) => ({
      trial,
      daysUntil: daysBetween(todayStr, trial.trialDate),
      buttons: getTaskButtons(trial, todayStr),
    }))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Math.abs(a.daysUntil) - Math.abs(b.daysUntil) ||
        b.daysUntil - a.daysUntil || // jarak sama: yang akan datang dulu
        (a.trial.trialTime ?? '').localeCompare(b.trial.trialTime ?? '')
    );
}

/** Kartu H+1 atau lebih, dan kartu Tidak Hadir, sudah masuk Hasil, jadi tidak ditampilkan di Tugas. Cancelled hanya mengikuti tanggal. */
export function filterActiveTaskCards(cards: TaskCardData[]): TaskCardData[] {
  return cards.filter(
    (card) => card.daysUntil >= 0 && card.trial.attendance !== 'Tidak Hadir'
  );
}

export function summarizeTasks(cards: TaskCardData[]): TaskSummary {
  return {
    taskCount: cards.reduce(
      (sum, card) =>
        sum + card.buttons.filter((button) => button.state === 'todo').length,
      0
    ),
    cardCount: cards.filter(hasTodo).length,
  };
}

export function formatTaskSummary({ taskCount, cardCount }: TaskSummary): string {
  return `${taskCount} tugas di ${cardCount} kartu`;
}

/** H-3, Hari Ini, H+2 */
export function formatDayLabel(daysUntil: number): string {
  if (daysUntil === 0) return 'Hari Ini';
  return daysUntil > 0 ? `H-${daysUntil}` : `H+${-daysUntil}`;
}
