import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { db } from "./config/database";
import authRouter from "./routes/auth";
import syncRouter from "./routes/sync";
import checkInsRouter from "./routes/checkIns";
import ecVisitsRouter from "./routes/ecVisits";
import trialsRouter from "./routes/trials";
import followUpsRouter from "./routes/followUps";
import tasksRouter from "./routes/tasks";

dotenv.config();

const app = express();

const PORT = Number(process.env.PORT) || 4000;
const APP_URL = process.env.APP_URL || "http://localhost:3000";

app.use(helmet());

app.use(
  cors({
    origin: APP_URL,
    credentials: true,
  })
);

app.use(express.json({ limit: "2mb" }));
app.use("/api/auth", authRouter);
app.use("/api/check-ins", checkInsRouter);
app.use("/api/sync/sheets", syncRouter);
app.use("/api/ec-visits", ecVisitsRouter);
app.use("/api/trials", trialsRouter);
app.use("/api/follow-ups", followUpsRouter);
app.use("/api/tasks", tasksRouter);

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
    console.error("Database connection error:", error);

    res.status(500).json({
      success: false,
      message: "MySQL connection failed",
    });
  }
});

app.listen(PORT, () => {
  console.log(`EC Tracker API running at http://localhost:${PORT}`);
});
