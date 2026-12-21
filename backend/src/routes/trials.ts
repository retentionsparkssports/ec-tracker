import { Router, Request, Response } from "express";
import { RowDataPacket } from "mysql2";
import { db } from "../config/database";
import { authenticateToken } from "../middleware/authenticateToken";
import {
  getTodayJakartaDate,
  isUpcomingQueue,
  normalizeAttendance,
} from "../utils/trialAttendance";
import { errorCode } from "../utils/logSafe";

const router = Router();

interface EcAccountRow extends RowDataPacket {
  ec_name: string;
}

interface TrialRow extends RowDataPacket {
  _response_key: string;
  EC: string | null;
  Parent: string | null;
  Number: string | null;
  Child: string | null;
  BU: string | null;
  Location: string | null;
  Center: string | null;
  ClassDateFormatted: string | null;
  ClassTimeFormatted: string | null;
  TimeStampDate: string | null;
  is_show_up: string | number | boolean | null;
  is_paid: string | number | null;
  no_paid_reason: string | null;
  Status: string | null;
  is_cancelled: string | number | null;
}

function cleanText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function normalizePayment(value: string | number | null): "Paid" | "Not Paid" | null {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (["sudah", "paid", "1", "true", "yes", "ya"].includes(normalized)) return "Paid";
  if (["belum", "not paid", "not_paid", "0", "false", "no", "tidak"].includes(normalized)) return "Not Paid";
  return null;
}

function normalizeTime(value: string | null): string {
  const raw = cleanText(value);
  if (!raw) return "-";
  return raw.slice(0, 5);
}

router.get("/", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const ecAccountId = req.ecAccountId;
    if (!ecAccountId) {
      res.status(401).json({ success: false, message: "Identitas akun EC tidak ditemukan." });
      return;
    }

    const [accountRows] = await db.execute<EcAccountRow[]>(
      `SELECT ec_name FROM ec_accounts WHERE id = ? AND status = 'active' LIMIT 1`,
      [ecAccountId]
    );
    const account = accountRows[0];
    if (!account) {
      res.status(403).json({ success: false, message: "Akun EC tidak aktif atau tidak ditemukan." });
      return;
    }

    // Only records with a scheduled ClassDate are trial candidates.
    // Ownership is always derived from the verified JWT account, never from query params.
    const [rows] = await db.execute<TrialRow[]>(
      `SELECT
         \`_response_key\`, \`EC\`, \`Parent\`, \`Number\`, \`Child\`, \`BU\`,
         \`Location\`, \`Center\`,
         DATE_FORMAT(\`ClassDate\`, '%Y-%m-%d') AS ClassDateFormatted,
         TIME_FORMAT(\`ClassTime\`, '%H:%i') AS ClassTimeFormatted,
         DATE_FORMAT(\`TimeStamp\`, '%Y-%m-%d') AS TimeStampDate,
         \`is_show_up\`, \`is_paid\`, \`no_paid_reason\`, \`Status\`, \`is_cancelled\`
       FROM ec_visits
       WHERE is_active = 1
         AND \`EC\` = ?
         AND \`ClassDate\` IS NOT NULL
         AND CAST(\`ClassDate\` AS CHAR) <> ''
         AND COALESCE(CAST(\`is_cancelled\` AS UNSIGNED), 0) <> 1
         AND COALESCE(TRIM(\`Status\`), '') <> 'Cancelled'
       ORDER BY \`ClassDate\` DESC, \`ClassTime\` DESC, \`_response_key\` DESC`,
      [account.ec_name]
    );

    const today = getTodayJakartaDate();
    const data = rows.map((row) => {
      const trialDate = cleanText(row.ClassDateFormatted);
      const attendance = normalizeAttendance(row.is_show_up, trialDate, today);
      const paymentConversion = normalizePayment(row.is_paid);
      const id = cleanText(row._response_key);
      return {
        id,
        _response_key: id,
        ecId: ecAccountId,
        childName: cleanText(row.Child) || "(Nama anak tidak tersedia)",
        parentName: cleanText(row.Parent) || "-",
        parentWhatsapp: cleanText(row.Number),
        businessUnit: cleanText(row.BU) || "-",
        centerName: cleanText(row.Center) || cleanText(row.Location) || "-",
        trialDate,
        trialTime: normalizeTime(row.ClassTimeFormatted),
        bookingCreatedDate: cleanText(row.TimeStampDate),
        isUpcomingQueue: isUpcomingQueue(
          attendance,
          trialDate,
          today,
          row.is_show_up
        ),
        trialStatus:
          attendance === "Hadir" || attendance === "Tidak Hadir"
            ? "Sudah Trial" as const
            : "Belum Trial" as const,
        attendance,
        paymentConversion,
        noPaidReason: row.no_paid_reason,
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error("Failed to fetch EC trials:", errorCode(error));
    res.status(500).json({ success: false, message: "Gagal mengambil data trial dari database." });
  }
});

export default router;
