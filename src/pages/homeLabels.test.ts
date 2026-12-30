import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HomePage } from './HomePage';
import { MonthlyKpiCard } from '../components/MonthlyKpiCard';
import { buildShortfallText } from '../utils/dailyDisplay';
import type { DailyKpiMetric, DailyPerformanceSummary, MonthlyKpiMetric } from '../types/ec';

// Meniru respons backend: label bahasa Inggris dan teks ringkasan lama.
function backendMetric(label: string, current: number, target: number): DailyKpiMetric {
  const reached = current >= target;
  const percentage = Math.round((current / target) * 100);
  return {
    label,
    current,
    target,
    percentage,
    barWidthPercentage: Math.min(100, percentage),
    isTargetReached: reached,
    tone: reached ? 'green' : percentage >= 50 ? 'yellow' : 'red',
    statusLabel: reached ? 'Target Tercapai' : 'Belum Tercapai',
  };
}

function daily(leads: number, bookings: number): DailyPerformanceSummary {
  return {
    leads: backendMetric('Daily Leads', leads, 15),
    bookings: backendMetric('Daily Booking', bookings, 2),
    summaryText: 'Butuh X leads dan Y booking lagi untuk mencapai target harian.',
    allTargetsReached: leads >= 15 && bookings >= 2,
  };
}

function monthlyMetric(label: string, current: number, toDate: number, full: number): MonthlyKpiMetric {
  const reached = current >= toDate;
  return {
    label,
    current,
    targetFullMonth: full,
    targetToDate: toDate,
    percentage: Math.round((current / toDate) * 100),
    percentageOfFullMonth: Math.round((current / full) * 100),
    barWidthPercentage: Math.min(100, Math.round((current / toDate) * 100)),
    isTargetReached: reached,
    tone: reached ? 'green' : 'red',
    statusLabel: reached ? 'Target Tercapai' : 'Belum Tercapai',
  };
}

function render(d: DailyPerformanceSummary, ml: number, mb: number): string {
  return renderToStaticMarkup(
    React.createElement(HomePage, {
      profile: { id: '1', name: 'Tes', username: 'tes' } as never,
      checkIn: null,
      performance: d,
      monthly: {
        data: {
          month: '2026-12',
          workingDaysFullMonth: 27,
          workingDaysToDate: 15,
          leads: monthlyMetric('Monthly Leads', ml, 225, 405),
          bookings: monthlyMetric('Monthly Booking', mb, 30, 54),
        },
        isLoading: false,
        error: null,
        onRetry: () => undefined,
      },
      taskSummary: null,
      onCheckIn: () => undefined,
      onOpenProfile: () => undefined,
      onNavigateTab: () => undefined,
    })
  );
}

describe('buildShortfallText', () => {
  it('menyesuaikan kalimat dengan yang kurang', () => {
    expect(buildShortfallText(4, 0)).toBe('Butuh 4 Leads lagi untuk mencapai target harian');
    expect(buildShortfallText(0, 1)).toBe('Butuh 1 Booking lagi untuk mencapai target harian');
    expect(buildShortfallText(4, 1)).toBe('Butuh 4 Leads dan 1 Booking lagi untuk mencapai target harian');
    expect(buildShortfallText(0, 0)).toBe('');
  });
});

describe('HomePage', () => {
  it('label dan teks kartu harian dibentuk di frontend, bukan memakai teks backend', () => {
    const html = render(daily(11, 2), 186, 54);
    expect(html).not.toContain('Daily Leads');
    expect(html).not.toContain('Daily Booking');
    expect(html).not.toContain('Butuh X leads');
  });

  it('hanya leads kurang', () => {
    const html = render(daily(11, 2), 186, 54);
    expect(html).toContain('Pencapaian Hari Ini');
    expect(html).toContain('Pencapaian Bulan Ini');
    expect(html).toContain('Leads Hari Ini');
    expect(html).toContain('Booking Bulan Ini');
    expect(html).toContain('Butuh 4 Leads lagi untuk mencapai target harian');
    expect(html).toContain('186/405');
    expect(html).toContain('width:46%');
    expect(html).not.toContain('Ringkasan');
    expect(html).not.toContain('target bulanan</p></div>');
    expect(html).not.toContain('asumsi 6 hari kerja');
    for (const old of ['Daily Performance', 'Daily Leads', 'Daily Booking', 'Monthly Performance', 'Monthly Leads', 'Monthly Booking']) {
      expect(html).not.toContain(old);
    }
    expect(html).not.toContain('lucide-clock w-3.5 h-3.5 shrink-0');
    expect(html).toContain('lucide-circle-alert');
  });
  it('hanya booking kurang', () => {
    const html = render(daily(15, 1), 405, 30);
    expect(html).toContain('Butuh 1 Booking lagi untuk mencapai target harian');
  });
  it('keduanya kurang', () => {
    const html = render(daily(10, 0), 186, 20);
    expect(html).toContain('Butuh 5 Leads dan 2 Booking lagi untuk mencapai target harian');
  });
  it('sudah tercapai', () => {
    const html = render(daily(15, 2), 405, 54);
    expect(html).toContain('Seluruh target leads dan booking hari ini telah tercapai.');
    expect(html).not.toContain('Butuh');
    expect(html).not.toContain('Seluruh target leads dan booking bulan ini');
  });
});

describe('MonthlyKpiCard', () => {
  function card(current: number, toDate: number, full: number, label = 'Leads Bulan Ini'): string {
    return renderToStaticMarkup(
      React.createElement(MonthlyKpiCard, { metric: monthlyMetric(label, current, toDate, full) })
    );
  }

  it.each(['Leads Bulan Ini', 'Booking Bulan Ini'])('%s: kurang dari target per hari ini', (label) => {
    const html = card(150, 200, 360, label);
    expect(html).toContain(label);
    expect(html).toContain('<strong class="font-bold">150/200</strong>');
    expect(html).toContain('kurang 50 yang harus dicapai');
    expect(html).toContain('<strong class="font-bold">per hari ini</strong>');
    expect(html).toContain('Belum Tercapai');
    expect(html).toContain('lucide-circle-alert');
  });

  it.each([
    ['pas', 200],
    ['lebih', 250],
  ])('capaian %s: teks tercapai, tanpa "kurang 0" atau angka negatif', (_name, current) => {
    const html = card(current, 200, 360);
    expect(html).toContain('Target <strong class="font-bold">per hari ini</strong> sudah tercapai');
    expect(html).not.toContain('kurang');
    expect(html).not.toMatch(/kurang\s+-?\d/);
    expect(html).toContain('Target Tercapai');
    expect(html).toContain('lucide-check');
  });

  it('blok bawah: capaian/target bulan penuh, tidak bold, bar sekitar 42%', () => {
    const html = card(150, 200, 360);
    expect(html).toContain('>150/360<');
    expect(html).not.toContain('<strong class="font-bold">150/360');
    expect(html).toContain('tercapai dari target bulanan');
    expect(html).toContain('width:42%');
    expect(html).toContain('aria-valuemax="360"');
  });

  it('capaian di atas target bulanan: bar 100%', () => {
    expect(card(400, 200, 360)).toContain('width:100%');
  });

  it('badge mengikuti target sampai hari ini, bukan target bulanan', () => {
    // 200 >= 200 sampai hari ini walau baru 55% dari target bulanan.
    const html = card(200, 200, 360);
    expect(html).toContain('Target Tercapai');
    expect(html).not.toContain('Belum Tercapai');
  });
});
