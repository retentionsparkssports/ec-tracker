import { describe, expect, it } from 'vitest';
import { resolveBookingDate } from '../../backend/src/utils/bookingDate';
import { BookingClickType, TaskTrial, TaskType } from '../types/ec';
import {
  TaskState,
  buildTaskCards,
  filterActiveTaskCards,
  formatDayLabel,
  formatTaskSummary,
  getTaskButtons,
  summarizeTasks,
} from './taskStatus';
import { buildTaskMessage, buildWhatsappUrl } from './whatsappUtils';

const TODAY = '2026-12-16';

function dateAt(daysUntil: number): string {
  return new Date(Date.UTC(2026, 11, 16 + daysUntil)).toISOString().slice(0, 10);
}

function makeTrial(daysUntil: number, overrides: Partial<TaskTrial> = {}): TaskTrial {
  return {
    id: `sha256:${daysUntil}`,
    ecId: '1',
    childName: 'Ani',
    parentName: 'Dewi',
    parentWhatsapp: '081288341120',
    businessUnit: 'Sparks',
    centerName: 'PIK',
    trialDate: dateAt(daysUntil),
    trialTime: '15:30',
    attendance: 'Menunggu Trial',
    waConfirm: null,
    nbd: null,
    timeStamp: null,
    bookingDate: dateAt(daysUntil - 30),
    isCancelled: false,
    clicks: [],
    ...overrides,
  };
}

function click(taskType: BookingClickType, classDate: string) {
  return { taskType, classDate, clickedDate: TODAY };
}

function stateOf(trial: TaskTrial, type: TaskType): TaskState | undefined {
  return getTaskButtons(trial, TODAY).find((button) => button.type === type)?.state;
}

const DAYS = [4, 3, 2, 1, 0, -1, -13, -14];
const EXPECTED: Record<Exclude<TaskType, 'fu_after_trial' | 'h0_reminder'>, TaskState[]> = {
  wa_confirm: ['todo', 'todo', 'todo', 'todo', 'todo', 'missed', 'missed', 'missed'],
  book_confirm: ['todo', 'todo', 'todo', 'todo', 'todo', 'missed', 'missed', 'missed'],
  h3_reminder: ['locked', 'todo', 'todo', 'todo', 'todo', 'missed', 'missed', 'missed'],
  // Hari H (d=0) tanpa klik H-1: Terlewat, digantikan tombol Hari H Reminder.
  h1_reminder: ['locked', 'locked', 'locked', 'todo', 'missed', 'missed', 'missed', 'missed'],
};

