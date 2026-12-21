/**
 * Validasi APP_URL untuk produksi. Mengembalikan pesan error (tanpa nilai env),
 * atau null bila aman. Di luar produksi tidak ada batasan.
 */
export function validateAppUrlForProduction(
  nodeEnv: string | undefined,
  appUrl: string | undefined
): string | null {
  if (nodeEnv !== "production") return null;

  const value = (appUrl ?? "").trim();

  if (!value) {
    return "APP_URL wajib diisi di produksi (URL frontend untuk CORS).";
  }

  if (/localhost|127\.0\.0\.1/i.test(value)) {
    return "APP_URL di produksi tidak boleh menunjuk ke localhost atau 127.0.0.1.";
  }

  return null;
}
