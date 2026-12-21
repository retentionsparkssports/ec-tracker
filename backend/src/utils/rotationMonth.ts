import { getJakartaParts } from "./monthlyPerformance";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Bulan WIB "YYYY-MM" dari satu instan waktu. */
export function getCurrentMonthKeyWib(now: Date): string {
  const parts = getJakartaParts(now);
  return `${parts.year}-${pad(parts.month)}`;
}

/**
 * Waktu WIB sebagai string "YYYY-MM-DD HH:mm:ss" untuk kolom DATETIME.
 * Asumsi: last_password_rotated_at berisi waktu WIB (pool mysql2 memakai +07:00).
 */
export function formatWibDateTime(now: Date): string {
  const shifted = new Date(now.getTime() + WIB_OFFSET_MS);
  return (
    `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ` +
    `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`
  );
}