describe('getTaskButtons', () => {
  describe.each(Object.keys(EXPECTED) as (keyof typeof EXPECTED)[])('%s', (type) => {
    it.each(DAYS.map((d, i) => [d, EXPECTED[type][i]] as const))(
      'd=%i without click is %s',
      (d, expected) => {
        expect(stateOf(makeTrial(d), type)).toBe(expected);
      }
    );

    it.each(DAYS)('done wins at d=%i', (d) => {
      const done =
        type === 'wa_confirm'
          ? { waConfirm: 'Sudah' }
          : { clicks: [click(type, dateAt(d))] };
      expect(stateOf(makeTrial(d, done), type)).toBe('done');
    });
  });

  it('shows H-3 only when booked at least 7 days before ClassDate', () => {
    expect(stateOf(makeTrial(3, { bookingDate: dateAt(3 - 7) }), 'h3_reminder')).toBe('todo');
    expect(stateOf(makeTrial(3, { bookingDate: dateAt(3 - 6) }), 'h3_reminder')).toBeUndefined();
  });

  it('hides H-1 when booked on the same day as ClassDate', () => {
    expect(stateOf(makeTrial(1, { bookingDate: dateAt(1) }), 'h1_reminder')).toBeUndefined();
    expect(stateOf(makeTrial(1, { bookingDate: dateAt(0) }), 'h1_reminder')).toBe('todo');
  });

  it.each([
    ['NBD same day, older TimeStamp', dateAt(1), dateAt(-20), undefined],
    ['NBD empty, TimeStamp same day', null, dateAt(1), undefined],
    ['NBD one day before, TimeStamp same day', dateAt(0), dateAt(1), 'todo'],
    ['NBD empty, TimeStamp one day before', null, dateAt(0), 'todo'],
  ] as const)('H-1 visibility: %s', (_name, nbd, timeStamp, expected) => {
    const trial = makeTrial(1, { bookingDate: resolveBookingDate(nbd, timeStamp) });
    expect(stateOf(trial, 'h1_reminder')).toBe(expected);
  });

  it('uses NBD as booking date and falls back to TimeStamp when NBD is empty', () => {
    const oldTimeStamp = dateAt(-20);
    const withNbd = makeTrial(3, { bookingDate: resolveBookingDate(dateAt(0), oldTimeStamp) });
    const withoutNbd = makeTrial(3, { bookingDate: resolveBookingDate(null, oldTimeStamp) });
    expect(stateOf(withNbd, 'h3_reminder')).toBeUndefined();
    expect(stateOf(withoutNbd, 'h3_reminder')).toBe('todo');
  });

  it('hides H-3 and H-1 when there is no booking date at all', () => {
    expect(
      getTaskButtons(makeTrial(1, { bookingDate: null }), TODAY).map((b) => b.type)
    ).toEqual(['wa_confirm', 'book_confirm']);
  });

  it.each([
    ['Sudah', 'done'],
    [' SUDAH ', 'done'],
    ['Sent', 'todo'],
    ['Delivered', 'todo'],
    ['Replied', 'todo'],
    ['Error', 'todo'],
    [null, 'todo'],
  ] as const)('WAConfirm %j is %s', (waConfirm, expected) => {
    expect(stateOf(makeTrial(1, { waConfirm }), 'wa_confirm')).toBe(expected);
  });

  it('resets reminder clicks on reschedule but keeps Book Confirm', () => {
    const oldDate = dateAt(-5);
    const clicks = (
      ['book_confirm', 'h3_reminder', 'h1_reminder'] as const
    ).map((type) => click(type, oldDate));
    const trial = makeTrial(1, { clicks });

    expect(stateOf(trial, 'book_confirm')).toBe('done');
    expect(stateOf(trial, 'h3_reminder')).toBe('todo');
    expect(stateOf(trial, 'h1_reminder')).toBe('todo');
  });

  it('no longer shows FU Setelah Trial in Tugas (moved to Hasil)', () => {
    for (const d of DAYS) {
      expect(stateOf(makeTrial(d), 'fu_after_trial')).toBeUndefined();
    }
  });

  it('has no buttons for Cancelled', () => {
    expect(getTaskButtons(makeTrial(1, { isCancelled: true }), TODAY)).toEqual([]);
  });
});

describe('cards and summary', () => {
  const allDone = (d: number) =>
    makeTrial(d, {
      id: `done${d}`,
      waConfirm: 'Sudah',
      clicks: [
        click('book_confirm', dateAt(d)),
        click('h3_reminder', dateAt(d)),
        click('h1_reminder', dateAt(d)),
      ],
    });

  const cards = buildTaskCards(
    [
      makeTrial(0, { id: 'cancelled', isCancelled: true }),
      allDone(0),
      makeTrial(9, { id: 'red9' }),
      makeTrial(-2, { id: 'red-2' }),
      makeTrial(2, { id: 'red2' }),
      allDone(5),
    ],
    TODAY
  );

  it('sorts red cards first, then nearest ClassDate, Cancelled last', () => {
    expect(cards.map((card) => card.trial.id)).toEqual([
      'red2', 'red9', 'done0', 'red-2', 'done5', 'cancelled',
    ]);
  });

  it('counts red buttons and the cards that have them', () => {
    // red2: WA, Book, H-3. red9: WA, Book. red-2 tidak punya tombol merah lagi (FU pindah ke Hasil).
    const summary = summarizeTasks(cards);
    expect(summary).toEqual({ taskCount: 5, cardCount: 2 });
    expect(formatTaskSummary(summary)).toBe('5 tugas di 2 kartu');
  });

  it('formats day labels', () => {
    expect([3, 0, -2].map(formatDayLabel)).toEqual(['H-3', 'Hari Ini', 'H+2']);
  });
});

