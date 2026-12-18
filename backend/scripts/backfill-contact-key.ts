/**
 * Mengisi ec_task_clicks.contact_key dari baris ec_visits dengan _response_key yang sama
 * (termasuk is_active = 0), memakai fungsi yang sama dengan server.
 *
 *   cd backend && npx tsx scripts/backfill-contact-key.ts            # DRY-RUN, tidak menulis apa pun
 *   cd backend && npx tsx scripts/backfill-contact-key.ts --apply    # menulis contact_key (NULL -> nilai)
 *
 * Skrip ini tidak pernah menghapus baris dan tidak menyentuh kolom selain contact_key.
 * Yang tidak bisa diselesaikan (yatim, identitas kosong, kalah konflik) dibiarkan NULL dan
 * dicetak (maksimal 50 baris per kategori); migrasi 012 akan menolak NOT NULL sampai semuanya
 * diselesaikan manual.
 */
import { RowDataPacket } from "mysql2";
import { db } from "../src/config/database";
import {
  CONTACT_KEY_COLUMNS_SQL,
  ContactKeySource,
  computeContactKey,
} from "../src/utils/contactKey";
import { pickPreferredClick } from "../src/utils/taskClicks";

const CHUNK_SIZE = 500;

interface ClickRow extends RowDataPacket {
  id: number;
  ec_account_id: number;
  ec_name: string | null;
  trial_response_key: string;
  task_type: string;
  contact_key: string | null;
  class_date: string;
  clicked_date: string;
  created_at: string;
}

interface VisitRow extends RowDataPacket, ContactKeySource {
  _response_key: string;
  EC: string | null;
  is_active: number;
  ClassDateFormatted: string | null;
}

type Resolved = {
  click: ClickRow;
  contactKey: string;
};

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

const placeholders = (items: unknown[]) => items.map(() => "?").join(", ");

/** Maksimal baris per kategori yang dicetak; sisanya hanya dihitung. */
const MAX_LISTED_ROWS = 50;

/** Tanpa nomor HP dan nama anak: hanya data klik dan awal kunci booking. */
function describe(click: ClickRow): string {
  return (
    `id=${click.id} ec_account_id=${click.ec_account_id} task_type=${click.task_type} ` +
    `class_date=${click.class_date} clicked_date=${click.clicked_date} ` +
    `created_at=${click.created_at.slice(0, 19)} ` +
    `trial_response_key=${click.trial_response_key.slice(0, 12)}`
  );
}

