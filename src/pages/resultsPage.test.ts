import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResultCard } from '../components/ResultCard';
import { BottomNav } from '../components/BottomNav';
import { ResultsPage } from './ResultsPage';
import { getCompletedTrials } from '../services/ecDataService';
import type { TaskClick, TrialRecord } from '../types/ec';
import {
  EMPTY_RESULT_FILTERS,
  applyResultFilters,
  countActiveFilters,
  getTransactionLabel,
  shouldShowFollowUp,
} from '../utils/resultFilters';

const TODAY = '2026-12-24';

function rec(overrides: Partial<TrialRecord> = {}): TrialRecord {
  return {
    id: 'r1',
    ecId: '1',
    childName: 'Ani',
    parentName: 'Dewi',
    parentWhatsapp: '081288341120',
    businessUnit: 'Swim',
    centerName: 'Karawaci, Tangerang',
    trialDate: '2026-12-23',
    trialTime: '13:15',
    bookingCreatedDate: '2026-12-01',
    isUpcomingQueue: false,
    trialStatus: 'Sudah Trial',
    attendance: 'Tidak Hadir',
    paymentConversion: 'Not Paid',
    noPaidReason: 'Harga',
    ...overrides,
  };
}

function renderCard(record: TrialRecord, followUpClick: TaskClick | null = null): string {
  return renderToStaticMarkup(
    React.createElement(ResultCard, {
      record,
      todayStr: TODAY,
      followUpClick,
      onTaskClick: () => undefined,
      onUndoTaskClick: () => undefined,
    })
  );
}

describe('ResultCard', () => {
  it('memakai label Kehadiran/Transaksi dan nilai Sudah/Belum', () => {
    const notPaid = renderCard(rec());
    expect(notPaid).toContain('Kehadiran');
    expect(notPaid).toContain('Transaksi');
    expect(notPaid).toContain('>Belum<');
    expect(notPaid).toContain('Alasan Belum Transaksi: ');
    expect(notPaid).toContain('Harga');
    const paid = renderCard(rec({ paymentConversion: 'Paid' }));
    expect(paid).toContain('>Sudah<');
    expect(paid).not.toContain('Alasan Belum Transaksi');
    for (const html of [notPaid, paid]) {
      for (const old of ['Attendance', 'Paid Conversion', 'Payment Conversion', 'Alasan Not Paid', '>Paid<', '>Not Paid<']) {
        expect(html).not.toContain(old);
      }
    }
  });

  it('tidak punya badge Belum Trial / Sudah Trial', () => {
    for (const trialStatus of ['Belum Trial', 'Sudah Trial'] as const) {
      const html = renderCard(rec({ trialStatus }));
      expect(html).not.toContain('Belum Trial');
      expect(html).not.toContain('Sudah Trial');
    }
  });

  it('baris jadwal dan lokasi sama dengan kartu Tugas, tanpa ikon lokasi', () => {
    const html = renderCard(rec({ trialDate: '2026-12-24' }));
    expect(html).toContain('Kamis, 24 Desember 2026, 13:15 WIB · Sparks Swim Karawaci, Tangerang');
    expect(html).toContain('lucide-calendar');
    expect(html).not.toContain('lucide-map-pin');
    expect(html).not.toContain('Tanggal Trial:');
  });

  it('tombol FU: muncul untuk Tidak Hadir H+1, tidak untuk H-0, Hadir, atau Menunggu Trial', () => {
    expect(renderCard(rec({ trialDate: '2026-12-23' }))).toContain('FU Setelah Trial');
    expect(renderCard(rec({ trialDate: '2026-12-11' }))).toContain('FU Setelah Trial'); // H+13
    expect(renderCard(rec({ trialDate: '2026-12-10' }))).not.toContain('FU Setelah Trial'); // H+14
    expect(renderCard(rec({ trialDate: '2026-12-24' }))).not.toContain('FU Setelah Trial');
    expect(renderCard(rec({ trialDate: '2026-12-25' }))).not.toContain('FU Setelah Trial');
    expect(renderCard(rec({ attendance: 'Hadir' }))).not.toContain('FU Setelah Trial');
    expect(renderCard(rec({ attendance: 'Menunggu Trial' }))).not.toContain('FU Setelah Trial');
  });

  it('tombol FU membuka WA dengan template Tidak Hadir; hijau bila sudah diklik', () => {
    const todo = renderCard(rec());
    expect(todo).toContain('href="https://wa.me/6281288341120?text=');
    expect(todo).toContain(encodeURIComponent('Halo Mom/Dad, gimana trialnya? Ani senang ngga pas di kelas? 😊'));
    expect(todo).toContain('Perlu dikerjakan');
    const done = renderCard(rec(), {
      taskType: 'fu_after_trial',
      classDate: '2026-12-23',
      clickedDate: TODAY,
    });
    expect(done).toContain('Selesai');
    expect(done).toContain('Batal FU Setelah Trial');
  });

  it('shouldShowFollowUp memakai tanggal WIB', () => {
    expect(shouldShowFollowUp({ attendance: 'Tidak Hadir', trialDate: '2026-12-23' }, TODAY)).toBe(true);
    expect(shouldShowFollowUp({ attendance: 'Tidak Hadir', trialDate: TODAY }, TODAY)).toBe(false);
    expect(shouldShowFollowUp({ attendance: null, trialDate: '2026-12-01' }, TODAY)).toBe(false);
  });
});

