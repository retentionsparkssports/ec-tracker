import { describe, expect, it } from 'vitest';
import { resolveBookingDate } from '../../backend/src/utils/bookingDate';
import { TaskClickType, TaskTrial, TaskType } from '../types/ec';
import {
  TaskState,
  buildTaskCards,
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
    attendance: 'Belum Hadir',
    waConfirm: null,
    nbd: null,
    timeStamp: null,
    bookingDate: dateAt(daysUntil - 30),
    isCancelled: false,
    clicks: [],
    ...overrides,
  };
}

function click(taskType: TaskClickType, classDate: string) {
  return { taskType, classDate, clickedDate: TODAY };
}

function stateOf(trial: TaskTrial, type: TaskType): TaskState | undefined {
  return getTaskButtons(trial, TODAY).find((button) => button.type === type)?.state;
}

const DAYS = [4, 3, 2, 1, 0, -1, -13, -14];
const EXPECTED: Record<TaskType, TaskState[]> = {
  wa_confirm: ['todo', 'todo', 'todo', 'todo', 'todo', 'missed', 'missed', 'missed'],
  book_confirm: ['todo', 'todo', 'todo', 'todo', 'todo', 'missed', 'missed', 'missed'],
  h3_reminder: ['locked', 'todo', 'todo', 'todo', 'todo', 'missed', 'missed', 'missed'],
  h1_reminder: ['locked', 'locked', 'locked', 'todo', 'todo', 'missed', 'missed', 'missed'],
  fu_after_trial: ['locked', 'locked', 'locked', 'locked', 'locked', 'todo', 'todo', 'missed'],
};

describe('getTaskButtons', () => {
  describe.each(Object.keys(EXPECTED) as TaskType[])('%s', (type) => {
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
    ).toEqual(['wa_confirm', 'book_confirm', 'fu_after_trial']);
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
      ['book_confirm', 'h3_reminder', 'h1_reminder', 'fu_after_trial'] as const
    ).map((type) => click(type, oldDate));
    const trial = makeTrial(1, { clicks });

    expect(stateOf(trial, 'book_confirm')).toBe('done');
    expect(stateOf(trial, 'h3_reminder')).toBe('todo');
    expect(stateOf(trial, 'h1_reminder')).toBe('todo');
    expect(stateOf(trial, 'fu_after_trial')).toBe('locked');
  });

  it('turns FU red again after a reschedule once the new ClassDate has passed', () => {
    const trial = makeTrial(-1, {
      clicks: [click('fu_after_trial', dateAt(-5)), click('book_confirm', dateAt(-5))],
    });
    expect(stateOf(trial, 'fu_after_trial')).toBe('todo');
    expect(stateOf(trial, 'book_confirm')).toBe('done');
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
      'red2', 'red-2', 'red9', 'done0', 'done5', 'cancelled',
    ]);
  });

  it('counts red buttons and the cards that have them', () => {
    // red2: WA, Book, H-3. red-2: FU. red9: WA, Book.
    const summary = summarizeTasks(cards);
    expect(summary).toEqual({ taskCount: 6, cardCount: 3 });
    expect(formatTaskSummary(summary)).toBe('6 tugas di 3 kartu');
  });

  it('formats day labels', () => {
    expect([3, 0, -2].map(formatDayLabel)).toEqual(['H-3', 'H-0', 'H+2']);
  });
});

describe('WhatsApp task messages', () => {
  it('matches the approved templates', () => {
    expect(buildTaskMessage('wa_confirm', makeTrial(2), TODAY)).toBe(
      'Halo Mom/Dad, sudah dapat pesan konfirmasi jadwal trial dari Tele Marketing Sparks? Jika sudah, mohon diklik "Setuju" yaa Mom/Dad 🤗'
    );
    expect(buildTaskMessage('h3_reminder', makeTrial(3), TODAY)).toBe(
      'Halo Mom/Dad, mengingatkan jadwal trial Ani pada Sabtu, 19 Desember 2026 pukul 15:30 yaa 😊 Jika ada perubahan jadwal, kabari kami ya Mom/Dad 🤗'
    );
    expect(buildTaskMessage('h1_reminder', makeTrial(1), TODAY)).toBe(
      'Halo Mom/Dad, mengingatkan Ani ada jadwal trial besok pukul 15:30 yaa 😊 Sampai bertemu, Mom/Dad 🤗'
    );
    expect(buildTaskMessage('h1_reminder', makeTrial(0, { trialTime: null }), TODAY)).toBe(
      'Halo Mom/Dad, mengingatkan Ani ada jadwal trial hari ini yaa 😊 Sampai bertemu, Mom/Dad 🤗'
    );
    expect(buildTaskMessage('fu_after_trial', makeTrial(-1, { attendance: 'Hadir' }), TODAY)).toBe(
      'Halo Mom/Dad, terima kasih sudah mengajak Ani trial 🤗 Bagaimana pengalaman Ani? Kalau ada pertanyaan soal program atau paket, boleh langsung tanya ke saya yaa Mom/Dad 😊'
    );
    for (const attendance of ['Tidak Hadir', 'Belum Hadir'] as const) {
      expect(buildTaskMessage('fu_after_trial', makeTrial(-1, { attendance }), TODAY)).toBe(
        'Halo Mom/Dad, kami lihat Ani belum sempat ikut trial 🙏 Mau kami bantu jadwalkan ulang di waktu yang lebih pas, Mom/Dad? 🤗'
      );
    }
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
