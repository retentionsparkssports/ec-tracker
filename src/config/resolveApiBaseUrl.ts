interface ApiEnv {
  PROD?: boolean;
  VITE_API_BASE_URL?: string;
  /** Fallback khusus dev; di build produksi harus undefined (dibuang oleh bundler). */
  devFallback?: string;
}

/**
 * Alamat API. Di build produksi VITE_API_BASE_URL wajib diisi (nilainya di-inline ke bundle
 * saat build) dan tidak ada fallback. Di mode dev, fallback dari pemanggil boleh dipakai.
 */
export function resolveApiBaseUrl(env: ApiEnv): string {
  const value = (env.VITE_API_BASE_URL ?? '').trim();

  if (env.PROD) {
    if (!value) {
      throw new Error(
        'VITE_API_BASE_URL wajib diisi saat build produksi (alamat backend API).'
      );
    }
    return value;
  }

  const result = value || env.devFallback;

  if (!result) {
    throw new Error('VITE_API_BASE_URL belum diisi.');
  }

  return result;
}
