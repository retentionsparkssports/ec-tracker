
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { RowDataPacket } from "mysql2";
import { db } from "../config/database";

const router = Router();

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

interface EcAccountRow extends RowDataPacket {
  id: number;
  ec_name: string;
  username: string;
  password_hash: string;
  status: "active" | "inactive";
}

router.post("/login", async (req, res) => {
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
    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
      res.status(500).json({
        success: false,
        message: "Konfigurasi autentikasi belum tersedia.",
      });
      return;
    }

    const [rows] = await db.execute<EcAccountRow[]>(
      `SELECT id, ec_name, username, password_hash, status
       FROM ec_accounts
       WHERE username = ?
       LIMIT 1`,
      [username]
    );

    const account = rows[0];

    if (!account || account.status !== "active") {
      res.status(401).json({
        success: false,
        message: "Username atau password tidak sesuai.",
      });
      return;
    }

    const passwordMatches = await bcrypt.compare(
      password,
      account.password_hash
    );

    if (!passwordMatches) {
      res.status(401).json({
        success: false,
        message: "Username atau password tidak sesuai.",
      });
      return;
    }

    const token = jwt.sign(
      { username: account.username },
      jwtSecret,
      {
        subject: String(account.id),
        expiresIn: "8h",
      }
    );

    res.json({
      success: true,
      token,
      profile: {
        id: String(account.id),
        username: account.username,
        name: account.ec_name,
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan pada server.",
    });
  }
});

export default router;
