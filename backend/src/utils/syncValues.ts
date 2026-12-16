import { isValidCalendarDate } from "./trialAttendance";

// Batas atas kolom INT MySQL. Nilai di atasnya membuat INSERT staging gagal.
const MYSQL_INT_MAX = 2_147_483_647;

/**
 * TTA hanya boleh bilangan bulat >= 0 (number, atau string digit seperti "7").
 * Nilai lain menjadi NULL supaya satu baris buruk tidak menolak seluruh batch.
 */
export function normalizeTta(value: unknown): number | null {
  let parsed: number;

  if (typeof value === "number") {
    parsed = value;
  } else if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    parsed = Number(value.trim());
  } else {
    return null;
  }

  return Number.isInteger(parsed) && parsed >= 0 && parsed <= MYSQL_INT_MAX
    ? parsed
    : null;
}

/**
 * NBD hanya diterima sebagai YYYY-MM-DD dengan jam opsional (HH:mm atau HH:mm:ss)
 * dan harus tanggal kalender nyata. Nilai lain menjadi NULL: format lain bisa
 * menggagalkan batch, atau tersimpan sebagai tanggal yang salah tanpa error
 * (MySQL membaca "11/10/12" sebagai 2011-10-12).
 */
export function normalizeNbd(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  const match =
    /^(\d{4}-\d{2}-\d{2})(?:[ T]([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/.exec(trimmed);

  return match && isValidCalendarDate(match[1]) ? trimmed : null;
}

/** Jumlah NBD yang terisi di sumber tetapi akan disimpan sebagai NULL. */
export function countRejectedNbd(records: Record<string, unknown>[]): number {
  return records.filter(
    ({ NBD }) =>
      NBD !== undefined && NBD !== null && NBD !== "" && normalizeNbd(NBD) === null
  ).length;
}
