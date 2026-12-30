import type { Request, Response } from "express";
import type { DbLike } from "./dbTypes";
import { LEAD_KEY_COLUMNS_SQL, LeadKeySource, computeLeadKey } from "../utils/contactKey";
import { errorCode } from "../utils/logSafe";
import { getTodayJakartaDate } from "../utils/trialAttendance";

/**
 * Jendela tiap tombol FU Leads, dalam hari ke-n (tanggal WIB hari ini - tanggal FTS), inklusif.
 * Di luar jendela tombol tidak bisa diklik maupun dibatalkan.
 */
export const LEAD_FU_WINDOWS = {
  leads_fu_h1: { from: 1, to: 2 },
  leads_fu_h3: { from: 3, to: 4 },
  leads_fu_h5: { from: 5, to: 6 },
} as const;

export type LeadClickType = keyof typeof LEAD_FU_WINDOWS;

/** Tugas Leads tampil untuk FTS H+1 sampai H+6 (H+0 belum ada tugas). */
export const LEAD_WINDOW_MIN_DAY = 1;
export const LEAD_WINDOW_MAX_DAY = 6;

export function isInButtonWindow(type: LeadClickType, day: number): boolean {
  const { from, to } = LEAD_FU_WINDOWS[type];
  return day >= from && day <= to;
}

export function isLeadClickType(value: unknown): value is LeadClickType {
  return typeof value === "string" && Object.hasOwn(LEAD_FU_WINDOWS, value);
}

/** Status "Leads": tanpa beda huruf besar/kecil, spasi tepi diabaikan. */
export function isLeadStatus(status: string | null | undefined): boolean {
  return (status ?? "").trim().toLowerCase() === "leads";
}