describe('WhatsApp task messages', () => {
  it('matches the approved templates exactly', () => {
    expect(buildTaskMessage('wa_confirm', makeTrial(2), TODAY)).toBe(
      'Halo Mom/Dad, sudah dapat pesan konfirmasi jadwal trial dari WA Sparks Education? Jika sudah, tolong di klik "Setuju" yaa biar terdaftar di sistem 🤗'
    );
    expect(buildTaskMessage('h3_reminder', makeTrial(3), TODAY)).toBe(
      'Halo Mom/Dad, izin mengingatkan Ani ada jadwal trial pada Sabtu, 19 Desember 2026 pukul 15:30 yaa, kalau perlu ganti jadwal atau ada pertanyaan bisa chat aku kapan aja ya 🙏🏻'
    );
    expect(buildTaskMessage('h1_reminder', makeTrial(1), TODAY)).toBe(
      'Halo Mom/Dad, besok Ani jadi bisa ikut trial kan? Mohon datang lebih awal ya karena kelasnya akan mulai tepat waktu☺️'
    );
    expect(buildTaskMessage('fu_after_trial', makeTrial(-1, { attendance: 'Tidak Hadir' }), TODAY)).toBe(
      'Halo Mom/Dad, gimana trialnya? Ani senang ngga pas di kelas? 😊'
    );
  });

  it('falls back to "si kecil" when the child name is empty', () => {
    expect(buildTaskMessage('h1_reminder', makeTrial(1, { childName: '' }), TODAY)).toContain(
      'besok si kecil jadi bisa'
    );
  });

  it('builds an encoded wa.me link and rejects invalid numbers', () => {
    expect(buildWhatsappUrl('0812-8834-1120', 'Halo & "Setuju" 🤗')).toBe(
      `https://wa.me/6281288341120?text=${encodeURIComponent('Halo & "Setuju" 🤗')}`
    );
    for (const phone of ['021-555-1234', '08123456', '  ']) {
      expect(buildWhatsappUrl(phone, 'x')).toBeNull();
    }
  });
});

