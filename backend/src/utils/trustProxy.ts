/** Jumlah hop proxy tepercaya dari env TRUST_PROXY_HOPS. Tidak valid/negatif/bukan angka: 1. */
export function parseTrustProxyHops(raw: string | undefined): number {
  const DEFAULT_HOPS = 1;
  if (raw === undefined) return DEFAULT_HOPS;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return DEFAULT_HOPS;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : DEFAULT_HOPS;
}
