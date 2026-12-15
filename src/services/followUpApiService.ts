import { APP_CONFIG } from '../config/appConfig';
import { FollowUpLog } from '../types/ec';
import { getAccessToken } from './authService';
import { PersistedFollowUpRecord } from './followUpStorageService';

interface FollowUpsApiResponse {
  success: boolean;
  message?: string;
  data?: FollowUpLog[] | FollowUpLog | { migrated: number; skipped: number; received: number } | { deleted: boolean };
}

async function request<T>(
  endpoint: string,
  method: 'GET' | 'POST' | 'DELETE' = 'GET',
  body?: unknown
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
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const result = await response.json() as T & { success?: boolean; message?: string };

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Gagal mengakses data Follow-up.');
  }

  return result;
}

/** Mengambil seluruh status WA Dibuka milik akun EC yang sedang login. */
export async function getFollowUps(): Promise<FollowUpLog[]> {
  const result = await request<FollowUpsApiResponse>('/api/follow-ups');
  return Array.isArray(result.data) ? result.data : [];
}

/** Menyimpan status WA Dibuka ke MySQL. Waktu klik dibuat oleh server. */
export async function saveFollowUp(trialId: string): Promise<FollowUpLog> {
  const result = await request<FollowUpsApiResponse>(
    '/api/follow-ups',
    'POST',
    { trialId }
  );

  if (!result.data || Array.isArray(result.data) || !('trialId' in result.data)) {
    throw new Error('Server tidak mengembalikan status Follow-up yang tersimpan.');
  }

  return result.data as FollowUpLog;
}

/** Menghapus status WA Dibuka dari MySQL (Undo). */
export async function undoFollowUp(trialId: string): Promise<void> {
  await request<FollowUpsApiResponse>(
    `/api/follow-ups/${encodeURIComponent(trialId)}`,
    'DELETE'
  );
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

  if (!result.data || Array.isArray(result.data) || !('migrated' in result.data)) {
    throw new Error('Server tidak mengembalikan hasil migrasi Follow-up.');
  }

  return result.data as { migrated: number; skipped: number; received: number };
}
