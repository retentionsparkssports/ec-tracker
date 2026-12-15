
import { APP_CONFIG } from '../config/appConfig';
import { DailyCheckIn } from '../types/ec';
import { getTodayDateString } from '../utils/dateUtils';
import { getAccessToken } from './authService';

interface CheckInApiResponse {
  success: boolean;
  message?: string;
  data: DailyCheckIn | null;
}

interface CheckInHistoryApiResponse {
  success: boolean;
  message?: string;
  data: DailyCheckIn[];
}

async function request<T>(
  endpoint: string,
  method: 'GET' | 'POST' = 'GET'
): Promise<T> {
  const token = getAccessToken();

  if (!token) {
    throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
  }

  const response = await fetch(`${APP_CONFIG.apiBaseUrl}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(method === 'POST' ? { body: JSON.stringify({}) } : {}),
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.message || 'Gagal mengakses data check-in.');
  }

  return data as T;
}

/**
 * Mengambil status check-in EC untuk tanggal tertentu dari MySQL.
 */
export async function getCheckInRecord(
  _ecId: string,
  jakartaDate: string = getTodayDateString()
): Promise<DailyCheckIn | null> {
  const params = new URLSearchParams({ date: jakartaDate });

  const result = await request<CheckInApiResponse>(
    `/api/check-ins/today?${params.toString()}`
  );

  return result.data;
}

/**
 * Menyimpan check-in melalui backend ke MySQL.
 */
export async function saveCheckInRecord(
  _ecId: string
): Promise<DailyCheckIn> {
  const result = await request<CheckInApiResponse>(
    '/api/check-ins',
    'POST'
  );

  if (!result.data) {
    throw new Error('Data check-in tidak berhasil dikembalikan oleh server.');
  }

  return result.data;
}

/**
 * Mengambil seluruh riwayat check-in EC dari MySQL.
 */
export async function getCheckInHistory(
  _ecId: string
): Promise<DailyCheckIn[]> {
  const result = await request<CheckInHistoryApiResponse>(
    '/api/check-ins/history'
  );

  return result.data;
}

/**
 * Memeriksa apakah EC sudah check-in hari ini.
 */
export async function hasCheckedInToday(
  ecId: string
): Promise<boolean> {
  const record = await getCheckInRecord(ecId, getTodayDateString());
  return record !== null;
}
