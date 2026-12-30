export interface ClickCandidate {
  id: number;
  contact_key: string | null;
  task_type: string;
  class_date: string | null; // YYYY-MM-DD; NULL untuk klik Leads (tidak pernah dipakai Booking)
  created_at: string; // 'YYYY-MM-DD HH:MM:SS.ffffff', bisa dibandingkan sebagai teks
}

function isNewer(a: ClickCandidate, b: ClickCandidate): boolean {
  return a.created_at > b.created_at || (a.created_at === b.created_at && a.id > b.id);
}

function newest<T extends ClickCandidate>(clicks: T[]): T {
  return clicks.reduce((best, click) => (isNewer(click, best) ? click : best));
}

/**
 * Memilih satu klik dari beberapa klik untuk (akun, identitas, jenis) yang sama:
 * yang class_date-nya sama dengan ClassDate baris aktif; jika tidak ada, yang created_at terbaru.
 */
export function pickPreferredClick<T extends ClickCandidate>(
  clicks: T[],
  activeClassDates: ReadonlySet<string>
): T {
  const matching = clicks.filter(
    (click) => click.class_date !== null && activeClassDates.has(click.class_date)
  );
  return newest(matching.length > 0 ? matching : clicks);
}

/** Klik yang contact_key-nya NULL (belum di-backfill) tidak pernah cocok dengan kartu mana pun. */
export function groupClicksByContactKey<T extends ClickCandidate>(
  clicks: T[]
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const click of clicks) {
    if (!click.contact_key) continue;
    const group = groups.get(click.contact_key) ?? [];
    group.push(click);
    groups.set(click.contact_key, group);
  }
  return groups;
}

/** Klik untuk satu kartu: maksimal satu per jenis tombol. */
export function selectClicksForTrial<T extends ClickCandidate>(
  clicksForContact: T[] | undefined,
  trialClassDate: string
): T[] {
  const byType = new Map<string, T[]>();
  for (const click of clicksForContact ?? []) {
    const group = byType.get(click.task_type) ?? [];
    group.push(click);
    byType.set(click.task_type, group);
  }

  const activeClassDates = new Set([trialClassDate]);
  return [...byType.values()].map((group) => pickPreferredClick(group, activeClassDates));
}
