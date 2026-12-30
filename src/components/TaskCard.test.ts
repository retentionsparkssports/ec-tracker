import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TaskCard } from './TaskCard';
import { formatTaskScheduleLine } from '../utils/taskCardDisplay';
import type { TaskTrial } from '../types/ec';

function makeTrial(overrides: Partial<TaskTrial> = {}): TaskTrial {
  return {
    id: 't1',
    ecId: '1',
    childName: 'Ani',
    parentName: 'Dewi',
    parentWhatsapp: '081288341120',
    businessUnit: 'Swim',
    centerName: 'Karawaci, Tangerang',
    trialDate: '2026-12-24',
    trialTime: '13:15',
    attendance: 'Menunggu Trial',
    waConfirm: null,
    nbd: null,
    timeStamp: null,
    bookingDate: null,
    isCancelled: false,
    clicks: [],
    ...overrides,
  };
}

function render(trial: TaskTrial, daysUntil: number): string {
  return renderToStaticMarkup(
    React.createElement(TaskCard, {
      card: { trial, daysUntil, buttons: [] } as never,
      todayStr: '2026-12-24',
      onTaskClick: () => undefined,
      onUndoTaskClick: () => undefined,
    })
  );
}

describe('TaskCard', () => {
  it('H-0 tampil "Hari Ini"', () => {
    const html = render(makeTrial(), 0);
    expect(html).toContain('Hari Ini');
    expect(html).not.toContain('H-0');
  });
  it('H-1 tetap "H-1"', () => {
    expect(render(makeTrial(), 1)).toContain('H-1');
  });
  it('judul "Detail Booking" dan satu baris jadwal lengkap tanpa ikon lokasi', () => {
    const html = render(makeTrial(), 0);
    expect(html).toContain('Detail Booking');
    expect(html).not.toContain('Booking Details');
    expect(html).toContain('Kamis, 24 Desember 2026, 13:15 WIB · Sparks Swim Karawaci, Tangerang');
    expect(html).not.toContain('lucide-map-pin');
  });
});

describe('formatTaskScheduleLine', () => {
  it('baris lengkap sesuai contoh', () => {
    expect(formatTaskScheduleLine(makeTrial())).toBe(
      'Kamis, 24 Desember 2026, 13:15 WIB · Sparks Swim Karawaci, Tangerang'
    );
  });
  it('brand kosong: tanpa "Sparks", "undefined", atau pemisah menggantung', () => {
    for (const businessUnit of ['', '-']) {
      expect(formatTaskScheduleLine(makeTrial({ businessUnit }))).toBe(
        'Kamis, 24 Desember 2026, 13:15 WIB · Karawaci, Tangerang'
      );
    }
  });
  it('center/kota kosong: hanya brand', () => {
    for (const centerName of ['', '-']) {
      expect(formatTaskScheduleLine(makeTrial({ centerName }))).toBe(
        'Kamis, 24 Desember 2026, 13:15 WIB · Sparks Swim'
      );
    }
  });
  it('brand dan center kosong: hanya jadwal', () => {
    expect(formatTaskScheduleLine(makeTrial({ businessUnit: '', centerName: '' }))).toBe(
      'Kamis, 24 Desember 2026, 13:15 WIB'
    );
  });
  it('jam kosong: tanpa koma dan WIB menggantung', () => {
    expect(formatTaskScheduleLine(makeTrial({ trialTime: null }))).toBe(
      'Kamis, 24 Desember 2026 · Sparks Swim Karawaci, Tangerang'
    );
  });
  it('tidak menggandakan awalan Sparks', () => {
    expect(formatTaskScheduleLine(makeTrial({ businessUnit: 'Sparks Swim' }))).toContain(
      '· Sparks Swim Karawaci'
    );
  });
});
