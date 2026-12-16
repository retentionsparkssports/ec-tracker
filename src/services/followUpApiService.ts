import { APP_CONFIG } from '../config/appConfig';
import { getAccessToken } from './authService';
import { PersistedFollowUpRecord } from './followUpStorageService';

interface FollowUpsApiResponse {
  success: boolean;
  message?: string;
  data?: { migrated: number; skipped: number; received: number };
}

async function request<T>(
  endpoint: string,
  method: 'POST',
  body: unknown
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
    body: JSON.stringify(body),
  });

  const result = await response.json() as T & { success?: boolean; message?: string };

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Gagal mengakses data Follow-up.');
  }

  return result;
}

/** Migrasi record localStorage lama. EC pemilik selalu ditentukan oleh JWT di backend. */
export async function migrateLocalFollowUps(
  records: PersistedFollowUpRecord[]
): Promise<{ migrated: number; skipped: number; received: number }> {
  const result = await request<FollowUpsApiResponse>(
    '/api/follow-ups/migrate',
    'POST',
    {
      records: records.map((record) => ({
        trialId: record.trialId,
        clickedAt: record.clickedAt,
      })),
    }
  );

  if (!result.data) {
    throw new Error('Server tidak mengembalikan hasil migrasi Follow-up.');
  }

  return result.data;
}
