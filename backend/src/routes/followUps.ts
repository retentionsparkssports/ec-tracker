import { Router, Request, Response } from "express";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { z } from "zod";
import { db } from "../config/database";
import { authenticateToken } from "../middleware/authenticateToken";
import { errorCode } from "../utils/logSafe";

const router = Router();

interface EcAccountRow extends RowDataPacket {
  id: number;
  ec_name: string;
}

interface FollowUpRow extends RowDataPacket {
  trial_response_key: string;
  clicked_at: string;
}

interface TrialOwnershipRow extends RowDataPacket {
  _response_key: string;
}

const migrateSchema = z.object({
  records: z.array(
    z.object({
      trialId: z.string().trim().min(1).max(255),
      clickedAt: z.string().datetime({ offset: true }),
    })
  ).max(1000),
});

const createSchema = z.object({
  trialId: z.string().trim().min(1).max(255),
});

const CLICKED_AT_SELECT =
  "DATE_FORMAT(clicked_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS clicked_at";

async function getActiveAccount(ecAccountId: string): Promise<EcAccountRow | null> {
  const [rows] = await db.execute<EcAccountRow[]>(
    `SELECT id, ec_name
     FROM ec_accounts
     WHERE id = ? AND status = 'active'
     LIMIT 1`,
    [ecAccountId]
  );

  return rows[0] ?? null;
}

function toFollowUpLog(row: FollowUpRow, ecAccountId: string) {
  return {
    ecId: ecAccountId,
    trialId: row.trial_response_key,
    clickedAt: row.clicked_at,
  };
}

async function getFollowUpForTrial(
  ecAccountId: string,
  trialId: string
): Promise<FollowUpRow | null> {
  const [rows] = await db.execute<FollowUpRow[]>(
    `SELECT
       trial_response_key,
       ${CLICKED_AT_SELECT}
     FROM ec_followups
     WHERE ec_account_id = ? AND trial_response_key = ?
     LIMIT 1`,
    [ecAccountId, trialId]
  );

  return rows[0] ?? null;
}

async function trialBelongsToAccount(
  trialId: string,
  ecName: string
): Promise<boolean> {
  const [rows] = await db.execute<TrialOwnershipRow[]>(
    `SELECT \`_response_key\`
     FROM ec_visits
     WHERE \`_response_key\` = ?
       AND \`EC\` = ?
       AND is_active = 1
       AND \`ClassDate\` IS NOT NULL
       AND CAST(\`ClassDate\` AS CHAR) <> ''
       AND COALESCE(CAST(\`is_cancelled\` AS UNSIGNED), 0) <> 1
       AND COALESCE(TRIM(\`Status\`), '') <> 'Cancelled'
     LIMIT 1`,
    [trialId, ecName]
  );

  return rows.length > 0;
}

// GET /api/follow-ups
// Hanya mengembalikan status Follow-up milik EC pada JWT aktif.
router.get("/", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const ecAccountId = req.ecAccountId;
    if (!ecAccountId) {
      res.status(401).json({ success: false, message: "Identitas akun EC tidak ditemukan." });
      return;
    }

    const account = await getActiveAccount(ecAccountId);
    if (!account) {
      res.status(403).json({ success: false, message: "Akun EC tidak aktif atau tidak ditemukan." });
      return;
    }

    const [rows] = await db.execute<FollowUpRow[]>(
      `SELECT
         trial_response_key,
         ${CLICKED_AT_SELECT}
       FROM ec_followups
       WHERE ec_account_id = ?
       ORDER BY clicked_at DESC`,
      [ecAccountId]
    );

    res.json({
      success: true,
      data: rows.map((row) => toFollowUpLog(row, ecAccountId)),
    });
  } catch (error) {
    console.error("Failed to fetch EC follow-ups:", errorCode(error));
    res.status(500).json({ success: false, message: "Gagal mengambil status Follow-up." });
  }
});

