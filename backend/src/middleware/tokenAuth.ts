import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import type { DbLike } from "../services/dbTypes";

declare global {
  namespace Express {
    interface Request {
      ecAccountId?: string;
    }
  }
}

interface TokenAuthDeps {
  db: DbLike;
  getSecret: () => string | undefined;
}

const INVALID_TOKEN_MESSAGE = "Token autentikasi tidak valid.";

/**
 * Memverifikasi JWT, lalu memastikan akun masih ada dan active (satu query per request).
 * Akun yang dihapus atau inactive dijawab sama seperti token tidak valid.
 */
export function createAuthenticateToken({ db, getSecret }: TokenAuthDeps) {
  return async function authenticateToken(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;

    if (!token) {
      res.status(401).json({
        success: false,
        message: "Token autentikasi tidak ditemukan.",
      });
      return;
    }

    const jwtSecret = getSecret();

    if (!jwtSecret) {
      res.status(500).json({
        success: false,
        message: "Konfigurasi autentikasi belum tersedia.",
      });
      return;
    }

    let accountId: string;

    try {
      const decoded = jwt.verify(token, jwtSecret);

      if (
        typeof decoded === "string" ||
        !decoded.sub ||
        !/^\d+$/.test(decoded.sub)
      ) {
        res.status(401).json({ success: false, message: INVALID_TOKEN_MESSAGE });
        return;
      }

      accountId = decoded.sub;
    } catch (error) {
      const message =
        error instanceof jwt.TokenExpiredError
          ? "Sesi login telah berakhir. Silakan login kembali."
          : INVALID_TOKEN_MESSAGE;

      res.status(401).json({ success: false, message });
      return;
    }

    try {
      const [rows] = await db.execute(
        `SELECT status FROM ec_accounts WHERE id = ? LIMIT 1`,
        [accountId]
      );
      const account = (rows as Array<{ status: string }>)[0];

      if (!account || account.status !== "active") {
        res.status(401).json({ success: false, message: INVALID_TOKEN_MESSAGE });
        return;
      }
    } catch {
      res.status(500).json({
        success: false,
        message: "Terjadi kesalahan pada server.",
      });
      return;
    }

    req.ecAccountId = accountId;
    next();
  };
}
