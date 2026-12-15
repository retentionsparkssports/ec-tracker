
import type { Request, Response, NextFunction } from "express";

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

  if (!providedSecret || providedSecret !== expectedSecret) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized sync request.",
    });
  }

  next();
}
