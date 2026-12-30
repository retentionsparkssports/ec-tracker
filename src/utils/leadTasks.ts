import { LeadClick, LeadClickType, LeadTask } from '../types/ec';
import { daysBetween } from './dateUtils';
import { TaskButton } from './taskStatus';
import { cleanPart, formatBrand } from './taskCardDisplay';

/**
 * Jendela tiap tombol FU Leads dalam hari ke-n (hari ini - tanggal FTS WIB), inklusif.
 * Sama dengan backend (LEAD_FU_WINDOWS).
 */
export const LEAD_FU_WINDOWS: Record<LeadClickType, { from: number; to: number }> = {
  leads_fu_h1: { from: 1, to: 2 },
  leads_fu_h3: { from: 3, to: 4 },
  leads_fu_h5: { from: 5, to: 6 },
};

/** Leads tampil untuk H+1 sampai H+6; H+0 belum ada tugas. */
export const LEAD_WINDOW_MIN_DAY = 1;
export const LEAD_WINDOW_MAX_DAY = 6;

export interface LeadCardData {
  lead: LeadTask;
  day: number; // hari ini - tanggal FTS
  buttons: TaskButton[];
}

export interface LeadSummary {
  /** Tugas aktif yang belum diklik (badge BottomNav dan toggle). */
  taskCount: number;
  /** Jumlah kartu yang tampil; tiap kartu tepat satu tugas aktif. */
  cardCount: number;
}

/** Klik Leads tidak dibandingkan dengan tanggal apa pun: kuncinya sudah memuat FTS. */
export function findLeadClick(lead: LeadTask, type: LeadClickType): LeadClick | null {
  return lead.clicks.find((click) => click.taskType === type) ?? null;
}

/**
 * Tombol yang jendelanya sudah mulai: sedang berjalan (todo, atau done bila diklik)
 * atau sudah lewat (missed bila tidak diklik). Jendela yang belum sampai tidak ditampilkan.
 */
export function getLeadButtons(lead: LeadTask, todayStr: string): TaskButton[] {
  const day = daysBetween(lead.ftsDate, todayStr);

  return (Object.keys(LEAD_FU_WINDOWS) as LeadClickType[])
    .filter((type) => day >= LEAD_FU_WINDOWS[type].from)
    .map((type) => {
      const click = findLeadClick(lead, type);
      const running = day <= LEAD_FU_WINDOWS[type].to;
      const state: TaskButton['state'] = click ? 'done' : running ? 'todo' : 'missed';
      return { type, state, click, canUndo: running };
    });
}

/** FTS terbaru paling atas. Leads di luar H+1..H+6 tidak ditampilkan. */
export function buildLeadCards(leads: LeadTask[], todayStr: string): LeadCardData[] {
  return leads
    .map((lead) => ({
      lead,
      day: daysBetween(lead.ftsDate, todayStr),
      buttons: getLeadButtons(lead, todayStr),
    }))
    .filter((card) => card.day >= LEAD_WINDOW_MIN_DAY && card.day <= LEAD_WINDOW_MAX_DAY)
    .sort((a, b) => b.lead.fts.localeCompare(a.lead.fts) || a.lead.id.localeCompare(b.lead.id));
}

export function summarizeLeadCards(cards: LeadCardData[]): LeadSummary {
  return {
    taskCount: cards.reduce(
      (sum, card) => sum + card.buttons.filter((button) => button.state === 'todo').length,
      0
    ),
    cardCount: cards.length,
  };
}

/** Tanggal lahir "4 Maret 2022" (tanpa nama hari); teks yang bukan YYYY-MM-DD ditampilkan apa adanya. */
function formatBirthDate(dob: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dob);
  if (!match) return dob;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
}

/** "nama anak · tanggal lahir"; bagian kosong dilewati, "-" bila keduanya kosong. */
export function formatChildDobLine(
  childName: string | null | undefined,
  dob: string | null | undefined
): string {
  const child = cleanPart(childName);
  const birth = cleanPart(dob);
  const parts = [child, birth ? formatBirthDate(birth) : ''].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : '-';
}

/** Nilai BU "kosong" khusus Leads: "Belum Pilih" (tanpa beda huruf besar/kecil) selain kosong dan "-". */
function cleanLeadBu(value: string | null | undefined): string {
  const text = cleanPart(value);
  return text.toLowerCase() === 'belum pilih' ? '' : text;
}

/**
 * "Sparks {BU} · {Center}". Hanya bagian yang ada yang ditampilkan; string kosong bila
 * keduanya kosong (kartu tidak merender baris). Awalan "Sparks" tidak diulang.
 */
export function formatLeadFooter(lead: Pick<LeadTask, 'sparks' | 'center'>): string {
  return [formatBrand(cleanLeadBu(lead.sparks)), cleanPart(lead.center)]
    .filter(Boolean)
    .join(' · ');
}

/** "{n} tugas di {n} kartu", n = jumlah kartu yang tampil. */
export function formatLeadSummary({ cardCount }: LeadSummary): string {
  return `${cardCount} tugas di ${cardCount} kartu`;
}