// POST /api/follow-ups
// Mencatat klik WhatsApp. Identitas EC dan kepemilikan trial diverifikasi di backend.
router.post("/", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Identitas Trial tidak valid." });
      return;
    }

    const ecAccountId = req.ecAccountId;
    if (!ecAccountId) {
      res.status(401).json({ success: false, message: "Identitas akun EC tidak ditemukan." });
      return;
    }

    const account = await getActiveAccount(ecAccountId);
    if (!account) {
      res.status(403).json({ success: false, message: "Akun EC tidak aktif atau tidak ditemukan." });
      return;
    }

    const trialId = parsed.data.trialId;
    const belongsToAccount = await trialBelongsToAccount(trialId, account.ec_name);
    if (!belongsToAccount) {
      res.status(404).json({ success: false, message: "Trial tidak ditemukan untuk akun EC ini." });
      return;
    }

    await db.execute<ResultSetHeader>(
      `INSERT INTO ec_followups (
         ec_account_id,
         trial_response_key,
         clicked_at
       )
       VALUES (?, ?, UTC_TIMESTAMP(3))
       ON DUPLICATE KEY UPDATE
         trial_response_key = VALUES(trial_response_key)`,
      [ecAccountId, trialId]
    );

    const saved = await getFollowUpForTrial(ecAccountId, trialId);
    if (!saved) {
      res.status(500).json({ success: false, message: "Status Follow-up gagal disimpan." });
      return;
    }

    res.json({
      success: true,
      message: "Status Follow-up berhasil disimpan.",
      data: toFollowUpLog(saved, ecAccountId),
    });
  } catch (error) {
    console.error("Failed to save EC follow-up:", errorCode(error));
    res.status(500).json({ success: false, message: "Gagal menyimpan status Follow-up." });
  }
});

// POST /api/follow-ups/migrate
// Migrasi satu kali dari localStorage. Server mengabaikan EC ID dari client,
// lalu memvalidasi setiap trial_response_key terhadap EC pada JWT.
router.post("/migrate", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const parsed = migrateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Data migrasi Follow-up tidak valid.",
        errors: parsed.error.issues,
      });
      return;
    }

    const ecAccountId = req.ecAccountId;
    if (!ecAccountId) {
      res.status(401).json({ success: false, message: "Identitas akun EC tidak ditemukan." });
      return;
    }

    const account = await getActiveAccount(ecAccountId);
    if (!account) {
      res.status(403).json({ success: false, message: "Akun EC tidak aktif atau tidak ditemukan." });
      return;
    }

    let migrated = 0;
    let skipped = 0;

    for (const record of parsed.data.records) {
      const belongsToAccount = await trialBelongsToAccount(record.trialId, account.ec_name);
      if (!belongsToAccount) {
        skipped += 1;
        continue;
      }

      const clickedAt = new Date(record.clickedAt);
      if (Number.isNaN(clickedAt.getTime())) {
        skipped += 1;
        continue;
      }

      const mysqlUtcDateTime = clickedAt.toISOString().slice(0, 23).replace("T", " ");

      const [result] = await db.execute<ResultSetHeader>(
        `INSERT IGNORE INTO ec_followups (
           ec_account_id,
           trial_response_key,
           clicked_at
         )
         VALUES (?, ?, ?)`,
        [ecAccountId, record.trialId, mysqlUtcDateTime]
      );

      if (result.affectedRows > 0) migrated += 1;
      else skipped += 1;
    }

    res.json({
      success: true,
      message: "Migrasi Follow-up selesai.",
      data: { migrated, skipped, received: parsed.data.records.length },
    });
  } catch (error) {
    console.error("Failed to migrate local Follow-up records:", errorCode(error));
    res.status(500).json({ success: false, message: "Migrasi Follow-up dari browser gagal." });
  }
});

// DELETE /api/follow-ups/:trialId
// Undo hanya menghapus status milik EC yang sedang login.
router.delete("/:trialId", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const ecAccountId = req.ecAccountId;
    const trialId = String(req.params.trialId ?? "").trim();

    if (!ecAccountId) {
      res.status(401).json({ success: false, message: "Identitas akun EC tidak ditemukan." });
      return;
    }

    if (!trialId || trialId.length > 255) {
      res.status(400).json({ success: false, message: "Identitas Trial tidak valid." });
      return;
    }

    const account = await getActiveAccount(ecAccountId);
    if (!account) {
      res.status(403).json({ success: false, message: "Akun EC tidak aktif atau tidak ditemukan." });
      return;
    }

    const [result] = await db.execute<ResultSetHeader>(
      `DELETE FROM ec_followups
       WHERE ec_account_id = ? AND trial_response_key = ?`,
      [ecAccountId, trialId]
    );

    res.json({
      success: true,
      message: "Status Follow-up dikembalikan ke Pending.",
      data: { deleted: result.affectedRows > 0 },
    });
  } catch (error) {
    console.error("Failed to undo EC follow-up:", errorCode(error));
    res.status(500).json({ success: false, message: "Gagal membatalkan status Follow-up." });
  }
});

export default router;
