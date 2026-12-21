import { db } from "../config/database";
import { createAuthenticateToken } from "./tokenAuth";
import type { DbLike } from "../services/dbTypes";

const pool: DbLike = {
  execute: (sql, params) => db.execute(sql, params as never[]),
};

export const authenticateToken = createAuthenticateToken({
  db: pool,
  getSecret: () => process.env.JWT_SECRET,
});
