
import { APP_CONFIG } from '../config/appConfig';
import { DailyPerformanceSummary } from '../types/ec';
import { getAccessToken } from './authService';

interface PerformanceApiResponse {
  success: boolean;
  message?: string;
  data: DailyPerformanceSummary & {
    date: string;
  };
}

/**
 * Mengambil KPI harian EC yang sedang login dari backend MySQL.
 * Identitas EC ditentukan backend berdasarkan JWT, bukan dari frontend.
 */
export async function getDailyPerformance(
  jakartaDate: string
): Promise<DailyPerformanceSummary> {
  const token = getAccessToken();

  if (!token) {
    throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
  }

  const params = new URLSearchParams({
    date: jakartaDate,
  });

  const response = await fetch(
    `${APP_CONFIG.apiBaseUrl}/api/ec-visits/performance?${params.toString()}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    }
  );

  const result = await response.json() as PerformanceApiResponse;

  if (!response.ok || !result.success || !result.data) {
    throw new Error(
      result.message || 'Gagal mengambil data performa harian.'
    );
  }

  return {
    leads: result.data.leads,
    bookings: result.data.bookings,
    summaryText: result.data.summaryText,
    allTargetsReached: result.data.allTargetsReached,
  };
}
