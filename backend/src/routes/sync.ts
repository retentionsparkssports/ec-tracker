
import { Router } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "../config/database";
import { authenticateSync } from "../middleware/syncAuth";
import { countRejectedNbd, normalizeNbd, normalizeTta } from "../utils/syncValues";

const router = Router();

const syncPayloadSchema = z.object({
  sync_id: z.string().uuid(),
  batch_number: z.number().int().positive(),
  total_batches: z.number().int().positive(),
  records: z.array(z.record(z.string(), z.unknown())).min(1).max(500),
});

const SOURCE_NAME = "Clean_EC_Visits_CL1";

// Named lock serializes snapshot finalization for this source.
const SNAPSHOT_LOCK_NAME = "ec_visits_snapshot_CL1";
const SNAPSHOT_LOCK_TIMEOUT_SECONDS = 30;

const columns = [
  "_source_timestamp",
  "_response_key",
  "_last_synced_at",
  "FirstHalf",
  "EC",
  "Location",
  "LocationCategory",
  "Notes",
  "Status1",
  "Parent",
  "Number",
  "Child",
  "DOB",
  "Age",
  "Status",
  "AgeGroup",
  "BU",
  "Center",
  "Room",
  "ClassDate",
  "ClassTime",
  "Class",
  "is_show_up",
  "is_paid",
  "payment_date",
  "payment",
  "first_lead",
  "first_book",
  "last_trial",
  "is_cancelled",
  "Tele",
  "WAConfirm",
  "no_paid_reason",
  "NBD",
  "TTA",
  "Nama_Lokasi_Raw",
  "Nama_Lokasi_Standard",
  "Center_Terdekat",
  "Match_Method",
  "Match_Status",
  "Match_Confidence",
  "TimeStamp",
  "FTS",
  "Active_Source",
] as const;

const quotedColumns = columns.map((column) => `\`${column}\``);

const stagingPlaceholders = columns
  .map(() => "?")
  .join(", ");

const stagingInsertSql = `
  INSERT INTO ec_visits_staging (
    \`sync_id\`,
    ${quotedColumns.join(", ")}
  )
  VALUES (?, ${stagingPlaceholders})
`;

const upsertUpdateClause = columns
  .filter((column) => column !== "_response_key")
  .map((column) => `\`${column}\` = VALUES(\`${column}\`)`)
  .concat([
    "`is_active` = 1",
    "`synced_at` = UTC_TIMESTAMP()",
  ])
  .join(", ");

const applySnapshotSql = `
  INSERT INTO ec_visits (
    ${quotedColumns.join(", ")},
    \`synced_at\`
  )
  SELECT
    ${columns.map((column) => `s.\`${column}\``).join(", ")},
    UTC_TIMESTAMP()
  FROM ec_visits_staging s
  WHERE s.sync_id = ?
  ON DUPLICATE KEY UPDATE ${upsertUpdateClause}
