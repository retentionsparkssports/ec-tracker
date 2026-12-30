export type AttendanceStatus = "Hadir" | "Tidak Hadir" | "Menunggu Trial" | null;

export function getTodayJakartaDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function normalizeAttendance(
  value: string | number | boolean | null,
  classDate: string | null,
  today: string = getTodayJakartaDate()
): AttendanceStatus {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (["hadir", "1", "true", "yes", "ya"].includes(normalized)) return "Hadir";
  if (["tidak hadir", "tidakhadir"].includes(normalized)) return "Tidak Hadir";
  // "belum hadir" adalah alias lama, dipertahankan selama masa transisi.
  if (["menunggu trial", "belum hadir"].includes(normalized)) return "Menunggu Trial";

  if (value === null) return null;

  if (
    normalized === "" ||
    ["0", "false", "no", "tidak"].includes(normalized)
  ) {
    if (
      classDate !== null &&
      isValidCalendarDate(classDate) &&
      isValidCalendarDate(today) &&
      classDate < today
    ) {
      return "Tidak Hadir";
    }
    return "Menunggu Trial";
  }

  return null;
}

export function isUpcomingQueue(
  attendance: AttendanceStatus,
  classDate: string,
  today: string = getTodayJakartaDate(),
  sourceValue: string | number | boolean | null = null
): boolean {
  // Menunggu Trial is always visible in Upcoming, even when ClassDate has passed
  // (Apps Script converts it to Tidak Hadir on the next sync).
  if (attendance === "Menunggu Trial") return true;
  if (attendance !== null) return false;

  // Legacy NULL rows: only queued when the source is truly NULL and the date
  // is valid and not yet past.
  if (sourceValue !== null) return false;
  if (!isValidCalendarDate(classDate) || !isValidCalendarDate(today)) return false;

  return classDate >= today;
}