describe('filter Hasil', () => {
  const data = [
    rec({ id: 'a', childName: 'Ani', trialDate: '2026-12-20', attendance: 'Hadir', paymentConversion: 'Paid' }),
    rec({ id: 'b', childName: 'Budi', trialDate: '2026-12-21', attendance: 'Tidak Hadir', paymentConversion: 'Not Paid' }),
    rec({ id: 'c', childName: 'Cici', trialDate: '2026-12-22', attendance: 'Menunggu Trial', paymentConversion: null }),
    rec({ id: 'd', childName: 'Andi', trialDate: '2026-12-22', attendance: 'Hadir', paymentConversion: 'Not Paid' }),
  ];
  const ids = (records: TrialRecord[]) => records.map((r) => r.id);

  it('Kehadiran', () => {
    expect(ids(applyResultFilters(data, { ...EMPTY_RESULT_FILTERS, attendance: 'Hadir' }, ''))).toEqual(['a', 'd']);
    expect(ids(applyResultFilters(data, { ...EMPTY_RESULT_FILTERS, attendance: 'Menunggu Trial' }, ''))).toEqual(['c']);
    expect(ids(applyResultFilters(data, { ...EMPTY_RESULT_FILTERS, attendance: 'Tidak Hadir' }, ''))).toEqual(['b']);
  });

  it('Transaksi (Sudah = Paid, Belum = Not Paid)', () => {
    expect(ids(applyResultFilters(data, { ...EMPTY_RESULT_FILTERS, transaction: 'Sudah' }, ''))).toEqual(['a']);
    expect(ids(applyResultFilters(data, { ...EMPTY_RESULT_FILTERS, transaction: 'Belum' }, ''))).toEqual(['b', 'd']);
    expect(getTransactionLabel('Paid')).toBe('Sudah');
    expect(getTransactionLabel('Not Paid')).toBe('Belum');
    expect(getTransactionLabel(null)).toBeNull();
  });

  it('satu tanggal', () => {
    const f = { ...EMPTY_RESULT_FILTERS, dateMode: 'single' as const, dateFrom: '2026-12-22' };
    expect(ids(applyResultFilters(data, f, ''))).toEqual(['c', 'd']);
  });

  it('rentang tanggal inklusif, terbalik ditukar, setengah terbuka', () => {
    const range = { ...EMPTY_RESULT_FILTERS, dateMode: 'range' as const };
    expect(ids(applyResultFilters(data, { ...range, dateFrom: '2026-12-21', dateTo: '2026-12-22' }, ''))).toEqual(['b', 'c', 'd']);
    expect(ids(applyResultFilters(data, { ...range, dateFrom: '2026-12-22', dateTo: '2026-12-21' }, ''))).toEqual(['b', 'c', 'd']);
    expect(ids(applyResultFilters(data, { ...range, dateFrom: '2026-12-22' }, ''))).toEqual(['c', 'd']);
    expect(ids(applyResultFilters(data, { ...range, dateTo: '2026-12-20' }, ''))).toEqual(['a']);
  });

  it('kombinasi filter dan search', () => {
    const f = { ...EMPTY_RESULT_FILTERS, attendance: 'Hadir' as const, transaction: 'Belum' as const };
    expect(ids(applyResultFilters(data, f, ''))).toEqual(['d']);
    expect(ids(applyResultFilters(data, f, 'an'))).toEqual(['d']);
    expect(ids(applyResultFilters(data, f, 'ani'))).toEqual([]);
    expect(ids(applyResultFilters(data, { ...EMPTY_RESULT_FILTERS, attendance: 'Hadir' }, 'AN'))).toEqual(['a', 'd']);
    const withDate = { ...f, dateFrom: '2026-12-22' };
    expect(ids(applyResultFilters(data, withDate, 'andi'))).toEqual(['d']);
  });

  it('jumlah per opsi mengabaikan kelompoknya sendiri', () => {
    const f = { ...EMPTY_RESULT_FILTERS, attendance: 'Hadir' as const, transaction: 'Belum' as const };
    const base = applyResultFilters(data, f, '', 'attendance');
    expect(base.filter((r) => r.attendance === 'Tidak Hadir')).toHaveLength(1);
    expect(base.filter((r) => r.attendance === 'Hadir')).toHaveLength(1);
  });

  it('countActiveFilters menandai filter aktif', () => {
    expect(countActiveFilters(EMPTY_RESULT_FILTERS)).toBe(0);
    expect(countActiveFilters({ ...EMPTY_RESULT_FILTERS, attendance: 'Hadir', dateFrom: '2026-12-01' })).toBe(2);
  });
});

