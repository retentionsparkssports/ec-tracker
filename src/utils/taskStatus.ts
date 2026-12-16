import { TaskClick, TaskTrial, TaskType } from '../types/ec';
import { daysBetween } from './dateUtils';

/** Nilai kolom WAConfirm yang dianggap selesai (dibandingkan setelah trim dan huruf kecil). */
export const WA_CONFIRM_DONE_VALUES = ['sudah'];

const H3_MIN_BOOKING_GAP_DAYS = 7;
const H1_MIN_BOOKING_GAP_DAYS = 1;

/** locked = abu, todo = merah, done = hijau, missed = Terlewat. */
export type TaskState = 'locked' | 'todo' | 'done' | 'missed';

export interface TaskButton {
  type: TaskType;
  state: TaskState;
  /** Catatan klik yang masih berlaku; null jika belum diklik atau sudah di-reset. */
  click: TaskClick | null;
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
const TODO_WINDOW: Record<TaskType, { from: number; to: number }> = {
  wa_confirm: { from: Infinity, to: 0 },
  book_confirm: { from: Infinity, to: 0 },
  h3_reminder: { from: 3, to: 0 },
  h1_reminder: { from: 1, to: 0 },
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
  types.push('fu_after_trial');
  return types;
}

/** Klik pengingat hanya berlaku untuk jadwal saat diklik; Book Confirm tidak di-reset. */
function findValidClick(trial: TaskTrial, type: TaskType): TaskClick | null {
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

  return getVisibleTypes(trial).map((type) => {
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

/** H-3, H-0, H+2 */
export function formatDayLabel(daysUntil: number): string {
  return daysUntil >= 0 ? `H-${daysUntil}` : `H+${-daysUntil}`;
}
