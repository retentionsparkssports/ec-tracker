import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { DbLike } from "./dbTypes";
import { LoginRateLimiter } from "../utils/loginRateLimit";

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(128),
});

interface AccountRow {
  id: number;
  ec_name: string;
  username: string;
  password_hash: string;
  status: "active" | "inactive";
}

export interface LoginDeps {
  db: DbLike;
  limiter: LoginRateLimiter;
  getSecret: () => string | undefined;
  compare?: (plain: string, hash: string) => Promise<boolean>;
  getDummyHash?: () => Promise<string>;
}

export const GENERIC_LOGIN_FAILURE = "Username atau password tidak sesuai.";
export const TOO_MANY_ATTEMPTS = "Terlalu banyak percobaan login. Coba lagi nanti.";

// Hash palsu (cost 10, sama dengan hash baru) agar waktu respons untuk username
// yang tidak ada/inactive setara dengan password salah.
let dummyHashPromise: Promise<string> | null = null;
function defaultDummyHash(): Promise<string> {
  dummyHashPromise ??= bcrypt.hash(randomBytes(16).toString("hex"), 10);
  return dummyHashPromise;
}

export function createLoginHandler(deps: LoginDeps) {
  const compare = deps.compare ?? bcrypt.compare;
  const getDummyHash = deps.getDummyHash ?? defaultDummyHash;

  return async function login(req: Request, res: Response): Promise<void> {
    try {
      const parsed = loginSchema.safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: "Username dan password wajib diisi.",
        });
        return;
      }

      const { username, password } = parsed.data;
      const ip = req.ip ?? "unknown";

      // Batas dicek sebelum password diperiksa.
      const decision = deps.limiter.check(username, ip);
      if (!decision.allowed) {
        res.set("Retry-After", String(decision.retryAfterSeconds));
        res.status(429).json({ success: false, message: TOO_MANY_ATTEMPTS });
        return;
      }

      const jwtSecret = deps.getSecret();

      if (!jwtSecret) {
        res.status(500).json({
          success: false,
          message: "Konfigurasi autentikasi belum tersedia.",
        });
        return;
      }

      const [rows] = await deps.db.execute(
        `SELECT id, ec_name, username, password_hash, status
         FROM ec_accounts
         WHERE username = ?
         LIMIT 1`,
        [username]
      );

      const account = (rows as AccountRow[])[0];
      const usable = account && account.status === "active" ? account : null;

      // Akun tidak ada/inactive tetap menjalankan satu perbandingan bcrypt.
      const passwordMatches = await compare(
        password,
        usable ? usable.password_hash : await getDummyHash()
      );

      if (!usable || !passwordMatches) {
        deps.limiter.recordFailure(username, ip);
        res.status(401).json({ success: false, message: GENERIC_LOGIN_FAILURE });
        return;
      }

      deps.limiter.recordSuccess(username, ip);

      const token = jwt.sign({ username: usable.username }, jwtSecret, {
        subject: String(usable.id),
        expiresIn: "8h",
      });

      res.json({
        success: true,
        token,
        profile: {
          id: String(usable.id),
          username: usable.username,
          name: usable.ec_name,
        },
      });
    } catch {
      // Tidak mencetak objek error: tidak ada body/kredensial di log.
      console.error("Login error.");

      res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server.",
      });
    }
  };
}
