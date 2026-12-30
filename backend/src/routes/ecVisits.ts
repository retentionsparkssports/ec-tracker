import { Router, Request, Response } from "express";
import { RowDataPacket } from "mysql2";
import { db } from "../config/database";
import { authenticateToken } from "../middleware/authenticateToken";
import { resolveLeadIdentityKey } from "../utils/leadIdentity";
import {
  buildMonthlyMetric,
  countMonthlyUnique,
  getJakartaParts,
  getMonthlyRange,
} from "../utils/monthlyPerformance";
import { errorCode } from "../utils/logSafe";
import { getTargetsForMonth } from "../services/kpiTargets";
import type { DbLike } from "../services/dbTypes";

const router = Router();

const pool: DbLike = {
  execute: (sql, params) => db.execute(sql, params as never[]),
};

const BOOKING_STATUSES = new Set([
  "Booking Tatap Muka",
  "Booking Via Chat",
  "Booking Via Tele",
  "Rescheduled",
  "Cancelled",
]);

interface EcAccountRow extends RowDataPacket {
  ec_name: string;
}

interface EcVisitKpiRow extends RowDataPacket {
  Number: string | null;
  Child: string | null;
  BU: string | null;
  Status: string | null;
  _response_key: string;
  FTSDate: string | null;
  TimeStampDate: string | null;
}

interface KpiMetric {
  label: string;
  current: number;
  target: number;
  percentage: number;
  barWidthPercentage: number;
  isTargetReached: boolean;
  tone: "red" | "yellow" | "green";
  statusLabel: string;
}

