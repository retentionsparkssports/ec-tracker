
import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";

declare global {
  namespace Express {
    interface Request {
      ecAccountId?: string;
    }
  }
}

export function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction
): void {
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

  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    res.status(500).json({
      success: false,
      message: "Konfigurasi autentikasi belum tersedia.",
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, jwtSecret);

    if (
      typeof decoded === "string" ||
      !decoded.sub ||
      !/^\d+$/.test(decoded.sub)
    ) {
      res.status(401).json({
        success: false,
        message: "Token autentikasi tidak valid.",
      });
      return;
    }

    req.ecAccountId = decoded.sub;
    next();
  } catch (error) {
    const message =
      error instanceof jwt.TokenExpiredError
        ? "Sesi login telah berakhir. Silakan login kembali."
        : "Token autentikasi tidak valid.";

    res.status(401).json({
      success: false,
      message,
    });
  }
}
