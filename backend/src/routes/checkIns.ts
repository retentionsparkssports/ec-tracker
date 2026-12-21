
import { Router } from "express";
import { RowDataPacket, ResultSetHeader } from "mysql2";
import { z } from "zod";
import { db } from "../config/database";
import { authenticateToken } from "../middleware/authenticateToken";
import { errorCode } from "../utils/logSafe";

const router = Router();

interface CheckInRow extends RowDataPacket {
  ec_id: number;
  check_in_date: string;
  checked_in_at: string;
}

interface CheckInHistoryRow extends RowDataPacket {
  check_in_date: string;
  checked_in_at: string;
}

const dateQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function getJakartaDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatCheckIn(row: CheckInRow, ecId: string) {
  return {
    ecId,
    date: row.check_in_date,
    checkedInAt: row.checked_in_at,
  };
}

// Format DATETIME sebagai ISO UTC string.
// Nilai DATETIME di database berasal dari UTC_TIMESTAMP().
const CHECKED_IN_AT_SELECT =
  "DATE_FORMAT(checked_in_at, '%Y-%m-%dT%H:%i:%s.000Z') AS checked_in_at";

// POST /api/check-ins
// Mencatat check-in EC yang sedang login.
router.post("/", authenticateToken, async (req, res) => {
  try {
    const ecId = req.ecAccountId!;
    const jakartaDate = getJakartaDate();

    const [result] = await db.execute<ResultSetHeader>(
      `INSERT INTO daily_check_ins (
         ec_id,
         check_in_date,
         checked_in_at
       )
       VALUES (?, ?, UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [ecId, jakartaDate]
    );

    const [rows] = await db.execute<CheckInRow[]>(
      `SELECT
         ec_id,
         DATE_FORMAT(check_in_date, '%Y-%m-%d') AS check_in_date,
         ${CHECKED_IN_AT_SELECT}
       FROM daily_check_ins
       WHERE id = ?
       LIMIT 1`,
      [result.insertId]
    );

    if (!rows[0]) {
      res.status(500).json({
        success: false,
        message: "Data check-in tidak dapat ditemukan.",
      });
      return;
    }

    res.json({
      success: true,
      message: "Check-in berhasil.",
      data: formatCheckIn(rows[0], ecId),
    });
  } catch (error) {
    console.error("Create check-in error:", errorCode(error));

    res.status(500).json({
      success: false,
      message: "Gagal menyimpan check-in.",
    });
  }
});

// GET /api/check-ins/today?date=YYYY-MM-DD
// Mengambil check-in EC untuk tanggal tertentu.
router.get("/today", authenticateToken, async (req, res) => {
  try {
    const parsed = dateQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Format tanggal tidak valid.",
      });
      return;
    }

    const ecId = req.ecAccountId!;
    const jakartaDate = parsed.data.date ?? getJakartaDate();

    const [rows] = await db.execute<CheckInRow[]>(
      `SELECT
         ec_id,
         DATE_FORMAT(check_in_date, '%Y-%m-%d') AS check_in_date,
         ${CHECKED_IN_AT_SELECT}
       FROM daily_check_ins
       WHERE ec_id = ?
       AND check_in_date = ?
       LIMIT 1`,
      [ecId, jakartaDate]
    );

    res.json({
      success: true,
      data: rows[0] ? formatCheckIn(rows[0], ecId) : null,
    });
  } catch (error) {
    console.error("Get today check-in error:", errorCode(error));

    res.status(500).json({
      success: false,
      message: "Gagal mengambil status check-in.",
    });
  }
});

// GET /api/check-ins/history
// Mengambil riwayat check-in EC yang sedang login.
router.get("/history", authenticateToken, async (req, res) => {
  try {
    const ecId = req.ecAccountId!;

    const [rows] = await db.execute<CheckInHistoryRow[]>(
      `SELECT
         DATE_FORMAT(check_in_date, '%Y-%m-%d') AS check_in_date,
         ${CHECKED_IN_AT_SELECT}
       FROM daily_check_ins
       WHERE ec_id = ?
       ORDER BY check_in_date DESC`,
      [ecId]
    );

    const history = rows.map((row) => ({
      ecId,
      date: row.check_in_date,
      checkedInAt: row.checked_in_at,
    }));

    res.json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error("Get check-in history error:", errorCode(error));

    res.status(500).json({
      success: false,
      message: "Gagal mengambil riwayat check-in.",
    });
  }
});

export default router;
