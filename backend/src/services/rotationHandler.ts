import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { DbLike } from "./dbTypes";
import { generatePassword } from "../utils/passwordGenerator";
import { formatWibDateTime, getCurrentMonthKeyWib } from "../utils/rotationMonth";

const BCRYPT_COST = 10;

const accountSchema = z
  .object({
    ec_name: z.string().trim().min(1).max(100),
    username: z.string().regex(/^[a-z][a-z0-9_]{2,39}$/),
    status: z.enum(["active", "inactive"]),
  })
  .strict();

const rotateSchema = z
  .object({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    accounts: z.array(accountSchema).min(1).max(100),
    force_usernames: z.array(z.string()).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const names = new Set<string>();
    const usernames = new Set<string>();

    value.accounts.forEach((account, index) => {
      // ec_name dicocokkan tanpa peka huruf besar-kecil di DB (collation _ci).
      const nameKey = account.ec_name.toLowerCase();

      if (names.has(nameKey)) {
        ctx.addIssue({ code: "custom", path: ["accounts", index, "ec_name"], message: "duplikat" });
      }
      if (usernames.has(account.username)) {
        ctx.addIssue({ code: "custom", path: ["accounts", index, "username"], message: "duplikat" });
      }
      names.add(nameKey);
      usernames.add(account.username);
    });

    (value.force_usernames ?? []).forEach((username, index) => {
      if (!usernames.has(username)) {
        ctx.addIssue({ code: "custom", path: ["force_usernames", index], message: "tidak ada di accounts" });
      }
    });
  });

type AccountInput = z.infer<typeof accountSchema>;

export type RotationStatus =
  | "rotated"
  | "skipped_same_month"
  | "skipped_inactive"
  | "error";

export type RotationErrorCode =
  | "username_mismatch"
  | "username_taken"
  | "internal_error";

export interface RotationResult {
  ec_name: string;
  username: string;
  status: RotationStatus;
  created?: boolean;
  /** Hanya pada status "rotated". */
  password?: string;
  error?: RotationErrorCode;
}

interface ExistingAccount {
  id: number;
  username: string;
  status: "active" | "inactive";
  rotated_month: string | null;
}

interface WriteResult {
  affectedRows?: number;
}

export interface RotationDeps {
  db: DbLike;
  now?: () => Date;
  hash?: (plain: string) => Promise<string>;
  generate?: () => string;
}

function isDuplicateEntry(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "ER_DUP_ENTRY"
  );
}

export function createRotationHandler(deps: RotationDeps) {
  const now = deps.now ?? (() => new Date());
  const hash = deps.hash ?? ((plain: string) => bcrypt.hash(plain, BCRYPT_COST));
  const generate = deps.generate ?? (() => generatePassword());

  async function processAccount(
    account: AccountInput,
    month: string,
    forced: boolean,
    rotatedAt: string
  ): Promise<RotationResult> {
    const base = { ec_name: account.ec_name, username: account.username };

    const [rows] = await deps.db.execute(
      `SELECT id, username, status, DATE_FORMAT(last_password_rotated_at, '%Y-%m') AS rotated_month
       FROM ec_accounts
       WHERE ec_name = ?
       LIMIT 1`,
      [account.ec_name]
    );
    const existing = (rows as ExistingAccount[])[0];

    if (account.status === "inactive") {
      if (existing && existing.status !== "inactive") {
        await deps.db.execute(
          `UPDATE ec_accounts SET status = 'inactive' WHERE id = ?`,
          [existing.id]
        );
      }
      return { ...base, status: "skipped_inactive" };
    }

    if (!existing) {
      const [takenRows] = await deps.db.execute(
        `SELECT id FROM ec_accounts WHERE username = ? LIMIT 1`,
        [account.username]
      );
      if ((takenRows as unknown[]).length > 0) {
        return { ...base, status: "error", error: "username_taken" };
      }

      const password = generate();
      const passwordHash = await hash(password);

      await deps.db.execute(
        `INSERT INTO ec_accounts (ec_name, username, password_hash, status, last_password_rotated_at)
         VALUES (?, ?, ?, 'active', ?)`,
        [account.ec_name, account.username, passwordHash, rotatedAt]
      );

      return { ...base, status: "rotated", created: true, password };
    }

    if (existing.username !== account.username) {
      return { ...base, status: "error", error: "username_mismatch" };
    }

    if (existing.rotated_month === month && !forced) {
      // Sheet menyatakan active: samakan status tanpa merotasi password.
      if (existing.status !== "active") {
        await deps.db.execute(
          `UPDATE ec_accounts SET status = 'active' WHERE id = ?`,
          [existing.id]
        );
      }
      return { ...base, status: "skipped_same_month" };
    }

    const password = generate();
    const passwordHash = await hash(password);

    // Tanpa force, syarat bulan diulang di UPDATE agar dua panggilan bersamaan
    // tidak keduanya merotasi.
    const guarded = !forced;
    const [writeResult] = await deps.db.execute(
      `UPDATE ec_accounts
       SET password_hash = ?, status = 'active', last_password_rotated_at = ?
       WHERE id = ?${
         guarded
           ? " AND (last_password_rotated_at IS NULL OR DATE_FORMAT(last_password_rotated_at, '%Y-%m') <> ?)"
           : ""
       }`,
      guarded
        ? [passwordHash, rotatedAt, existing.id, month]
        : [passwordHash, rotatedAt, existing.id]
    );

    if (guarded && (writeResult as WriteResult).affectedRows === 0) {
      return { ...base, status: "skipped_same_month" };
    }

    return { ...base, status: "rotated", created: false, password };
  }

  return async function rotate(req: Request, res: Response): Promise<void> {
    res.set("Cache-Control", "no-store");

    const parsed = rotateSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Payload tidak valid.",
        fields: parsed.error.issues.map((issue) => issue.path.join(".")),
      });
      return;
    }

    const { month, accounts, force_usernames } = parsed.data;
    const current = now();

    if (month !== getCurrentMonthKeyWib(current)) {
      res.status(400).json({
        success: false,
        message: "Bulan harus sama dengan bulan WIB yang sedang berjalan.",
      });
      return;
    }

    const forced = new Set(force_usernames ?? []);
    const rotatedAt = formatWibDateTime(current);
    const results: RotationResult[] = [];

    for (const account of accounts) {
      try {
        results.push(
          await processAccount(account, month, forced.has(account.username), rotatedAt)
        );
      } catch (error) {
        // Hanya kode error; tanpa pesan SQL, parameter, password, atau hash.
        const code = (error as { code?: unknown } | null)?.code;
        console.error(
          "Rotation account error:",
          typeof code === "string" ? code : "unknown"
        );
        results.push({
          ec_name: account.ec_name,
          username: account.username,
          status: "error",
          error: isDuplicateEntry(error) ? "username_taken" : "internal_error",
        });
      }
    }

    const summary = { rotated: 0, skipped_same_month: 0, skipped_inactive: 0, error: 0 };
    for (const result of results) summary[result.status] += 1;

    res.json({ month, results, summary });
  };
}
