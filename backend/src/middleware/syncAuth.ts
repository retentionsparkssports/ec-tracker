
import { createHash, timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

/** Bandingkan lewat SHA-256 agar timingSafeEqual aman untuk panjang berbeda. */
function secretsMatch(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function authenticateSync(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const expectedSecret = process.env.SHEETS_SYNC_SECRET;
  const providedSecret = req.header("x-sync-secret");

  if (!expectedSecret) {
    console.error("SHEETS_SYNC_SECRET is not configured.");

    return res.status(500).json({
      success: false,
      message: "Sync authentication is not configured.",
    });
  }

  if (!providedSecret || !secretsMatch(providedSecret, expectedSecret)) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized sync request.",
    });
  }

  next();
}