function getJakartaDateString(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function getNextDateString(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const nextDate = new Date(Date.UTC(year, month - 1, day + 1));

  return [
    nextDate.getUTCFullYear(),
    String(nextDate.getUTCMonth() + 1).padStart(2, "0"),
    String(nextDate.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function buildKpiMetric(
  label: string,
  current: number,
  target: number
): KpiMetric {
  const percentage =
    target > 0 ? Math.round((current / target) * 100) : 0;
  const isTargetReached = current >= target;

  let tone: KpiMetric["tone"] = "red";
  if (isTargetReached) {
    tone = "green";
  } else if (percentage >= 50) {
    tone = "yellow";
  }

  return {
    label,
    current,
    target,
    percentage,
    barWidthPercentage: Math.min(100, Math.max(0, percentage)),
    isTargetReached,
    tone,
    statusLabel: isTargetReached ? "Target Tercapai" : "Belum Tercapai",
  };
}

router.get(
  "/performance",
  authenticateToken,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const ecAccountId = req.ecAccountId;

      if (!ecAccountId) {
        res.status(401).json({
          success: false,
          message: "Identitas akun EC tidak ditemukan.",
        });
        return;
      }

      const requestedDate =
        typeof req.query.date === "string"
          ? req.query.date
          : getJakartaDateString();

      if (!isValidDateString(requestedDate)) {
        res.status(400).json({
          success: false,
          message: "Format tanggal tidak valid. Gunakan YYYY-MM-DD.",
        });
        return;
      }

      const nextDate = getNextDateString(requestedDate);

      // Identitas EC hanya diambil dari akun pada JWT yang sudah diverifikasi.
      const [accountRows] = await db.execute<EcAccountRow[]>(
        `SELECT ec_name
         FROM ec_accounts
         WHERE id = ? AND status = 'active'
         LIMIT 1`,
        [ecAccountId]
      );

      const account = accountRows[0];

      if (!account) {
        res.status(403).json({
          success: false,
          message: "Akun EC tidak aktif atau tidak ditemukan.",
        });
        return;
      }

      // Ambil hanya record milik EC yang sedang login dan relevan dengan tanggal.
      const [visitRows] = await db.execute<EcVisitKpiRow[]>(
        `SELECT
           \`Number\`,
           \`Child\`,
           \`BU\`,
           \`Status\`,
           \`_response_key\`,
           DATE_FORMAT(\`FTS\`, '%Y-%m-%d') AS FTSDate,
           DATE_FORMAT(\`TimeStamp\`, '%Y-%m-%d') AS TimeStampDate
         FROM ec_visits
         WHERE is_active = 1
           AND \`EC\` = ?
           AND (
             (\`FTS\` >= ? AND \`FTS\` < ?)
             OR
             (\`TimeStamp\` >= ? AND \`TimeStamp\` < ?)
           )`,
        [
          account.ec_name,
          requestedDate,
          nextDate,
          requestedDate,
          nextDate,
        ]
      );

      const uniqueLeadIdentities = new Set<string>();
      const uniqueBookingIdentities = new Set<string>();

      for (const record of visitRows) {
        const identityKey = resolveLeadIdentityKey(record);
        const status = (record.Status ?? "").trim();

        // Semua status dihitung sebagai Leads berdasarkan tanggal FTS.
        if (record.FTSDate === requestedDate) {
        uniqueLeadIdentities.add(identityKey);
        }

        // Semua status Booking yang disepakati, termasuk Cancelled, dihitung.
        if (
          BOOKING_STATUSES.has(status) &&
          record.TimeStampDate === requestedDate
        ) {
          uniqueBookingIdentities.add(identityKey);
        }
      }

      const leadsCount = uniqueLeadIdentities.size;
      const bookingsCount = uniqueBookingIdentities.size;

      // Target harian mengikuti bulan dari tanggal yang diminta.
      const targets = await getTargetsForMonth(pool, requestedDate.slice(0, 7));

      const leads = buildKpiMetric(
        "Daily Leads",
        leadsCount,
        targets.dailyLeads
      );

      const bookings = buildKpiMetric(
        "Daily Booking",
        bookingsCount,
        targets.dailyBookings
      );

      const remainingLeads = Math.max(0, targets.dailyLeads - leadsCount);
      const remainingBookings = Math.max(
        0,
        targets.dailyBookings - bookingsCount
      );
      const allTargetsReached =
        leads.isTargetReached && bookings.isTargetReached;

      let summaryText: string;

      if (allTargetsReached) {
        summaryText =
          "Seluruh target leads dan booking hari ini telah tercapai.";
      } else if (remainingLeads > 0 && remainingBookings > 0) {
        summaryText = `Butuh ${remainingLeads} leads dan ${remainingBookings} booking lagi untuk mencapai target harian.`;
      } else if (remainingLeads > 0) {
        summaryText = `Target booking tercapai. Kurang ${remainingLeads} leads lagi untuk target penuh.`;
      } else {
        summaryText = `Target leads tercapai. Kurang ${remainingBookings} booking lagi untuk target penuh.`;
      }

      res.json({
        success: true,
        data: {
          date: requestedDate,
          leads,
          bookings,
          summaryText,
          allTargetsReached,
        },
      });
    } catch (error) {
      console.error("Failed to fetch EC performance:", errorCode(error));

      res.status(500).json({
        success: false,
        message: "Gagal mengambil data performa EC.",
      });
    }
  }
);

// KPI bulanan: endpoint terpisah, query terpisah. KPI harian di atas tidak diubah.
router.get(
  "/performance/monthly",
  authenticateToken,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const ecAccountId = req.ecAccountId;

      if (!ecAccountId) {
        res.status(401).json({
          success: false,
          message: "Identitas akun EC tidak ditemukan.",
        });
        return;
      }

      // "Hari ini" selalu dari jam server dalam WIB, bukan dari klien.
      const range = getMonthlyRange(getJakartaParts(new Date()));

      const [accountRows] = await db.execute<EcAccountRow[]>(
        `SELECT ec_name
         FROM ec_accounts
         WHERE id = ? AND status = 'active'
         LIMIT 1`,
        [ecAccountId]
      );

      const account = accountRows[0];

      if (!account) {
        res.status(403).json({
          success: false,
          message: "Akun EC tidak aktif atau tidak ditemukan.",
        });
        return;
      }

      // Hanya baris aktif milik EC yang login. Dedup dilakukan di aplikasi
      // atas seluruh bulan (bukan per hari).
      const [visitRows] = await db.execute<EcVisitKpiRow[]>(
        `SELECT
           \`Number\`,
           \`Child\`,
           \`BU\`,
           \`Status\`,
           \`_response_key\`,
           DATE_FORMAT(\`FTS\`, '%Y-%m-%d') AS FTSDate,
           DATE_FORMAT(\`TimeStamp\`, '%Y-%m-%d') AS TimeStampDate
         FROM ec_visits
         WHERE is_active = 1
           AND \`EC\` = ?
           AND (
             (\`FTS\` >= ? AND \`FTS\` < ?)
             OR
             (\`TimeStamp\` >= ? AND \`TimeStamp\` < ?)
           )`,
        [account.ec_name, range.start, range.nextStart, range.start, range.nextStart]
      );

      const counts = countMonthlyUnique(
        visitRows,
        range.monthKey,
        resolveLeadIdentityKey,
        BOOKING_STATUSES
      );

      const targets = await getTargetsForMonth(pool, range.monthKey);

      res.json({
        success: true,
        data: {
          targetSource: targets.source,
          month: range.monthKey,
          daysInMonth: range.daysInMonth,
          workingDaysFullMonth: range.workingDaysFullMonth,
          workingDaysToDate: range.workingDaysToDate,
          leads: buildMonthlyMetric(
            "Monthly Leads",
            counts.leads,
            targets.dailyLeads,
            targets.monthlyLeads,
            range
          ),
          bookings: buildMonthlyMetric(
            "Monthly Booking",
            counts.bookings,
            targets.dailyBookings,
            targets.monthlyBookings,
            range
          ),
        },
      });
    } catch (error) {
      console.error("Failed to fetch EC monthly performance:", errorCode(error));

      res.status(500).json({
        success: false,
        message: "Gagal mengambil data performa bulanan EC.",
      });
    }
  }
);

export default router;
