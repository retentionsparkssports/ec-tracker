import type { DbLike } from "./dbTypes";
import { countWorkingDays, getDaysInMonth } from "../utils/monthlyPerformance";

/** Cadangan bila bulan belum punya baris di kpi_targets. */
export const FALLBACK_DAILY_LEADS_TARGET = 15;
export const FALLBACK_DAILY_BOOKINGS_TARGET = 2;

export interface KpiTargets {
  dailyLeads: number;
  dailyBookings: number;
  monthlyLeads: number;
  monthlyBookings: number;
  source: "sheet" | "fallback";
}

/** Cadangan: harian 15 dan 2; bulanan = harian x hari kerja (Selasa-Minggu) bulan itu. */
export function getFallbackTargets(month: string): KpiTargets {
  const [year, monthNumber] = month.split("-").map(Number);
  const workingDays = countWorkingDays(year, monthNumber, getDaysInMonth(year, monthNumber));
  return {
    dailyLeads: FALLBACK_DAILY_LEADS_TARGET,
    dailyBookings: FALLBACK_DAILY_BOOKINGS_TARGET,
    monthlyLeads: FALLBACK_DAILY_LEADS_TARGET * workingDays,
    monthlyBookings: FALLBACK_DAILY_BOOKINGS_TARGET * workingDays,
    source: "fallback",
  };
}

interface TargetRow {
  daily_leads: number | string;
  daily_bookings: number | string;
  monthly_leads: number | string;
  monthly_bookings: number | string;
}

/**
 * Target untuk satu bulan ("YYYY-MM"). Memakai tabel kpi_targets; bila baris bulan itu
 * tidak ada, atau tabelnya belum dibuat (migrasi 014 belum dijalankan), memakai cadangan.
 */
export async function getTargetsForMonth(db: DbLike, month: string): Promise<KpiTargets> {
  let rows: TargetRow[];
  try {
    const [result] = await db.execute(
      `SELECT daily_leads, daily_bookings, monthly_leads, monthly_bookings
       FROM kpi_targets
       WHERE \`month\` = ?
       LIMIT 1`,
      [month]
    );
    rows = result as TargetRow[];
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === "ER_NO_SUCH_TABLE") {
      return getFallbackTargets(month);
    }
    throw error;
  }

  const row = rows[0];
  if (!row) return getFallbackTargets(month);

  return {
    dailyLeads: Number(row.daily_leads),
    dailyBookings: Number(row.daily_bookings),
    monthlyLeads: Number(row.monthly_leads),
    monthlyBookings: Number(row.monthly_bookings),
    source: "sheet",
  };
}
