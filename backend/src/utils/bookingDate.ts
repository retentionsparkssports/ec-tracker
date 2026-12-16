/** NBD (New Booking Date) adalah dasar tanggal booking; TimeStamp dipakai jika NBD kosong. */
export function resolveBookingDate(
  nbd: string | null,
  timeStamp: string | null
): string | null {
  return nbd ?? timeStamp;
}
