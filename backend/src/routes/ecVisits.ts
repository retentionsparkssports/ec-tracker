import { Router, Request, Response } from "express";
import { RowDataPacket } from "mysql2";
import { db } from "../config/database";
import { authenticateToken } from "../middleware/authenticateToken";

const router = Router();

const DAILY_LEADS_TARGET = 15;
const DAILY_BOOKINGS_TARGET = 2;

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

function normalizePhoneNumber(rawPhone: string | null): string {
  if (!rawPhone) return "";

  const digitsOnly = rawPhone.trim().replace(/\D/g, "");
  if (!digitsOnly) return "";

  if (digitsOnly.startsWith("62")) return digitsOnly;
  if (digitsOnly.startsWith("0")) return `62${digitsOnly.slice(1)}`;
  if (digitsOnly.startsWith("8")) return `62${digitsOnly}`;

  return digitsOnly;
}

function normalizeIdentityText(rawText: string | null): string {
  if (!rawText) return "";
  return rawText.trim().replace(/\s+/g, " ").toLowerCase();
}

function resolveLeadIdentityKey(record: EcVisitKpiRow): string {
  const number = normalizePhoneNumber(record.Number);
  const child = normalizeIdentityText(record.Child);
  const bu = normalizeIdentityText(record.BU);
  const responseKey = (record._response_key ?? "").trim();

  if (number && child && bu) {
    return JSON.stringify(["ncb", number, child, bu]);
  }

  if (number && !child && bu) {
    return JSON.stringify(["nb", number, bu]);
  }

  if (responseKey) {
    return JSON.stringify(["rk", responseKey]);
  }

  return JSON.stringify(["incomplete", number, child, bu]);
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

      const leads = buildKpiMetric(
        "Daily Leads",
        leadsCount,
        DAILY_LEADS_TARGET
      );

      const bookings = buildKpiMetric(
        "Daily Booking",
        bookingsCount,
        DAILY_BOOKINGS_TARGET
      );

      const remainingLeads = Math.max(0, DAILY_LEADS_TARGET - leadsCount);
      const remainingBookings = Math.max(
        0,
        DAILY_BOOKINGS_TARGET - bookingsCount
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
      console.error("Failed to fetch EC performance:", error);

      res.status(500).json({
        success: false,
        message: "Gagal mengambil data performa EC.",
      });
    }
  }
);

export default router;
