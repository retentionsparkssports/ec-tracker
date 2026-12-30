import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeadCard } from '../components/LeadCard';
import { TaskCard } from '../components/TaskCard';
import { TasksPage } from './TasksPage';
import { getCompletedTrials } from '../services/ecDataService';
import type { LeadTask, TaskTrial, TrialRecord } from '../types/ec';
import {
  buildLeadCards,
  findLeadClick,
  formatChildDobLine,
  formatLeadFooter,
  formatLeadSummary,
  getLeadButtons,
  summarizeLeadCards,
} from '../utils/leadTasks';
import { buildTaskCards, filterActiveTaskCards, summarizeTasks } from '../utils/taskStatus';
import {
  buildLeadsMessage,
  buildTaskMessage,
  buildWhatsappUrl,
  formatWhatsappDisplay,
} from '../utils/whatsappUtils';

const TODAY = '2026-12-16';

function dateAt(offset: number): string {
  return new Date(Date.UTC(2026, 11, 16 + offset)).toISOString().slice(0, 10);
}

/** Leads dengan FTS `day` hari sebelum hari ini. */
function makeLead(day: number, overrides: Partial<LeadTask> = {}): LeadTask {
  return {
    id: `lead-${day}`,
    parentName: 'Dewi',
    parentWhatsapp: '081288341120',
    childName: 'Ani',
    dob: '2022-03-04',
    fts: `${dateAt(-day)} 09:15:30`,
    ftsDate: dateAt(-day),
    notes: 'Tertarik renang',
    sparks: 'Swim',
    center: 'PIK',
    clicks: [],
    ...overrides,
  };
}

