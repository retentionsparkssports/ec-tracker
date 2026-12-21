import type { Request, Response, NextFunction } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { SecretFailureLimiter } from "../utils/loginRateLimit";

export const MIN_ROTATION_SECRET_LENGTH = 32;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Perbandingan waktu-konstan lewat hash sha256 (panjang sama). */
export function secretsMatch(provided: string, expected: string): boolean {
  return timingSafeEqual(sha256(provided), sha256(expected));
}

interface RotationAuthDeps {
  getSecret: () => string | undefined;
  limiter: SecretFailureLimiter;
}

export function createRotationAuth({ getSecret, limiter }: RotationAuthDeps) {
  return function authenticateRotation(
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    res.set("Cache-Control", "no-store");

    const expected = getSecret();

    // Fail closed: tanpa secret yang layak, endpoint menolak semuanya.
    if (!expected || expected.length < MIN_ROTATION_SECRET_LENGTH) {
      res.status(503).json({
        success: false,
        message: "Endpoint rotasi belum dikonfigurasi.",
      });
      return;
    }

    const ip = req.ip ?? "unknown";
    const decision = limiter.check(ip);

    if (!decision.allowed) {
      res.set("Retry-After", String(decision.retryAfterSeconds));
      res.status(429).json({
        success: false,
        message: "Terlalu banyak percobaan. Coba lagi nanti.",
      });
      return;
    }

    const provided = req.header("x-rotation-secret");

    if (!provided || !secretsMatch(provided, expected)) {
      limiter.recordFailure(ip);
      res.status(401).json({ success: false, message: "Tidak diizinkan." });
      return;
    }

    next();
  };
}
