import { APP_CONFIG } from '../config/appConfig';
import { MonthlyPerformanceSummary } from '../types/ec';
import { getAccessToken } from './authService';

interface MonthlyPerformanceApiResponse {
  success: boolean;
  message?: string;
  data: MonthlyPerformanceSummary;
}

/**
 * Mengambil KPI bulanan EC yang login. Bulan dan "hari ini" ditentukan backend (WIB);
 * identitas EC diambil dari JWT.
 */
export async function getMonthlyPerformance(): Promise<MonthlyPerformanceSummary> {
  const token = getAccessToken();

  if (!token) {
    throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
  }

  const response = await fetch(
    `${APP_CONFIG.apiBaseUrl}/api/ec-visits/performance/monthly`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    }
  );

  const result = (await response.json()) as MonthlyPerformanceApiResponse;

  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.message || 'Gagal mengambil data performa bulanan.');
  }

  return result.data;
}
