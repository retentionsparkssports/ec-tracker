import { Router, Request, Response } from "express";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { z } from "zod";
import { db } from "../config/database";
import { authenticateToken } from "../middleware/authenticateToken";
import {
  getTodayJakartaDate,
  normalizeAttendance,
} from "../utils/trialAttendance";
import { resolveBookingDate } from "../utils/bookingDate";
import {
  CONTACT_KEY_COLUMNS_SQL,
  ContactKeySource,
  computeContactKey,
} from "../utils/contactKey";
import { groupClicksByContactKey, selectClicksForTrial } from "../utils/taskClicks";
import { errorCode } from "../utils/logSafe";
import { createLeadsHandlers, isLeadClickType } from "../services/leadsTasks";

const router = Router();

// Tugas Leads: logika dan validasinya terpisah dari Booking (services/leadsTasks.ts).
const leads = createLeadsHandlers({
  db: { execute: (sql, params) => db.execute(sql, params as never[]) },
});

// Harus sama dengan ENUM task_type di migrasi 010 + 015.
// WA Confirm tidak termasuk: statusnya hanya dari sheet.
const taskTypeSchema = z.enum([
  "book_confirm",
  "h3_reminder",
  "h1_reminder",
  "fu_after_trial",
  "h0_reminder",
  "leads_fu_h1",
  "leads_fu_h3",
  "leads_fu_h5",
]);
const trialIdSchema = z.string().trim().min(1).max(255);

type TaskType = z.infer<typeof taskTypeSchema>;

interface EcAccountRow extends RowDataPacket {
  ec_name: string;
}

interface TaskTrialRow extends RowDataPacket, ContactKeySource {
  _response_key: string;
  Parent: string | null;
  Location: string | null;
  Center: string | null;
  ClassDateFormatted: string;
  ClassTimeFormatted: string | null;
  TimeStampDate: string | null;
  NbdDate: string | null;
  WAConfirm: string | null;
  is_show_up: string | null;
  isCancelled: number;
}

interface TaskClickRow extends RowDataPacket {
  id: number;
  contact_key: string | null;
  trial_response_key: string;
  task_type: TaskType;
  class_date: string | null;
  clicked_date: string;
  created_at: string;
}

interface OwnedTrialRow extends RowDataPacket, ContactKeySource {
  _response_key: string;
  ClassDateFormatted: string;
  isCancelled: number;
}

/** Booking milik EC yang boleh diubah kliknya, dengan identitas yang sudah pasti ada. */
interface ClickableTrial {
  responseKey: string;
  classDate: string;
  contactKey: string;
}

// Definisi Cancelled sama dengan yang dikecualikan oleh GET /api/trials.
const IS_CANCELLED_SELECT = `(
  COALESCE(CAST(\`is_cancelled\` AS UNSIGNED), 0) = 1
  OR COALESCE(TRIM(\`Status\`), '') = 'Cancelled'
) AS isCancelled`;

const CLICK_SELECT = `SELECT
    id,
    contact_key,
    trial_response_key,
    task_type,
    DATE_FORMAT(class_date, '%Y-%m-%d') AS class_date,
    DATE_FORMAT(clicked_date, '%Y-%m-%d') AS clicked_date,
    DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s.%f') AS created_at
  FROM ec_task_clicks`;

function cleanText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function toTaskClick(row: TaskClickRow) {
  return {
    taskType: row.task_type,
    classDate: row.class_date ?? "",
    clickedDate: row.clicked_date,
  };
}

/** Mengembalikan ID dan nama EC dari JWT, atau mengirim 401/403 dan null. */
async function requireActiveAccount(
  req: Request,
  res: Response
): Promise<{ id: string; ecName: string } | null> {
  const id = req.ecAccountId;
  if (!id) {
    res.status(401).json({ success: false, message: "Identitas akun EC tidak ditemukan." });
    return null;
  }

  const [rows] = await db.execute<EcAccountRow[]>(
    `SELECT ec_name FROM ec_accounts WHERE id = ? AND status = 'active' LIMIT 1`,
    [id]
  );
  if (!rows[0]) {
    res.status(403).json({ success: false, message: "Akun EC tidak aktif atau tidak ditemukan." });
    return null;
  }

  return { id, ecName: rows[0].ec_name };
}

/**
 * Mengembalikan booking aktif milik EC yang boleh diubah kliknya, atau mengirim
 * 404 (tidak ditemukan), 409 (Cancelled), atau 400 (identitas tidak lengkap) dan null.
 */