describe('Hari H Reminder', () => {
  const types = (trial: TaskTrial) => getTaskButtons(trial, TODAY).map((b) => b.type);

  it('muncul pada Hari H bila H-1 tersedia tetapi tidak diklik; H-1 menjadi Terlewat', () => {
    const trial = makeTrial(0);
    expect(stateOf(trial, 'h0_reminder')).toBe('todo');
    expect(stateOf(trial, 'h1_reminder')).toBe('missed');
  });

  it('H-1 sudah diklik: tombol Hari H tidak ada, H-1 hijau', () => {
    const trial = makeTrial(0, { clicks: [click('h1_reminder', dateAt(0))] });
    expect(types(trial)).not.toContain('h0_reminder');
    expect(stateOf(trial, 'h1_reminder')).toBe('done');
  });

  it('klik H-1 pada jadwal lama tidak berlaku (reschedule): tombol Hari H muncul', () => {
    const trial = makeTrial(0, { clicks: [click('h1_reminder', dateAt(-5))] });
    expect(stateOf(trial, 'h0_reminder')).toBe('todo');
  });

  it('H-1 tidak tersedia (booking sama hari): tidak ada tombol Hari H', () => {
    const trial = makeTrial(0, { bookingDate: dateAt(0) });
    expect(types(trial)).toEqual(['wa_confirm', 'book_confirm']);
  });

  it('hanya pada Hari H: tidak ada di H-1 maupun H+1', () => {
    for (const d of [3, 2, 1, -1]) expect(types(makeTrial(d))).not.toContain('h0_reminder');
  });

  it('sudah diklik: hijau dan Batal tersedia lewat click', () => {
    const trial = makeTrial(0, { clicks: [click('h0_reminder', dateAt(0))] });
    const button = getTaskButtons(trial, TODAY).find((b) => b.type === 'h0_reminder');
    expect(button?.state).toBe('done');
    expect(button?.click).not.toBeNull();
  });

  it('pesan Hari H persis dan memakai jam trial', () => {
    expect(buildTaskMessage('h0_reminder', makeTrial(0), TODAY)).toBe(
      'Halo Mom/Dad, hari ini Ani ada jadwal trial jam 15:30 yaa. Mohon datang lebih awal karena kelasnya akan mulai tepat waktu ☺️ Kalau ada kendala, kabari aku ya 🙏🏻'
    );
    expect(buildTaskMessage('h0_reminder', makeTrial(0, { childName: '' }), TODAY)).toContain(
      'hari ini si kecil ada jadwal trial jam 15:30'
    );
  });
});

describe('filterActiveTaskCards (Tugas Booking menyembunyikan H+1 ke atas)', () => {
  const trials = [
    makeTrial(0, { id: 'h0' }),
    makeTrial(2, { id: 'h-2' }),
    makeTrial(-1, { id: 'h+1' }),
    makeTrial(-5, { id: 'h+5', attendance: 'Menunggu Trial' }),
    makeTrial(-3, { id: 'cancelled+3', isCancelled: true }),
    makeTrial(0, { id: 'cancelled0', isCancelled: true }),
  ];

  it('menyembunyikan daysUntil < 0 termasuk Cancelled; Hari H dan masa depan tetap', () => {
    const ids = filterActiveTaskCards(buildTaskCards(trials, TODAY)).map((c) => c.trial.id);
    expect(ids.sort()).toEqual(['cancelled0', 'h-2', 'h0']);
  });

  it('Tidak Hadir Hari H dan masa depan hilang dari Tugas; Cancelled Hari H tetap, hilang di H+1', () => {
    const list = [
      makeTrial(0, { id: 'th0', attendance: 'Tidak Hadir' }),
      makeTrial(3, { id: 'th3', attendance: 'Tidak Hadir' }),
      makeTrial(0, { id: 'c0', isCancelled: true }),
      makeTrial(-1, { id: 'c-1', isCancelled: true }),
      makeTrial(0, { id: 'ok' }),
    ];
    const ids = filterActiveTaskCards(buildTaskCards(list, TODAY)).map((c) => c.trial.id);
    expect(ids.sort()).toEqual(['c0', 'ok']);
  });

  it('pergantian tengah malam WIB: kartu ada di Tugas pukul 23:59 dan hilang pukul 00:01', () => {
    const trial = makeTrial(0, { id: 'mid' }); // trialDate = 2026-12-16
    expect(filterActiveTaskCards(buildTaskCards([trial], '2026-12-16'))).toHaveLength(1);
    expect(filterActiveTaskCards(buildTaskCards([trial], '2026-12-17'))).toHaveLength(0);
  });

  it('hanya menyaring kartu: data trials (state tasks) tidak berubah', () => {
    const before = trials.map((t) => t.id);
    filterActiveTaskCards(buildTaskCards(trials, TODAY));
    expect(trials.map((t) => t.id)).toEqual(before);
  });

  it('ringkasan mengikuti kartu yang tampil', () => {
    const visible = filterActiveTaskCards(buildTaskCards(trials, TODAY));
    expect(summarizeTasks(visible).cardCount).toBeLessThanOrEqual(visible.length);
  });
});
