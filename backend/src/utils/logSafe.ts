/**
 * Kode error yang aman dicetak ke log (mis. "ER_DUP_ENTRY"). Tidak pernah mengembalikan
 * pesan, SQL, atau parameter, yang bisa memuat data pribadi atau kredensial.
 */
export function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && code.length > 0 ? code : "unknown";
}