async function requireClickableTrial(
  trialId: string,
  ecName: string,
  res: Response
): Promise<ClickableTrial | null> {
  const [rows] = await db.execute<OwnedTrialRow[]>(
    `SELECT
       \`_response_key\`,
       ${CONTACT_KEY_COLUMNS_SQL},
       DATE_FORMAT(\`ClassDate\`, '%Y-%m-%d') AS ClassDateFormatted,
       ${IS_CANCELLED_SELECT}
     FROM ec_visits
     WHERE \`_response_key\` = ?
       AND \`EC\` = ?
       AND is_active = 1
       AND \`ClassDate\` IS NOT NULL
     LIMIT 1`,
    [trialId, ecName]
  );

  const trial = rows[0];
  if (!trial) {
    res.status(404).json({ success: false, message: "Trial tidak ditemukan untuk akun EC ini." });
    return null;
  }
  if (Number(trial.isCancelled) === 1) {
    res.status(409).json({ success: false, message: "Trial sudah dibatalkan." });
    return null;
  }

  const contactKey = computeContactKey(trial);
  if (!contactKey) {
    res.status(400).json({
      success: false,
      message: "Identitas booking tidak lengkap (nomor HP, nama anak, atau TimeStamp kosong).",
    });
    return null;
  }

  return {
    responseKey: trial._response_key,
    classDate: trial.ClassDateFormatted,
    contactKey,
  };
}

// GET /api/tasks
// Booking milik EC pada JWT, ClassDate mulai 2 bulan lalu, termasuk Cancelled.
// Status tombol dihitung di klien dari data ini dan tanggal WIB saat itu.
router.get("/", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const account = await requireActiveAccount(req, res);
    if (!account) return;

    const today = getTodayJakartaDate();

    const [trialRows] = await db.execute<TaskTrialRow[]>(
      `SELECT
         \`_response_key\`, \`Parent\`,
         ${CONTACT_KEY_COLUMNS_SQL},
         \`Location\`, \`Center\`, \`WAConfirm\`, \`is_show_up\`,
         DATE_FORMAT(\`ClassDate\`, '%Y-%m-%d') AS ClassDateFormatted,
         TIME_FORMAT(\`ClassTime\`, '%H:%i') AS ClassTimeFormatted,
         DATE_FORMAT(\`TimeStamp\`, '%Y-%m-%d') AS TimeStampDate,
         DATE_FORMAT(\`NBD\`, '%Y-%m-%d') AS NbdDate,
         ${IS_CANCELLED_SELECT}
       FROM ec_visits
       WHERE is_active = 1
         AND \`EC\` = ?
         AND \`ClassDate\` >= DATE_SUB(CAST(? AS DATE), INTERVAL 2 MONTH)
       ORDER BY \`ClassDate\`, \`ClassTime\`, \`_response_key\``,
      [account.ecName, today]
    );

    const [clickRows] = await db.execute<TaskClickRow[]>(
      `${CLICK_SELECT} WHERE ec_account_id = ?`,
      [account.id]
    );

    // Klik dicocokkan lewat contact_key (identitas booking), bukan _response_key,
    // sehingga tetap terpasang saat sync mengganti kunci baris untuk booking yang sama.
    const clicksByContact = groupClicksByContactKey(clickRows);

    const data = trialRows.map((row) => {
      const trialDate = row.ClassDateFormatted;
      const nbd = cleanText(row.NbdDate) || null;
      const timeStamp = cleanText(row.TimeStampDate) || null;
      const contactKey = computeContactKey(row);

      return {
        id: row._response_key,
        ecId: account.id,
        childName: cleanText(row.Child),
        parentName: cleanText(row.Parent) || "-",
        parentWhatsapp: cleanText(row.Number),
        businessUnit: cleanText(row.BU) || "-",
        centerName: cleanText(row.Center) || cleanText(row.Location) || "-",
        trialDate,
        trialTime: cleanText(row.ClassTimeFormatted) || null,
        attendance: normalizeAttendance(row.is_show_up, trialDate, today),
        waConfirm: cleanText(row.WAConfirm) || null,
        nbd,
        timeStamp,
        bookingDate: resolveBookingDate(nbd, timeStamp),
        isCancelled: Number(row.isCancelled) === 1,
        clicks: contactKey
          ? selectClicksForTrial(clicksByContact.get(contactKey), trialDate).map(toTaskClick)
          : [],
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error("Failed to fetch EC tasks:", errorCode(error));
    res.status(500).json({ success: false, message: "Gagal mengambil data tugas." });
  }
});

// GET /api/tasks/leads
// Leads (Status "Leads") milik EC dengan FTS H+1 sampai H+6, beserta klik tombol FU-nya.
router.get("/leads", authenticateToken, leads.list);

// POST /api/tasks/clicks
// contact_key, class_date, dan clicked_date selalu diisi server dari baris aktif yang diklik.
// Klik ulang pada jadwal yang sama mempertahankan tanggal klik pertama; jika ClassDate
// berubah, catatan lama ditimpa. trial_response_key hanya disimpan sebagai riwayat.
router.post("/clicks", authenticateToken, async (req: Request, res: Response): Promise<void> => {
  try {
    const parsed = z
      .object({ trialId: trialIdSchema, taskType: taskTypeSchema })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Trial atau jenis tugas tidak valid." });
      return;
    }

    // Klik Leads memakai validasi sendiri (tanpa ClassDate/TimeStamp).
    if (isLeadClickType(parsed.data.taskType)) {
      await leads.click(req, res, parsed.data.trialId, parsed.data.taskType);
      return;
    }

    const account = await requireActiveAccount(req, res);
    if (!account) return;

    const trial = await requireClickableTrial(parsed.data.trialId, account.ecName, res);
    if (!trial) return;

    const { taskType } = parsed.data;
    const { responseKey, classDate, contactKey } = trial;

    // clicked_date harus di-assign sebelum class_date: MySQL mengevaluasi berurutan.
    await db.execute<ResultSetHeader>(
      `INSERT INTO ec_task_clicks (
         ec_account_id, contact_key, trial_response_key, task_type, class_date, clicked_date
       )
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         contact_key = VALUES(contact_key),
         trial_response_key = VALUES(trial_response_key),
         clicked_date = IF(class_date = VALUES(class_date), clicked_date, VALUES(clicked_date)),
         class_date = VALUES(class_date)`,
      [account.id, contactKey, responseKey, taskType, classDate, getTodayJakartaDate()]
    );

    // Membaca baris yang baru ditulis (kunci booking ini), bukan untuk pencocokan klik.
    const [rows] = await db.execute<TaskClickRow[]>(
      `${CLICK_SELECT}
       WHERE ec_account_id = ? AND contact_key = ? AND trial_response_key = ? AND task_type = ?
       LIMIT 1`,
      [account.id, contactKey, responseKey, taskType]
    );
    if (!rows[0]) {
      res.status(500).json({ success: false, message: "Status tugas gagal disimpan." });
      return;
    }

    const trialId = responseKey;
    res.json({ success: true, data: { trialId, ...toTaskClick(rows[0]) } });
  } catch (error) {
    console.error("Failed to save EC task click:", errorCode(error));
    res.status(500).json({ success: false, message: "Gagal menyimpan status tugas." });
  }
});

