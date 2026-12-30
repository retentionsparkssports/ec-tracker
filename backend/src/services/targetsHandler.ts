import type { Request, Response } from "express";
import { z } from "zod";
import type { DbLike } from "./dbTypes";
import { errorCode } from "../utils/logSafe";

const targetCount = z.number().int().min(0).max(100000);

export const targetsPayloadSchema = z
  .object({
    targets: z
      .array(
        z.object({
          month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
          daily_leads: targetCount,
          daily_bookings: targetCount,
          monthly_leads: targetCount,
          monthly_bookings: targetCount,
        })
      )
      .min(1)
      .max(24),
  })
  .refine(
    ({ targets }) => new Set(targets.map((target) => target.month)).size === targets.length,
    { message: "Bulan duplikat dalam payload.", path: ["targets"] }
  );

export interface TargetsDeps {
  db: DbLike;
}

/** Upsert semua baris dalam satu pernyataan INSERT ... ON DUPLICATE KEY UPDATE (atomik di InnoDB). */
export function createTargetsHandler({ db }: TargetsDeps) {
  return async (req: Request, res: Response): Promise<void> => {
    const parsed = targetsPayloadSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message:
          "Payload target tidak valid. Pastikan bulan berformat YYYY-MM tanpa duplikat, " +
          "angka bilangan bulat 0-100000, dan maksimum 24 baris.",
        // Hanya lokasi masalah, tanpa nilai yang dikirim.
        errors: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
      return;
    }

    const { targets } = parsed.data;
    const placeholders = targets.map(() => "(?, ?, ?, ?, ?)").join(", ");
    const params = targets.flatMap((target) => [
      target.month,
      target.daily_leads,
      target.daily_bookings,
      target.monthly_leads,
      target.monthly_bookings,
    ]);

    try {
      await db.execute(
        `INSERT INTO kpi_targets
           (\`month\`, daily_leads, daily_bookings, monthly_leads, monthly_bookings)
         VALUES ${placeholders}
         ON DUPLICATE KEY UPDATE
           daily_leads = VALUES(daily_leads),
           daily_bookings = VALUES(daily_bookings),
           monthly_leads = VALUES(monthly_leads),
           monthly_bookings = VALUES(monthly_bookings)`,
        params
      );
      res.json({ success: true, upserted: targets.length });
    } catch (error) {
      console.error("Gagal menyimpan target KPI:", errorCode(error));
      res.status(500).json({
        success: false,
        message: "Gagal menyimpan target KPI.",
      });
    }
  };
}