function makeTrial(daysUntil: number, overrides: Partial<TaskTrial> = {}): TaskTrial {
  return {
    id: `t${daysUntil}`,
    ecId: '1',
    childName: 'Ani',
    parentName: 'Dewi',
    parentWhatsapp: '081288341120',
    businessUnit: 'Swim',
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

const noop = () => undefined;

describe('tombol FU Leads (jendela per tombol)', () => {
  it.each([
    [1, [['leads_fu_h1', 'todo']]],
    [2, [['leads_fu_h1', 'todo']]],
    [3, [['leads_fu_h1', 'missed'], ['leads_fu_h3', 'todo']]],
    [4, [['leads_fu_h1', 'missed'], ['leads_fu_h3', 'todo']]],
    [5, [['leads_fu_h1', 'missed'], ['leads_fu_h3', 'missed'], ['leads_fu_h5', 'todo']]],
    [6, [['leads_fu_h1', 'missed'], ['leads_fu_h3', 'missed'], ['leads_fu_h5', 'todo']]],
  ])('n=%i: hanya satu tombol aktif; jendela lewat abu-abu', (day, expected) => {
    expect(getLeadButtons(makeLead(day), TODAY).map((b) => [b.type, b.state])).toEqual(expected);
  });

  it('jendela yang belum sampai tidak ditampilkan', () => {
    expect(getLeadButtons(makeLead(2), TODAY).map((b) => b.type)).toEqual(['leads_fu_h1']);
    expect(getLeadButtons(makeLead(4), TODAY).map((b) => b.type)).not.toContain('leads_fu_h5');
  });

  it('sudah diklik: hijau, juga setelah jendelanya lewat; klik tidak membandingkan classDate', () => {
    const lead = makeLead(3, { clicks: [{ taskType: 'leads_fu_h1', clickedDate: TODAY }] });
    expect(findLeadClick(lead, 'leads_fu_h1')).not.toBeNull();
    expect(getLeadButtons(lead, TODAY).map((b) => b.state)).toEqual(['done', 'todo']);
  });

  it('canUndo hanya selama jendela tombol berjalan', () => {
    const lead = makeLead(3, { clicks: [{ taskType: 'leads_fu_h1', clickedDate: TODAY }] });
    expect(getLeadButtons(lead, TODAY).map((b) => b.canUndo)).toEqual([false, true]);
  });
});

describe('kartu Leads', () => {
  it('jendela n=1..6; n=0, n=7, dan masa depan tidak tampil', () => {
    const cards = buildLeadCards(
      [makeLead(0), makeLead(1), makeLead(6), makeLead(7), makeLead(-1)],
      TODAY
    );
    expect(cards.map((c) => c.day)).toEqual([1, 6]);
  });

  it('FTS terbaru paling atas (n kecil di atas, n=6 paling bawah)', () => {
    const cards = buildLeadCards([makeLead(5), makeLead(1), makeLead(6), makeLead(3)], TODAY);
    expect(cards.map((c) => c.day)).toEqual([1, 3, 5, 6]);
  });

  it('ringkasan: n tugas di n kartu (kartu tampil); taskCount hanya yang belum diklik', () => {
    const cards = buildLeadCards(
      [
        makeLead(0), // tidak tampil
        makeLead(3), // h3 aktif
        makeLead(4, { clicks: [{ taskType: 'leads_fu_h3', clickedDate: TODAY }] }), // sudah diklik
        makeLead(6), // h5 aktif
      ],
      TODAY
    );
    const summary = summarizeLeadCards(cards);
    expect(summary).toEqual({ taskCount: 2, cardCount: 3 });
    expect(formatLeadSummary(summary)).toBe('3 tugas di 3 kartu');
  });

  it('badge BottomNav (taskCount) tidak menghitung yang sudah diklik atau terlewat', () => {
    const cards = buildLeadCards(
      [makeLead(5, { clicks: [{ taskType: 'leads_fu_h5', clickedDate: TODAY }] })],
      TODAY
    );
    expect(summarizeLeadCards(cards)).toEqual({ taskCount: 0, cardCount: 1 });
  });
});

describe('format kartu Leads', () => {
  it('nama anak · tanggal lahir; bagian kosong dilewati; "-" bila keduanya kosong', () => {
    expect(formatChildDobLine('Ani', '2022-03-04')).toBe('Ani · 4 Maret 2022');
    expect(formatChildDobLine('Ani', null)).toBe('Ani');
    expect(formatChildDobLine('', '2022-03-04')).toBe('4 Maret 2022');
    expect(formatChildDobLine('', null)).toBe('-');
    expect(formatChildDobLine('  ', '-')).toBe('-');
  });

  it('Sparks {BU} · {Center}: hanya bagian yang ada, tanpa "-" pengganti', () => {
    expect(formatLeadFooter({ sparks: 'Swim', center: 'Tangcity Mall' })).toBe(
      'Sparks Swim · Tangcity Mall'
    );
    expect(formatLeadFooter({ sparks: 'Swim', center: '' })).toBe('Sparks Swim');
    expect(formatLeadFooter({ sparks: 'Swim', center: '-' })).toBe('Sparks Swim');
    expect(formatLeadFooter({ sparks: '', center: 'PIK' })).toBe('PIK');
    expect(formatLeadFooter({ sparks: '-', center: 'PIK' })).toBe('PIK');
    expect(formatLeadFooter({ sparks: '  ', center: 'PIK' })).toBe('PIK');
    expect(formatLeadFooter({ sparks: '', center: '' })).toBe('');
    expect(formatLeadFooter({ sparks: '-', center: '-' })).toBe('');
  });

  it('BU "Belum Pilih" (tanpa beda huruf, spasi tepi diabaikan) dianggap kosong, tanpa awalan Sparks', () => {
    for (const bu of ['Belum Pilih', 'belum pilih', '  BELUM PILIH ']) {
      expect(formatLeadFooter({ sparks: bu, center: 'Tangcity Mall' })).toBe('Tangcity Mall');
      expect(formatLeadFooter({ sparks: bu, center: '' })).toBe('');
    }
  });

  it('awalan "Sparks" tidak diulang', () => {
    expect(formatLeadFooter({ sparks: 'Sparks Art', center: 'PIK' })).toBe('Sparks Art · PIK');
  });
});

describe('LeadCard', () => {
  const render = (lead: LeadTask, day = 2) =>
    renderToStaticMarkup(
      React.createElement(LeadCard, {
        card: { lead, day, buttons: getLeadButtons(lead, TODAY) },
        todayStr: TODAY,
        onTaskClick: noop,
        onUndoTaskClick: noop,
      })
    );

  it('menampilkan semua bagian berurutan: parent, divider, Tgl Submit, Anak, Notes, nomor, Sparks', () => {
    const html = render(makeLead(2));
    const order = [
      '>Dewi</h3>',
      'border-t border-slate-100',
      'Tgl Submit Leads: ',
      'Senin, 14 Desember 2026',
      'Anak: ',
      'Ani · 4 Maret 2022',
      'Notes: ',
      'Tertarik renang',
      '+6281288341120',
      'Sparks Swim · PIK',
    ];
    const positions = order.map((part) => html.indexOf(part));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((x, y) => x - y)).toEqual(positions);
    expect(html).toContain('FU Leads H+1');
    expect(html).not.toContain('FU Leads H+3');
    expect(html).not.toContain('●');
  });

  it('di bawah nama parent tidak ada baris "Anak:" (anak pindah ke bawah divider)', () => {
    const html = render(makeLead(2));
    expect(html).toMatch(/<h3[^>]*font-bold[^>]*>Dewi<\/h3><div class="mt-3 pt-3 border-t/);
    expect(html.indexOf('Anak: ')).toBeGreaterThan(html.indexOf('border-t'));
  });

  it('"Anak: -" bila nama anak dan tanggal lahir kosong; "Anak: Gia · 4 Maret 2022"', () => {
    const empty = render(makeLead(2, { childName: '', dob: null }));
    expect(empty).toMatch(/Anak: <\/span><span[^>]*>-<\/span>/);
    const full = render(makeLead(2, { childName: 'Gia', dob: '2022-03-04' }));
    expect(full).toContain('Gia · 4 Maret 2022');
    const onlyDob = render(makeLead(2, { childName: '', dob: '2022-03-04' }));
    expect(onlyDob).toContain('>4 Maret 2022<');
    expect(onlyDob).not.toContain('· 4 Maret');
  });

  it('Notes kosong: seluruh baris tidak tampil; Notes panjang wrap di mobile', () => {
    expect(render(makeLead(2, { notes: '' }))).not.toContain('Notes');
    expect(render(makeLead(2, { notes: '   ' }))).not.toContain('Notes');
    const long = 'a'.repeat(300);
    const html = render(makeLead(2, { notes: long }));
    expect(html).toContain(long);
    expect(html).toMatch(/<p class="[^"]*break-words[^"]*\[overflow-wrap:anywhere\][^"]*">[^]*Notes: /);
  });

  it('nomor HP orang tua memakai format tampilan Booking; tidak valid ditampilkan apa adanya', () => {
    expect(render(makeLead(2))).toContain('+6281288341120');
    const bad = render(makeLead(2, { parentWhatsapp: '12-ab' }));
    expect(bad).toContain(formatWhatsappDisplay('12-ab')); // fungsi yang sama dengan kartu Booking
    expect(bad).toContain('tombol WA nonaktif');
  });

  it('tombol terlewat: abu-abu, "sudah terlewat", ikon seru, disabled; hijau setelah diklik', () => {
    const lead = makeLead(3);
    const html = render(lead, 3);
    expect(html).toContain('sudah terlewat');
    expect(html).not.toContain('Terlewat<');
    const missed = /<button[^>]*disabled[^>]*>(?:(?!<\/button>)[^])*sudah terlewat/.exec(html);
    expect(missed).not.toBeNull();
    expect(missed![0]).toContain('bg-slate-100');
    expect(missed![0]).toContain('lucide-circle-alert');

    const clicked = render(
      makeLead(3, { clicks: [{ taskType: 'leads_fu_h1', clickedDate: TODAY }] }),
      3
    );
    expect(clicked).not.toContain('sudah terlewat');
    expect(clicked).toContain('Selesai');
    // jendela h1 sudah lewat: tidak ada tombol Batal untuknya
    expect(clicked).not.toContain('Batal FU Leads H+1');
  });

  it('tombol aktif masih punya Batal setelah diklik selama jendelanya berjalan', () => {
    const clicked = render(
      makeLead(3, { clicks: [{ taskType: 'leads_fu_h3', clickedDate: TODAY }] }),
      3
    );
    expect(clicked).toContain('Batal FU Leads H+3');
  });

  it('BU dan Center kosong: baris bawah tidak dirender sama sekali', () => {
    const full = render(makeLead(2));
    const empty = render(makeLead(2, { sparks: 'Belum Pilih', center: '' }));
    expect(full).toContain('<p class="break-words text-slate-600">Sparks Swim · PIK</p>');
    expect(empty).not.toContain('<p class="break-words text-slate-600">');
    // Teks WhatsApp memuat "Sparks"; yang dicek hanya tampilan BU.
    expect(empty).not.toContain('Sparks Belum');
    expect(empty).not.toContain('Belum Pilih');
  });

  it('nomor WA kosong: tombol FU tidak bisa dibuka', () => {
    const html = render(makeLead(2, { parentWhatsapp: '' }));
    expect(html).toContain('tombol WA nonaktif');
    expect(html).not.toContain('wa.me');
  });
});

describe('template WhatsApp Leads dan Hari H', () => {
  it('teks persis', () => {
    expect(buildLeadsMessage('leads_fu_h1', { childName: 'Ani' })).toBe(
      'Halo Mom/Dad, terima kasih sudah mengisi form di Sparks 😊 Boleh aku bantu info jadwal dan program yang cocok untuk Ani? Kalau ada pertanyaan, chat aku kapan aja ya 🙏🏻'
    );
    expect(buildLeadsMessage('leads_fu_h3', { childName: 'Ani' })).toBe(
      'Halo Mom/Dad, izin follow up ya, apakah masih ada yang ingin ditanyakan soal kelas untuk Ani? Kalau mau, aku bisa bantu jadwalkan trial dulu biar Ani bisa coba langsung ☺️'
    );
    expect(buildLeadsMessage('leads_fu_h5', { childName: 'Ani' })).toBe(
      'Halo Mom/Dad, kalau masih tertarik, aku bisa bantu pilihkan jadwal trial yang pas untuk Ani ya. Kalau belum cocok waktunya, kabari aku aja 🙏🏻'
    );
  });

  it('nama anak kosong menjadi "si kecil"', () => {
    for (const type of ['leads_fu_h1', 'leads_fu_h3', 'leads_fu_h5'] as const) {
      const message = buildLeadsMessage(type, { childName: '  ' });
      expect(message).toContain('si kecil');
      expect(message).not.toMatch(/undefined|\{/);
    }
  });

  it('nomor WA Leads dibentuk seperti tombol Booking', () => {
    const url = buildWhatsappUrl('081288341120', buildLeadsMessage('leads_fu_h1', { childName: 'Ani' }));
    expect(url?.startsWith('https://wa.me/6281288341120?text=')).toBe(true);
  });
});

describe('TaskCard: Hari H Reminder dan H-1 terlewat', () => {
  const render = (trial: TaskTrial) => {
    const card = buildTaskCards([trial], TODAY)[0];
    return renderToStaticMarkup(
      React.createElement(TaskCard, {
        card,
        todayStr: TODAY,
        onTaskClick: noop,
        onUndoTaskClick: noop,
      })
    );
  };

  it('Hari H, H-1 tidak diklik: tombol Hari H dan teks H-1 terlewat', () => {
    const html = render(makeTrial(0));
    expect(html).toContain('Hari H Reminder');
    expect(html).toContain(
      'H-1 Reminder terlewat, ingatkan sekarang melalui tombol Hari H Reminder'
    );
  });

  it('H-1 sudah diklik: tanpa tombol Hari H maupun teks terlewat', () => {
    const html = render(
      makeTrial(0, { clicks: [{ taskType: 'h1_reminder', classDate: TODAY, clickedDate: dateAt(-1) }] })
    );
    expect(html).not.toContain('Hari H Reminder');
    expect(html).not.toContain('terlewat');
  });

  it('H-1 tidak tersedia: tanpa tombol Hari H', () => {
    expect(render(makeTrial(0, { bookingDate: TODAY }))).not.toContain('Hari H Reminder');
  });

  it('sehari sebelumnya H-1 masih biasa (belum terlewat)', () => {
    const html = render(makeTrial(1));
    expect(html).not.toContain('terlewat');
    expect(html).not.toContain('Hari H Reminder');
  });
});

describe('TasksPage: toggle Booking/Leads', () => {
  const bookingCards = filterActiveTaskCards(buildTaskCards([makeTrial(0), makeTrial(2)], TODAY));
  const leadCards = buildLeadCards([makeLead(3, { parentName: 'Ibu Sari' })], TODAY);

  const render = (initialSection: 'booking' | 'leads', leadsError: string | null = null) =>
    renderToStaticMarkup(
      React.createElement(TasksPage, {
        cards: bookingCards,
        summary: summarizeTasks(bookingCards),
        leadCards,
        leadSummary: summarizeLeadCards(leadCards),
        leadsError,
        onRetryLeads: noop,
        todayStr: TODAY,
        onTaskClick: noop,
        onUndoTaskClick: noop,
        onLeadClick: noop,
        onUndoLeadClick: noop,
        initialSection,
      })
    );

  it('dua tombol toggle dengan jumlah tugas; hanya Booking tampil penuh di awal', () => {
    const html = render('booking');
    expect(html).toContain('Tugas Booking');
    expect(html).toContain('Tugas Leads');
    expect(html).toContain('Detail Booking');
    expect(html).not.toContain('Detail Leads');
    expect(html).not.toContain('Ibu Sari');
  });

  it('section Leads menampilkan kartu Leads dan menyembunyikan Booking', () => {
    const html = render('leads');
    expect(html).toContain('Ibu Sari');
    expect(html).toContain('Detail Leads');
    expect(html).not.toContain('Detail Booking');
  });

  it('galat Leads tidak menutup Booking', () => {
    expect(render('booking', 'gagal')).toContain('Detail Booking');
    expect(render('leads', 'gagal')).toContain('Gagal Memuat Tugas Leads');
  });
});

describe('Hasil tidak berubah oleh penyembunyian kartu Booking', () => {
  const records = (attendance: TrialRecord['attendance'], day: number) =>
    ({
      id: `r${day}`,
      ecId: '1',
      childName: 'Ani',
      parentName: 'Dewi',
      parentWhatsapp: '081288341120',
      businessUnit: 'Swim',
      centerName: 'PIK',
      trialDate: dateAt(day),
      trialTime: '15:30',
      bookingCreatedDate: dateAt(-30),
      isUpcomingQueue: false,
      trialStatus: 'Sudah Trial',
      attendance,
      paymentConversion: null,
      noPaidReason: null,
    }) as TrialRecord;

  it('kartu H+1 hilang dari Tugas tetapi tetap di Hasil, termasuk Menunggu Trial', () => {
    const trials = [makeTrial(-1, { id: 'a' }), makeTrial(-3, { id: 'b', attendance: 'Hadir' })];
    expect(filterActiveTaskCards(buildTaskCards(trials, TODAY))).toHaveLength(0);

    const results = getCompletedTrials([
      records('Menunggu Trial', -1),
      records('Hadir', -3),
      records('Tidak Hadir', -5),
    ], TODAY);
    expect(results).toHaveLength(3);
  });

  it('pesan H-1 dan Hari H tidak saling tertukar', () => {
    const trial = makeTrial(0);
    expect(buildTaskMessage('h1_reminder', trial, TODAY)).toContain('besok');
    expect(buildTaskMessage('h0_reminder', trial, TODAY)).toContain('hari ini');
  });
});

describe('kartu Booking tidak berubah oleh tata letak Leads', () => {
  const bookingHtml = (parentName: string, childName: string) => {
    const trial = makeTrial(1, { parentName, childName });
    return renderToStaticMarkup(
      React.createElement(TaskCard, {
        card: buildTaskCards([trial], TODAY)[0],
        todayStr: TODAY,
        onTaskClick: noop,
        onUndoTaskClick: noop,
      })
    );
  };

  it.each([
    ['Dewi', 'Gia', 'Dewi', 'Anak: Gia'],
    ['Dewi', '', 'Dewi', 'Anak: -'],
    ['', 'Gia', '-', 'Anak: Gia'],
  ])('Booking parent %j, anak %j -> utama %j dan %j tetap', (parent, child, main, secondary) => {
    const html = bookingHtml(parent, child);
    expect(html).toMatch(new RegExp(`<h3[^>]*font-bold[^>]*>${main}</h3><p[^>]*>${secondary}</p>`));
  });

  it('Booking tetap tanpa "Orang tua:" dan tanpa tombol "sudah terlewat"', () => {
    const html = bookingHtml('Dewi', '');
    expect(html).not.toContain('Orang tua');
    expect(html).not.toContain('sudah terlewat');
  });
});
