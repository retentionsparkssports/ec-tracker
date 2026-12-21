import { Router } from "express";
import { db } from "../config/database";
import { createRotationAuth } from "../middleware/rotationAuth";
import { createRotationHandler } from "../services/rotationHandler";
import type { DbLike } from "../services/dbTypes";
import { SecretFailureLimiter, startPurgeTimer } from "../utils/loginRateLimit";

const router = Router();

const pool: DbLike = {
  execute: (sql, params) => db.execute(sql, params as never[]),
};

const secretLimiter = new SecretFailureLimiter();
startPurgeTimer([secretLimiter]);

router.post(
  "/rotate",
  createRotationAuth({
    getSecret: () => process.env.ACCOUNT_ROTATION_SECRET,
    limiter: secretLimiter,
  }),
  createRotationHandler({ db: pool })
);

export default router;
