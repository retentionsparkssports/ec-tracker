import { Router } from "express";
import { db } from "../config/database";
import { createLoginHandler } from "../services/loginHandler";
import type { DbLike } from "../services/dbTypes";
import { LoginRateLimiter, startPurgeTimer } from "../utils/loginRateLimit";

const router = Router();

const pool: DbLike = {
  execute: (sql, params) => db.execute(sql, params as never[]),
};

export const loginRateLimiter = new LoginRateLimiter();
startPurgeTimer([loginRateLimiter]);

router.post(
  "/login",
  createLoginHandler({
    db: pool,
    limiter: loginRateLimiter,
    getSecret: () => process.env.JWT_SECRET,
  })
);

export default router;