function printRows(title: string, rows: ClickRow[]): void {
  if (rows.length === 0) return;
  console.log(`\n=== ${title.toUpperCase()} (${rows.length} baris) ===`);
  rows.slice(0, MAX_LISTED_ROWS).forEach((click) => console.log(`  ${describe(click)}`));
  if (rows.length > MAX_LISTED_ROWS) {
    console.log(
      `  ... ${MAX_LISTED_ROWS} pertama dicetak dari total ${rows.length} baris ` +
        `(${rows.length - MAX_LISTED_ROWS} lainnya tidak dicetak).`
    );
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== "--apply");
  if (unknown.length > 0) {
    throw new Error(`Argumen tidak dikenal: ${unknown.join(" ")} (hanya --apply yang didukung)`);
  }
  const apply = args.includes("--apply");

  console.log(
    apply
      ? "MODE: --apply (akan menulis contact_key)"
      : "MODE: DRY-RUN (tidak ada yang ditulis; tambahkan --apply untuk menulis)"
  );
  console.log(
    `Database: ${process.env.DB_NAME ?? "(DB_NAME tidak diatur)"} @ ${process.env.DB_HOST ?? "127.0.0.1"}`
  );

  const [clicks] = await db.execute<ClickRow[]>(
    `SELECT
       c.id,
       c.ec_account_id,
       a.ec_name,
       c.trial_response_key,
       c.task_type,
       c.contact_key,
       DATE_FORMAT(c.class_date, '%Y-%m-%d') AS class_date,
       DATE_FORMAT(c.clicked_date, '%Y-%m-%d') AS clicked_date,
       DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i:%s.%f') AS created_at
     FROM ec_task_clicks c
     LEFT JOIN ec_accounts a ON a.id = c.ec_account_id
     ORDER BY c.id`
  );

  // Baris ec_visits untuk setiap klik, termasuk yang nonaktif.
  const visitsByKey = new Map<string, VisitRow>();
  const trialKeys = [...new Set(clicks.map((click) => click.trial_response_key))];
  for (const keys of chunk(trialKeys, CHUNK_SIZE)) {
    const [rows] = await db.execute<VisitRow[]>(
      `SELECT \`_response_key\`, \`EC\`, is_active,
         ${CONTACT_KEY_COLUMNS_SQL},
         DATE_FORMAT(\`ClassDate\`, '%Y-%m-%d') AS ClassDateFormatted
       FROM ec_visits
       WHERE \`_response_key\` IN (${placeholders(keys)})`,
      keys
    );
    for (const row of rows) visitsByKey.set(row._response_key, row);
  }

  // ClassDate baris AKTIF per (EC, identitas), untuk aturan pemenang konflik.
  const activeClassDates = new Map<string, Set<string>>();
  const ecNames = [...new Set(clicks.map((click) => click.ec_name).filter((n): n is string => !!n))];
  for (const names of chunk(ecNames, CHUNK_SIZE)) {
    const [rows] = await db.execute<VisitRow[]>(
      `SELECT \`_response_key\`, \`EC\`, is_active,
         ${CONTACT_KEY_COLUMNS_SQL},
         DATE_FORMAT(\`ClassDate\`, '%Y-%m-%d') AS ClassDateFormatted
       FROM ec_visits
       WHERE is_active = 1 AND \`EC\` IN (${placeholders(names)})`,
      names
    );
    for (const row of rows) {
      const key = computeContactKey(row);
      if (!key || !row.ClassDateFormatted) continue;
      const mapKey = `${row.EC}\u0000${key}`;
      const dates = activeClassDates.get(mapKey) ?? new Set<string>();
      dates.add(row.ClassDateFormatted);
      activeClassDates.set(mapKey, dates);
    }
  }

  const orphans: ClickRow[] = [];
  const ecMismatches: ClickRow[] = [];
  const emptyIdentities: ClickRow[] = [];
  const keyMismatches: ClickRow[] = [];
  const resolved: Resolved[] = [];

  for (const click of clicks) {
    const visit = visitsByKey.get(click.trial_response_key);
    if (!visit) {
      orphans.push(click);
      continue;
    }
    if (!click.ec_name || visit.EC !== click.ec_name) {
      ecMismatches.push(click);
      continue;
    }
    const contactKey = computeContactKey(visit);
    if (!contactKey) {
      emptyIdentities.push(click);
      continue;
    }
    if (click.contact_key !== null && click.contact_key !== contactKey) {
      keyMismatches.push(click);
      continue;
    }
    resolved.push({ click, contactKey });
  }

  // Konflik: lebih dari satu klik untuk (akun, identitas, jenis) yang sama.
  const groups = new Map<string, Resolved[]>();
  for (const item of resolved) {
    const groupKey = `${item.click.ec_account_id}\u0000${item.contactKey}\u0000${item.click.task_type}`;
    const group = groups.get(groupKey) ?? [];
    group.push(item);
    groups.set(groupKey, group);
  }

  const losers = new Set<number>();
  const conflictGroups: { header: string; lines: string[] }[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const { click: first, contactKey } = group[0];
    const dates = activeClassDates.get(`${first.ec_name}\u0000${contactKey}`) ?? new Set<string>();
    const winner = pickPreferredClick(
      group.map((item) => item.click),
      dates
    );
    const lines = group.map((item) => {
      const isWinner = item.click.id === winner.id;
      if (!isWinner) losers.add(item.click.id);
      return `    ${isWinner ? "MENANG" : "KALAH "} ${describe(item.click)}` +
        ` contact_key_sudah_terisi=${item.click.contact_key !== null ? "ya" : "tidak"}`;
    });
    conflictGroups.push({
      header:
        `  Grup ec_account_id=${first.ec_account_id} task_type=${first.task_type} ` +
        `ClassDate aktif=[${[...dates].join(", ") || "tidak ada baris aktif"}]`,
      lines,
    });
  }

  const alreadySet = resolved.filter((item) => item.click.contact_key !== null);
  const toWrite = resolved.filter(
    (item) => item.click.contact_key === null && !losers.has(item.click.id)
  );
  // Baris yang contact_key-nya NULL dan tidak akan ditulis skrip ini (menghalangi migrasi 012).
  const stillNull = clicks.filter((click) => click.contact_key === null).length - toWrite.length;

  console.log("\n=== RINGKASAN ===");
  console.log(`Total klik                         : ${clicks.length}`);
  console.log(`Sudah terisi dan benar             : ${alreadySet.length}`);
  console.log(`Akan ditulis                       : ${toWrite.length}`);
  console.log(`Klik yatim (tanpa baris ec_visits) : ${orphans.length}`);
  console.log(`EC baris tidak cocok dengan akun   : ${ecMismatches.length}`);
  console.log(`Identitas kosong (nomor/nama/TimeStamp): ${emptyIdentities.length}`);
  console.log(`contact_key terisi tapi berbeda    : ${keyMismatches.length}`);
  console.log(`Konflik (grup / baris yang kalah)  : ${conflictGroups.length} / ${losers.size}`);
  console.log(`Tetap NULL setelah ini             : ${stillNull}`);

  printRows("Klik yatim (tidak ada baris ec_visits)", orphans);
  printRows("EC tidak cocok (klik milik akun lain dari pemilik baris ec_visits)", ecMismatches);
  printRows("Identitas kosong (nomor, nama anak, atau TimeStamp)", emptyIdentities);
  printRows("contact_key terisi tapi berbeda dari hitungan ulang (tidak disentuh)", keyMismatches);

  if (conflictGroups.length > 0) {
    const totalConflictRows = conflictGroups.reduce((sum, group) => sum + group.lines.length, 0);
    console.log(
      `\n=== KONFLIK (${conflictGroups.length} grup, ${totalConflictRows} baris) ===\n` +
        "  MENANG = akan ditulis (jika contact_key masih NULL); KALAH = tidak ditulis dan tidak dihapus."
    );
    let printed = 0;
    for (const group of conflictGroups) {
      if (printed >= MAX_LISTED_ROWS) break;
      console.log(group.header);
      for (const line of group.lines) {
        if (printed >= MAX_LISTED_ROWS) break;
        console.log(line);
        printed += 1;
      }
    }
    if (totalConflictRows > MAX_LISTED_ROWS) {
      console.log(
        `  ... ${MAX_LISTED_ROWS} pertama dicetak dari total ${totalConflictRows} baris ` +
          `(${totalConflictRows - MAX_LISTED_ROWS} lainnya tidak dicetak).`
      );
    }
  }

  if (stillNull > 0 || losers.size > 0 || keyMismatches.length > 0) {
    console.log(
      "\nMigrasi 012 akan GAGAL atau memakai data yang salah sampai tidak ada contact_key NULL, " +
        "konflik, atau contact_key yang berbeda dari hitungan ulang. Selesaikan baris di atas " +
        "secara manual (skrip ini tidak menghapus apa pun)."
    );
  }

  if (!apply) {
    console.log("\nDRY-RUN selesai. Tidak ada yang ditulis.");
    return;
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    let written = 0;
    for (const { click, contactKey } of toWrite) {
      const [result] = await connection.execute(
        `UPDATE ec_task_clicks SET contact_key = ? WHERE id = ? AND contact_key IS NULL`,
        [contactKey, click.id]
      );
      written += (result as { affectedRows: number }).affectedRows;
    }
    if (written !== toWrite.length) {
      throw new Error(`Ditulis ${written} baris, seharusnya ${toWrite.length}. Dibatalkan.`);
    }
    await connection.commit();
    console.log(`\n--apply selesai: ${written} baris contact_key ditulis.`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

main()
  .catch((error) => {
    console.error("Backfill gagal:", error);
    process.exitCode = 1;
  })
  .finally(() => db.end());
