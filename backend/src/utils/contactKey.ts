import { createHash } from "node:crypto";

/**
 * Kolom ec_visits yang membentuk identitas booking. Dipakai di setiap query yang
 * menghitung contact_key (GET/POST/DELETE tugas dan skrip backfill) supaya
 * TimeStamp selalu diformat oleh MySQL, bukan oleh zona waktu JavaScript.
 */
export const CONTACT_KEY_COLUMNS_SQL = `\`Number\`, \`Child\`, \`BU\`,
         DATE_FORMAT(\`TimeStamp\`, '%Y-%m-%d %H:%i:%s') AS TimeStampFull`;

export interface ContactKeySource {
  Number: string | null;
  Child: string | null;
  BU: string | null;
  /** DATE_FORMAT(TimeStamp, '%Y-%m-%d %H:%i:%s'), atau null jika TimeStamp kosong. Wajib untuk identitas. */
  TimeStampFull: string | null;
}

/**
 * Digit saja; awalan 0 dan 8 menjadi 62. Logikanya sama dengan normalizePhoneNumber di
 * src/utils/leadIdentityUtils.ts (dijaga oleh test paritas). Sengaja BUKAN
 * getValidIndonesianWhatsappNumber: validator itu mengembalikan null untuk nomor tidak valid.
 */
export function normalizeContactPhone(rawPhone: string | null | undefined): string {
  if (!rawPhone) return "";

  const digitsOnly = rawPhone.trim().replace(/\D/g, "");
  if (!digitsOnly) return "";

  if (digitsOnly.startsWith("62")) return digitsOnly;
  if (digitsOnly.startsWith("0")) return `62${digitsOnly.slice(1)}`;
  if (digitsOnly.startsWith("8")) return `62${digitsOnly}`;

  return digitsOnly;
}

/**
 * sha256 hex dari `nomor|anak|BU|TimeStamp`: nomor ternormalisasi, nama anak di-trim dan
 * huruf kecil, BU di-trim. ClassDate sengaja tidak ikut agar reschedule tidak mengubah identitas.
 * Mengembalikan null jika nomor, nama anak, atau TimeStamp kosong (null, "", atau hanya spasi):
 * identitas tidak boleh dibuat. BU boleh kosong.
 */
export function computeContactKey(source: ContactKeySource): string | null {
  const phone = normalizeContactPhone(source.Number);
  const child = (source.Child ?? "").trim().toLowerCase();
  const timeStamp = (source.TimeStampFull ?? "").trim();
  if (!phone || !child || !timeStamp) return null;

  const bu = (source.BU ?? "").trim();

  return createHash("sha256")
    .update(`${phone}|${child}|${bu}|${timeStamp}`)
    .digest("hex");
}

/** Kolom ec_visits untuk kunci Leads; FTS diformat oleh MySQL (nilai tersimpan, WIB). */
export const LEAD_KEY_COLUMNS_SQL = `\`Number\`, \`BU\`,
         DATE_FORMAT(\`FTS\`, '%Y-%m-%d %H:%i:%s') AS FTSFull`;

export interface LeadKeySource {
  Number: string | null;
  BU: string | null;
  /** DATE_FORMAT(FTS, '%Y-%m-%d %H:%i:%s'), atau null jika FTS kosong. */
  FTSFull: string | null;
}

/**
 * Kunci klik Leads: sha256 hex dari `lead:nomor|BU|FTS`. Nomor dinormalkan sama dengan
 * Booking; nama anak sengaja tidak ikut sehingga mengisinya belakangan tidak mengubah kunci.
 * Awalan "lead:" memisahkan ruang kunci dari Booking. Hash tetap 64 karakter agar muat di
 * kolom contact_key CHAR(64). Null bila nomor atau FTS kosong.
 */
export function computeLeadKey(source: LeadKeySource): string | null {
  const phone = normalizeContactPhone(source.Number);
  const fts = (source.FTSFull ?? "").trim();
  if (!phone || !fts) return null;

  const bu = (source.BU ?? "").trim();

  return createHash("sha256").update(`lead:${phone}|${bu}|${fts}`).digest("hex");
}