function toUtcMs(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** YYYY-MM-DD + n hari (kalender murni, tanpa zona waktu). */
export function addDays(date: string, days: number): string {
  return new Date(toUtcMs(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Hari ke-n: tanggal WIB hari ini dikurangi tanggal FTS WIB. 0 = hari yang sama. */
export function leadDay(todayWib: string, ftsDate: string): number {
  return Math.round((toUtcMs(todayWib) - toUtcMs(ftsDate)) / 86_400_000);
}

export function isInLeadWindow(day: number): boolean {
  return day >= LEAD_WINDOW_MIN_DAY && day <= LEAD_WINDOW_MAX_DAY;
}

interface AccountRow {
  ec_name: string;
}

interface LeadRow extends LeadKeySource {
  _response_key: string;
  Parent: string | null;
  Child: string | null;
  Notes: string | null;
  Status: string | null;
  Center: string | null;
  DOBDate: string | null;
  FTSDate: string | null;
}

interface LeadClickRow {
  contact_key: string | null;
  task_type: LeadClickType;
  clicked_date: string;
}

const LEAD_SELECT = `SELECT
    \`_response_key\`, \`Parent\`, \`Child\`, \`Notes\`, \`Status\`,
    \`Center\`,
    ${LEAD_KEY_COLUMNS_SQL},
    DATE_FORMAT(\`DOB\`, '%Y-%m-%d') AS DOBDate,
    DATE_FORMAT(\`FTS\`, '%Y-%m-%d') AS FTSDate
  FROM ec_visits`;

const LEAD_TYPES_SQL = Object.keys(LEAD_FU_WINDOWS)
  .map((type) => `'${type}'`)
  .join(", ");

function clean(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function rowsOf<T>(result: [unknown, ...unknown[]]): T[] {
  return result[0] as T[];
}

export interface LeadsDeps {
  db: DbLike;
  now?: () => Date;
}

type Account = { id: string; ecName: string };

export function createLeadsHandlers({ db, now = () => new Date() }: LeadsDeps) {
  async function requireAccount(req: Request, res: Response): Promise<Account | null> {
    const id = (req as { ecAccountId?: string }).ecAccountId;
    if (!id) {
      res.status(401).json({ success: false, message: "Identitas akun EC tidak ditemukan." });
      return null;
    }
    const rows = rowsOf<AccountRow>(
      await db.execute(
        `SELECT ec_name FROM ec_accounts WHERE id = ? AND status = 'active' LIMIT 1`,
        [id]
      )
    );
    if (!rows[0]) {
      res
        .status(403)
        .json({ success: false, message: "Akun EC tidak aktif atau tidak ditemukan." });
      return null;
    }
    return { id, ecName: rows[0].ec_name };
  }

  /** Record Leads milik EC, Status masih Leads, FTS H+1..H+6. Mengirim 404/409/400 bila gagal. */
  async function requireLead(
    trialId: string,
    ecName: string,
    res: Response
  ): Promise<{ responseKey: string; contactKey: string; day: number } | null> {
    const rows = rowsOf<LeadRow>(
      await db.execute(
        `${LEAD_SELECT}
         WHERE \`_response_key\` = ? AND \`EC\` = ? AND is_active = 1 AND \`FTS\` IS NOT NULL
         LIMIT 1`,
        [trialId, ecName]
      )
    );
    const row = rows[0];
    if (!row) {
      res.status(404).json({ success: false, message: "Leads tidak ditemukan untuk akun EC ini." });
      return null;
    }
    if (!isLeadStatus(row.Status)) {
      res.status(409).json({ success: false, message: "Status record ini bukan Leads lagi." });
      return null;
    }
    const day = row.FTSDate ? leadDay(getTodayJakartaDate(now()), row.FTSDate) : NaN;
    if (!isInLeadWindow(day)) {
      res.status(409).json({ success: false, message: "Leads di luar jendela H+1 sampai H+6." });
      return null;
    }
    const contactKey = computeLeadKey(row);
    if (!contactKey) {
      res.status(400).json({
        success: false,
        message: "Identitas leads tidak lengkap (nomor HP atau tanggal FTS kosong).",
      });
      return null;
    }
    return { responseKey: row._response_key, contactKey, day };
  }

  async function list(req: Request, res: Response): Promise<void> {
    try {
      const account = await requireAccount(req, res);
      if (!account) return;

      const today = getTodayJakartaDate(now());
      const rows = rowsOf<LeadRow>(
        await db.execute(
          `${LEAD_SELECT}
           WHERE is_active = 1
             AND \`EC\` = ?
             AND LOWER(TRIM(\`Status\`)) = 'leads'
             AND \`FTS\` >= ? AND \`FTS\` < ?
           ORDER BY \`FTS\` DESC, \`_response_key\``,
          [
            account.ecName,
            addDays(today, -LEAD_WINDOW_MAX_DAY),
            addDays(today, 1 - LEAD_WINDOW_MIN_DAY),
          ]
        )
      );
      const clickRows = rowsOf<LeadClickRow>(
        await db.execute(
          `SELECT contact_key, task_type,
                  DATE_FORMAT(clicked_date, '%Y-%m-%d') AS clicked_date
           FROM ec_task_clicks
           WHERE ec_account_id = ? AND task_type IN (${LEAD_TYPES_SQL})`,
          [account.id]
        )
      );
      const clicksByKey = new Map<string, LeadClickRow[]>();
      for (const click of clickRows) {
        if (!click.contact_key) continue;
        clicksByKey.set(click.contact_key, [
          ...(clicksByKey.get(click.contact_key) ?? []),
          click,
        ]);
      }

      const data = rows
        .filter(
          (row) =>
            isLeadStatus(row.Status) &&
            row.FTSDate !== null &&
            isInLeadWindow(leadDay(today, row.FTSDate))
        )
        .map((row) => {
          const contactKey = computeLeadKey(row);
          return {
            id: row._response_key,
            parentName: clean(row.Parent) || "-",
            parentWhatsapp: clean(row.Number),
            childName: clean(row.Child),
            dob: clean(row.DOBDate) || null,
            fts: clean(row.FTSFull),
            ftsDate: row.FTSDate as string,
            notes: clean(row.Notes),
            sparks: clean(row.BU),
            center: clean(row.Center),
            clicks: (contactKey ? clicksByKey.get(contactKey) ?? [] : []).map((click) => ({
              taskType: click.task_type,
              clickedDate: click.clicked_date,
            })),
          };
        });

      res.json({ success: true, data });
    } catch (error) {
      console.error("Failed to fetch EC leads tasks:", errorCode(error));
      res.status(500).json({ success: false, message: "Gagal mengambil data Tugas Leads." });
    }
  }

  async function click(
    req: Request,
    res: Response,
    trialId: string,
    taskType: LeadClickType
  ): Promise<void> {
    try {
      const account = await requireAccount(req, res);
      if (!account) return;

      const lead = await requireLead(trialId, account.ecName, res);
      if (!lead) return;

      if (!isInButtonWindow(taskType, lead.day)) {
        const early = lead.day < LEAD_FU_WINDOWS[taskType].from;
        res.status(409).json({
          success: false,
          message: early ? "Tombol ini belum waktunya." : "Waktu tombol ini sudah terlewat.",
        });
        return;
      }

      // class_date NULL; klik ulang mempertahankan tanggal klik pertama.
      await db.execute(
        `INSERT INTO ec_task_clicks (
           ec_account_id, contact_key, trial_response_key, task_type, class_date, clicked_date
         )
         VALUES (?, ?, ?, ?, NULL, ?)
         ON DUPLICATE KEY UPDATE
           trial_response_key = VALUES(trial_response_key),
           class_date = NULL`,
        [account.id, lead.contactKey, lead.responseKey, taskType, getTodayJakartaDate(now())]
      );

      const rows = rowsOf<LeadClickRow>(
        await db.execute(
          `SELECT contact_key, task_type,
                  DATE_FORMAT(clicked_date, '%Y-%m-%d') AS clicked_date
           FROM ec_task_clicks
           WHERE ec_account_id = ? AND contact_key = ? AND task_type = ?
           LIMIT 1`,
          [account.id, lead.contactKey, taskType]
        )
      );
      if (!rows[0]) {
        res.status(500).json({ success: false, message: "Status tugas gagal disimpan." });
        return;
      }

      res.json({
        success: true,
        data: { trialId: lead.responseKey, taskType, clickedDate: rows[0].clicked_date },
      });
    } catch (error) {
      console.error("Failed to save EC lead click:", errorCode(error));
      res.status(500).json({ success: false, message: "Gagal menyimpan status tugas." });
    }
  }

  async function undo(
    req: Request,
    res: Response,
    trialId: string,
    taskType: LeadClickType
  ): Promise<void> {
    try {
      const account = await requireAccount(req, res);
      if (!account) return;

      const lead = await requireLead(trialId, account.ecName, res);
      if (!lead) return;

      // Undo hanya selama jendela tombol itu masih berjalan.
      if (!isInButtonWindow(taskType, lead.day)) {
        res.status(409).json({
          success: false,
          message: "Klik tidak bisa dibatalkan di luar jendela tombol ini.",
        });
        return;
      }

      const result = (await db.execute(
        `DELETE FROM ec_task_clicks
         WHERE ec_account_id = ? AND contact_key = ? AND task_type = ?`,
        [account.id, lead.contactKey, taskType]
      ))[0] as { affectedRows?: number };

      res.json({ success: true, data: { deleted: (result.affectedRows ?? 0) > 0 } });
    } catch (error) {
      console.error("Failed to undo EC lead click:", errorCode(error));
      res.status(500).json({ success: false, message: "Gagal membatalkan status tugas." });
    }
  }

  return { list, click, undo };
}
