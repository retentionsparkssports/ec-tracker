import { APP_CONFIG } from '../config/appConfig';
import { TrialRecord } from '../types/ec';
import { getAccessToken } from './authService';

interface TrialsApiResponse {
  success: boolean;
  message?: string;
  data: TrialRecord[];
}

export async function getEcTrials(): Promise<TrialRecord[]> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
  }

  const response = await fetch(`${APP_CONFIG.apiBaseUrl}/api/trials`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  const result = await response.json() as TrialsApiResponse;
  if (!response.ok || !result.success || !Array.isArray(result.data)) {
    throw new Error(result.message || 'Gagal mengambil data trial.');
  }

  return result.data;
}