`;

type SyncRunRow = {
  id: number;
  sync_id: string;
  source_name: string;
  status: string;
  started_at: string | Date;
  total_records: number;
  inserted_records: number;
  updated_records: number;
  deactivated_records: number;
};

type BatchRow = {
  batch_number: number;
  total_batches: number;
  status: string;
  total_records: number;
  payload_hash: string;
};

type ExistingBatchRow = {
  status: string;
  payload_hash: string;
  total_batches: number;
};

type QueryResultHeader = {
  affectedRows: number;
  insertId?: number;
};

type FinalizeResult = {
  status: "success" | "processing" | "failed";
  total_records?: number;
  inserted_records?: number;
  updated_records?: number;
  deactivated_records?: number;
  message: string;
};

function createPayloadHash(
  records: Record<string, unknown>[]
): string {
  return createHash("sha256")
    .update(JSON.stringify(records))
    .digest("hex");
}

function getRecordValues(
  record: Record<string, unknown>
): (string | number | null)[] {
  return columns.map((column) => {
    const value = record[column];

    if (value === undefined || value === null || value === "") {
      return null;
    }

    if (column === "TTA") {
      return normalizeTta(value);
    }

    if (column === "NBD") {
      return normalizeNbd(value);
    }

    if (typeof value === "string") {
      return value;
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }

    throw new Error(`Invalid value type for column: ${column}`);
  });
}

/**
 * Finalize a complete snapshot.
 *
 * The named lock prevents two different sync runs for the same source
 * from applying snapshots concurrently.
 *
 * Main-table changes, deactivation, run status update, and staging
 * cleanup are committed atomically.
 */
async function finalizeSyncIfComplete(
  syncId: string
): Promise<FinalizeResult> {
  const connection = await db.getConnection();

  let lockAcquired = false;
  let transactionStarted = false;

  try {
    const [lockRows] = await connection.execute(
      "SELECT GET_LOCK(?, ?) AS acquired",
      [
        SNAPSHOT_LOCK_NAME,
        SNAPSHOT_LOCK_TIMEOUT_SECONDS,
      ]
    );

    const lockResult = (
      lockRows as { acquired: number | null }[]
    )[0];

    if (Number(lockResult?.acquired) !== 1) {
      return {
        status: "processing",
        message: "Another snapshot is currently being finalized.",
      };
    }

    lockAcquired = true;

    await connection.beginTransaction();
    transactionStarted = true;

    const [runRows] = await connection.execute(
      `SELECT
          id,
          sync_id,
          source_name,
          status,
          started_at,
          total_records,
          inserted_records,
          updated_records,
          deactivated_records
      FROM sync_runs
      WHERE sync_id = ?
      FOR UPDATE`,
      [syncId]
    );

    const runs = runRows as SyncRunRow[];

    if (runs.length === 0) {
      throw new Error("Sync run does not exist.");
    }

    const run = runs[0];

    if (run.source_name !== SOURCE_NAME) {
      throw new Error("Sync source does not match.");
    }

    if (run.status === "success") {
      await connection.commit();
      transactionStarted = false;

      return {
        status: "success",
        total_records: Number(run.total_records),
        inserted_records: Number(run.inserted_records),
        updated_records: Number(run.updated_records),
        deactivated_records: Number(run.deactivated_records),
        message: "Snapshot was already finalized.",
      };
    }

    if (run.status === "failed") {
      await connection.commit();
      transactionStarted = false;

      return {
        status: "failed",
        message: "This sync run has already failed.",
      };
    }

    const [batchRows] = await connection.execute(
      `SELECT
          batch_number,
          total_batches,
          status,
          total_records,
          payload_hash
       FROM sync_batches
       WHERE sync_id = ?
       ORDER BY batch_number
       FOR UPDATE`,
      [syncId]
    );

    const batches = batchRows as BatchRow[];

    if (batches.length === 0) {
      await connection.commit();
      transactionStarted = false;

      return {
        status: "processing",
        message: "No batches have been received yet.",
      };
    }

    const expectedBatchCount = Number(batches[0].total_batches);

    const consistentBatchTotals = batches.every(
      (batch) =>
        Number(batch.total_batches) === expectedBatchCount
    );

    const allBatchesSuccessful = batches.every(
      (batch) => batch.status === "success"
    );

    const batchNumbersComplete =
      batches.length === expectedBatchCount &&
      batches.every(
        (batch, index) =>
          Number(batch.batch_number) === index + 1
      );

    if (
      !consistentBatchTotals ||
      !allBatchesSuccessful ||
      !batchNumbersComplete
    ) {
      await connection.commit();
      transactionStarted = false;

      return {
        status: "processing",
        message: "Snapshot is incomplete. Waiting for all successful batches.",
      };
    }

    const expectedRecordCount = batches.reduce(
      (sum, batch) => sum + Number(batch.total_records),
      0
    );

    const [stagingCountRows] = await connection.execute(
      `SELECT COUNT(*) AS total_records
       FROM ec_visits_staging
       WHERE sync_id = ?`,
      [syncId]
    );

    const stagingCount = Number(
      (
        stagingCountRows as { total_records: number }[]
      )[0].total_records
    );

    if (
      stagingCount === 0 ||
      stagingCount !== expectedRecordCount
    ) {
      throw new Error(
        `Staging record count mismatch. Expected ${expectedRecordCount}, found ${stagingCount}.`
      );
    }

    // Do not allow an older snapshot to overwrite a newer
    // snapshot that has already been successfully finalized.
    const [newerRunRows] = await connection.execute(
      `SELECT sync_id
       FROM sync_runs
       WHERE source_name = ?
         AND status = 'success'
         AND (
           started_at > ?
           OR (started_at = ? AND id > ?)
         )
       ORDER BY started_at DESC, id DESC
       LIMIT 1
       FOR UPDATE`,
      [
        SOURCE_NAME,
        run.started_at,
        run.started_at,
        run.id,
      ]
    );

    if (
      (newerRunRows as { sync_id: string }[]).length > 0
    ) {
      await connection.execute(
        `UPDATE sync_runs
         SET status = 'failed',
             error_message = ?,
             completed_at = UTC_TIMESTAMP()
         WHERE sync_id = ?`,
        [
          "Snapshot superseded by a newer successfully finalized sync.",
          syncId,
        ]
      );
      await connection.execute(
        `DELETE FROM ec_visits_staging
        WHERE sync_id = ?`,
        [syncId]
        );

      await connection.commit();
      transactionStarted = false;

      return {
        status: "failed",
        message: "This snapshot was superseded by a newer successful snapshot.",
      };
    }

    // Count records already present in the main table.
    // Existing inactive records count as updates, not inserts.
    const [existingCountRows] = await connection.execute(
      `SELECT COUNT(*) AS existing_records
       FROM ec_visits_staging s
       INNER JOIN ec_visits e
         ON e._response_key = s._response_key
       WHERE s.sync_id = ?`,
      [syncId]
    );

    const existingRecords = Number(
      (
        existingCountRows as { existing_records: number }[]
      )[0].existing_records
    );

    const insertedRecords = stagingCount - existingRecords;
    const updatedRecords = existingRecords;

    // Apply the complete snapshot to the main table.
    await connection.execute(
      applySnapshotSql,
      [syncId]
    );

    // Deactivate records that are no longer present
    // in the latest complete spreadsheet snapshot.
    const [deactivationResult] = await connection.execute(
      `UPDATE ec_visits e
       LEFT JOIN ec_visits_staging s
         ON s.sync_id = ?
        AND s._response_key = e._response_key
       SET e.is_active = 0
       WHERE e.is_active = 1
         AND s._response_key IS NULL`,
      [syncId]
    );

    const deactivatedRecords = Number(
      (deactivationResult as QueryResultHeader).affectedRows
    );

    // Calculate a deterministic hash for the complete snapshot.
    const combinedPayloadHash = createHash("sha256")
      .update(
        batches
          .map((batch) => batch.payload_hash)
          .join("|")
      )
      .digest("hex");

    await connection.execute(
      `UPDATE sync_runs
       SET status = 'success',
           total_records = ?,
           inserted_records = ?,
           updated_records = ?,
           deactivated_records = ?,
           payload_hash = ?,
           error_message = NULL,
           completed_at = UTC_TIMESTAMP()
       WHERE sync_id = ?`,
      [
        stagingCount,
        insertedRecords,
        updatedRecords,
        deactivatedRecords,
        combinedPayloadHash,
        syncId,
      ]
    );

    // Staging is temporary. Keep the batch logs for audit,
    // but remove the applied snapshot rows to control storage.
    await connection.execute(
      `DELETE FROM ec_visits_staging
       WHERE sync_id = ?`,
      [syncId]
    );

    await connection.commit();
    transactionStarted = false;

    return {
      status: "success",
      total_records: stagingCount,
      inserted_records: insertedRecords,
      updated_records: updatedRecords,
      deactivated_records: deactivatedRecords,
      message: "Full snapshot synchronized successfully.",
    };
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
      transactionStarted = false;
    }

    throw error;
  } finally {
    if (lockAcquired) {
      try {
        await connection.execute(
          "SELECT RELEASE_LOCK(?)",
          [SNAPSHOT_LOCK_NAME]
        );
      } catch (releaseError) {
        console.error(
          "Failed to release snapshot lock:",
          releaseError
        );
      }
    }

    connection.release();
  }
}

/**
 * Record a failed batch outside the rolled-back transaction.
 * A failed batch can be retried with the same payload.
 */
async function recordFailedBatch(
  syncId: string,
  batchNumber: number,
  totalBatches: number,
  payloadHash: string,
  recordCount: number,
  errorMessage: string
): Promise<void> {
  await db.execute(
    `INSERT INTO sync_batches (
       sync_id,
       batch_number,
       total_batches,
       status,
       payload_hash,
       total_records,
       error_message,
       started_at,
       completed_at
     )
     VALUES (?, ?, ?, 'failed', ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE
       status = IF(
         payload_hash = VALUES(payload_hash),
         'failed',
         status
       ),
       error_message = IF(
         payload_hash = VALUES(payload_hash),
         VALUES(error_message),
         error_message
       ),
       completed_at = IF(
         payload_hash = VALUES(payload_hash),
         UTC_TIMESTAMP(),
         completed_at
       )`,
    [
      syncId,
      batchNumber,
      totalBatches,
      payloadHash,
      recordCount,
      errorMessage.slice(0, 5000),
    ]
  );
}

router.post("/", authenticateSync, async (req, res) => {
  const parsed = syncPayloadSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid sync payload.",
      errors: parsed.error.issues,
    });
  }

  const {
    sync_id,
    batch_number,
    total_batches,
    records,
  } = parsed.data;

  if (batch_number > total_batches) {
    return res.status(400).json({
      success: false,
      message: "batch_number cannot exceed total_batches.",
    });
  }

  const responseKeys = records.map(
    (record) => record["_response_key"]
  );

  if (
    responseKeys.some(
      (key) =>
        typeof key !== "string" ||
        key.trim().length === 0
    )
  ) {
    return res.status(400).json({
      success: false,
      message: "Every record must have a non-empty _response_key.",
    });
  }

  const normalizedKeys = responseKeys as string[];

  if (
    new Set(normalizedKeys).size !== normalizedKeys.length
  ) {
    return res.status(400).json({
      success: false,
      message: "Duplicate _response_key values found in the batch.",
    });
  }

  let values: (string | number | null)[][];

  try {
    values = records.map(getRecordValues);
  } catch (error) {
    return res.status(400).json({
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Invalid record value.",
    });
  }

  const rejectedNbdCount = countRejectedNbd(records);
  if (rejectedNbdCount > 0) {
    console.warn(
      `Sync ${sync_id} batch ${batch_number}: ${rejectedNbdCount} NBD tidak valid disimpan sebagai NULL.`
    );
  }

  const payloadHash = createPayloadHash(records);

  const connection = await db.getConnection();

  let transactionStarted = false;
  let batchWasAccepted = false;
  let duplicateBatch = false;

  try {
    // Create the run if this is its first batch.
    await db.execute(
      `INSERT IGNORE INTO sync_runs (
         sync_id,
         source_name,
         status,
         total_records,
         started_at
       )
       VALUES (?, ?, 'processing', 0, UTC_TIMESTAMP())`,
      [sync_id, SOURCE_NAME]
    );

    await connection.beginTransaction();
    transactionStarted = true;

    // Serialize batches belonging to the same sync.
    const [runRows] = await connection.execute(
      `SELECT id, sync_id, source_name, status, started_at
       FROM sync_runs
       WHERE sync_id = ?
       FOR UPDATE`,
      [sync_id]
    );

    const runs = runRows as SyncRunRow[];

    if (
      runs.length === 0 ||
      runs[0].source_name !== SOURCE_NAME
    ) {
      await connection.rollback();
      transactionStarted = false;

      return res.status(409).json({
        success: false,
        message: "Sync run could not be validated.",
      });
    }

    const run = runs[0];

    const [existingBatchRows] = await connection.execute(
      `SELECT status, payload_hash, total_batches
       FROM sync_batches
       WHERE sync_id = ?
         AND batch_number = ?
       FOR UPDATE`,
      [sync_id, batch_number]
    );

    const existingBatches =
      existingBatchRows as ExistingBatchRow[];

    const existingBatch = existingBatches[0];

    // A successful duplicate batch is safe to acknowledge.
    // We still call finalization afterwards in case a previous
    // finalization attempt failed.
    if (existingBatch) {
      if (
        existingBatch.payload_hash !== payloadHash ||
        Number(existingBatch.total_batches) !== total_batches
      ) {
        await connection.rollback();
        transactionStarted = false;

        return res.status(409).json({
          success: false,
          message: "Batch number already exists with different content.",
        });
      }

      if (existingBatch.status === "success") {
        duplicateBatch = true;
        batchWasAccepted = true;

        await connection.commit();
        transactionStarted = false;
      }
    }

    if (!duplicateBatch) {
      if (run.status === "success") {
        await connection.rollback();
        transactionStarted = false;

        return res.status(409).json({
          success: false,
          message: "This sync run has already been completed.",
          sync_id,
          batch_number,
        });
      }

      if (run.status === "failed") {
        await connection.rollback();
        transactionStarted = false;

        return res.status(409).json({
          success: false,
          message: "This sync run has failed and cannot accept more batches.",
          sync_id,
          batch_number,
        });
      }

      // All batches in the same run must declare the same total.
      const [batchTotalRows] = await connection.execute(
        `SELECT DISTINCT total_batches
         FROM sync_batches
         WHERE sync_id = ?`,
        [sync_id]
      );

      const existingTotals = (
        batchTotalRows as { total_batches: number }[]
      ).map((row) => Number(row.total_batches));

      if (
        existingTotals.some(
          (total) => total !== total_batches
        )
      ) {
        await connection.rollback();
        transactionStarted = false;

        return res.status(409).json({
          success: false,
          message: "total_batches does not match the existing sync run.",
        });
      }

      if (existingBatch) {
        // Retry a previously failed or interrupted batch.
        await connection.execute(
          `UPDATE sync_batches
           SET status = 'processing',
               error_message = NULL,
               started_at = UTC_TIMESTAMP(),
               completed_at = NULL
           WHERE sync_id = ?
             AND batch_number = ?`,
          [sync_id, batch_number]
        );
      } else {
        await connection.execute(
          `INSERT INTO sync_batches (
             sync_id,
             batch_number,
             total_batches,
             status,
             payload_hash,
             total_records,
             started_at
           )
           VALUES (?, ?, ?, 'processing', ?, ?, UTC_TIMESTAMP())`,
          [
            sync_id,
            batch_number,
            total_batches,
            payloadHash,
            records.length,
          ]
        );
      }

      // Insert into staging, not the main table.
      // A duplicate response key across different batches
      // causes the transaction to fail rather than silently
      // overwriting another staging record.
      for (let index = 0; index < records.length; index++) {
        await connection.execute(
          stagingInsertSql,
          [sync_id, ...values[index]]
        );
      }

      await connection.execute(
        `UPDATE sync_batches
         SET status = 'success',
             total_records = ?,
             inserted_records = 0,
             updated_records = 0,
             error_message = NULL,
             completed_at = UTC_TIMESTAMP()
         WHERE sync_id = ?
           AND batch_number = ?`,
        [
          records.length,
          sync_id,
          batch_number,
        ]
      );

      batchWasAccepted = true;

      await connection.commit();
      transactionStarted = false;
    }
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
      transactionStarted = false;
    }

    const errorMessage =
      error instanceof Error
        ? error.message
        : "Unknown sync error";

    console.error(
      "EC visit staging batch failed:",
      error
    );

    try {
      await recordFailedBatch(
        sync_id,
        batch_number,
        total_batches,
        payloadHash,
        records.length,
        errorMessage
      );
    } catch (logError) {
      console.error(
        "Failed to record failed staging batch:",
        logError
      );
    }

    return res.status(500).json({
      success: false,
      message: "EC visit staging batch synchronization failed.",
      sync_id,
      batch_number,
    });
  } finally {
    connection.release();
  }

  if (!batchWasAccepted) {
    return res.status(500).json({
      success: false,
      message: "Batch was not accepted.",
      sync_id,
      batch_number,
    });
  }

  // Try finalization after every accepted batch.
  // This also supports retrying the last batch after a
  // previous finalization failure.
  try {
    const finalization = await finalizeSyncIfComplete(sync_id);

    return res.json({
      success: finalization.status !== "failed",
      duplicate: duplicateBatch,
      sync_id,
      batch_number,
      total_batches,
      batch_records: records.length,
      sync_completed: finalization.status === "success",
      sync_status: finalization.status,
      finalization,
    });
  } catch (error) {
    console.error(
      "EC visit snapshot finalization failed:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Batch was staged, but snapshot finalization failed.",
      sync_id,
      batch_number,
      retryable: true,
    });
  }
});

export default router;
