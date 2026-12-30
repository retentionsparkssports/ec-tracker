import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { db } from "./config/database";
import authRouter from "./routes/auth";
import syncRouter from "./routes/sync";
import targetsSyncRouter from "./routes/targetsSync";
import checkInsRouter from "./routes/checkIns";
import ecVisitsRouter from "./routes/ecVisits";
import trialsRouter from "./routes/trials";
import followUpsRouter from "./routes/followUps";
import tasksRouter from "./routes/tasks";
import accountRotationRouter from "./routes/accountRotation";
import { parseTrustProxyHops } from "./utils/trustProxy";
import { validateAppUrlForProduction } from "./utils/appUrl";
import { errorCode } from "./utils/logSafe";

dotenv.config();

const app = express();

// Jumlah hop proxy tepercaya (Hostinger/ngrok) agar req.ip adalah IP klien.
app.set("trust proxy", parseTrustProxyHops(process.env.TRUST_PROXY_HOPS));

const PORT = Number(process.env.PORT) || 4000;
const appUrlProblem = validateAppUrlForProduction(
  process.env.NODE_ENV,
  process.env.APP_URL
);

if (appUrlProblem) {
  // Berhenti saat start; pesan tidak memuat nilai env.
  console.error(`Konfigurasi tidak valid: ${appUrlProblem}`);
  process.exit(1);
}

// Default localhost hanya untuk pengembangan lokal (produksi sudah divalidasi di atas).
const APP_URL = process.env.APP_URL || "http://localhost:3000";

app.use(helmet());

app.use(
  cors({
    origin: APP_URL,
  })
);

app.use(express.json({ limit: "2mb" }));
app.use("/api/auth", authRouter);
app.use("/api/check-ins", checkInsRouter);
app.use("/api/sync/sheets", syncRouter);
app.use("/api/sync/targets", targetsSyncRouter);
app.use("/api/ec-visits", ecVisitsRouter);
app.use("/api/trials", trialsRouter);
app.use("/api/follow-ups", followUpsRouter);
app.use("/api/tasks", tasksRouter);
app.use("/api/admin/accounts", accountRotationRouter);

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    message: "EC Tracker API is running",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/health/db", async (_req, res) => {
  try {
    const [rows] = await db.query("SELECT 1 AS connected");

    res.json({
      success: true,
      message: "MySQL connection successful",
      database: process.env.DB_NAME,
      result: rows,
    });
  } catch (error) {
    console.error("Database connection error:", errorCode(error));

    res.status(500).json({
      success: false,
      message: "MySQL connection failed",
    });
  }
});

// Penanganan error global: tidak mencetak body/stack (pesan JSON.parse bisa memuat
// potongan body, termasuk password) dan membalas generik.
app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const err = error as { status?: unknown; type?: unknown };
    const status =
      typeof err?.status === "number" && err.status >= 400 && err.status < 500
        ? err.status
        : 500;

    console.error(
      "Unhandled request error:",
      typeof err?.type === "string" ? err.type : status
    );

    res.status(status).json({
      success: false,
      message:
        status === 500
          ? "Terjadi kesalahan pada server."
          : "Permintaan tidak valid.",
    });
  }
);

app.listen(PORT, () => {
  console.log(`EC Tracker API running at http://localhost:${PORT}`);
});
