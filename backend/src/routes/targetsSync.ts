import { Router } from "express";
import { db } from "../config/database";
import { authenticateSync } from "../middleware/syncAuth";
import { createTargetsHandler } from "../services/targetsHandler";
import type { DbLike } from "../services/dbTypes";

const router = Router();

const pool: DbLike = {
  execute: (sql, params) => db.execute(sql, params as never[]),
};

// Terpisah dari /api/sync/sheets (sinkron kunjungan); memakai secret sinkron yang sama.
router.post("/", authenticateSync, createTargetsHandler({ db: pool }));

export default router;