describe('halaman Hasil', () => {
  it('judul "Hasil", tombol filter tunggal, tanpa deretan kotak filter lama', () => {
    const html = renderToStaticMarkup(
      React.createElement(ResultsPage, {
        trials: [rec()],
        todayStr: TODAY,
        followUpClicks: new Map(),
        onTaskClick: () => undefined,
        onUndoTaskClick: () => undefined,
      })
    );
    expect(html).toContain('>Hasil<');
    expect(html).not.toContain('Trial Results');
    expect(html).toContain('aria-label="Filter"');
    expect(html).toContain('aria-controls="result-filter-panel"');
    expect(html).not.toContain('role="tablist"');
    expect(html).not.toContain('Not Paid');
  });

  it('jumlah di panel filter ikut turun: trial Hari H dan masa depan tidak dihitung', () => {
    const trials = [
      rec({ id: 'a', trialDate: '2026-12-20', attendance: 'Hadir' }),
      rec({ id: 'b', trialDate: '2026-12-21', attendance: 'Menunggu Trial' }),
      rec({ id: 'c', trialDate: TODAY, attendance: 'Menunggu Trial' }),
      rec({ id: 'd', trialDate: '2026-12-29', attendance: 'Menunggu Trial' }),
      rec({ id: 'e', trialDate: '2027-01-02', attendance: 'Menunggu Trial' }),
      rec({ id: 'f', trialDate: TODAY, attendance: 'Tidak Hadir' }),
    ];
    const count = (list: TrialRecord[], value: TrialRecord['attendance']) =>
      applyResultFilters(list, EMPTY_RESULT_FILTERS, '').filter((r) => r.attendance === value).length;

    expect(count(trials, 'Menunggu Trial')).toBe(4);
    const shown = getCompletedTrials(trials, TODAY);
    expect(count(shown, 'Menunggu Trial')).toBe(1);
    expect(count(shown, 'Hadir')).toBe(1);
    expect(count(shown, 'Tidak Hadir')).toBe(1);
    expect(applyResultFilters(shown, EMPTY_RESULT_FILTERS, '')).toHaveLength(3);

    const html = renderToStaticMarkup(
      React.createElement(ResultsPage, {
        trials,
        todayStr: TODAY,
        followUpClicks: new Map(),
        onTaskClick: () => undefined,
        onUndoTaskClick: () => undefined,
      })
    );
    expect(html).not.toContain('2026-12-29');
  });

  it('tab navigasi bernama Hasil', () => {
    const html = renderToStaticMarkup(
      React.createElement(BottomNav, { activeTab: 'results', onChangeTab: () => undefined })
    );
    expect(html).toContain('>Hasil<');
    expect(html).not.toContain('Results');
  });
});