// DELETE /api/tasks/clicks/:trialId/:taskType
// Undo, berdasarkan (akun, contact_key, jenis). trialId hanya menunjuk baris aktif yang
// identitasnya dipakai; berisi "sha256:..." sehingga harus di-encode oleh klien.
router.delete(
  "/clicks/:trialId/:taskType",
  authenticateToken,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const trialId = trialIdSchema.safeParse(req.params.trialId);
      const taskType = taskTypeSchema.safeParse(req.params.taskType);
      if (!trialId.success || !taskType.success) {
        res.status(400).json({ success: false, message: "Trial atau jenis tugas tidak valid." });
        return;
      }

      if (isLeadClickType(taskType.data)) {
        await leads.undo(req, res, trialId.data, taskType.data);
        return;
      }

      const account = await requireActiveAccount(req, res);
      if (!account) return;

      const trial = await requireClickableTrial(trialId.data, account.ecName, res);
      if (!trial) return;

      const [result] = await db.execute<ResultSetHeader>(
        `DELETE FROM ec_task_clicks
         WHERE ec_account_id = ? AND contact_key = ? AND task_type = ?`,
        [account.id, trial.contactKey, taskType.data]
      );

      res.json({ success: true, data: { deleted: result.affectedRows > 0 } });
    } catch (error) {
      console.error("Failed to undo EC task click:", errorCode(error));
      res.status(500).json({ success: false, message: "Gagal membatalkan status tugas." });
    }
  }
);

export default router;
