import { APP_CONFIG } from '../config/appConfig';
import { LeadClick, LeadClickType, LeadTask, TaskClick, TaskClickType, TaskTrial } from '../types/ec';
import { getAccessToken } from './authService';

async function request<T>(
  endpoint: string,
  method: 'GET' | 'POST' | 'DELETE' = 'GET',
  body?: unknown
): Promise<T> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');
  }

  const response = await fetch(`${APP_CONFIG.apiBaseUrl}/api/tasks${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const result = await response.json() as {
    success?: boolean;
    message?: string;
    data?: T;
  };
  if (!response.ok || !result.success || result.data === undefined) {
    throw new Error(result.message || 'Gagal mengakses data tugas.');
  }

  return result.data;
}

export function getTasks(): Promise<TaskTrial[]> {
  return request<TaskTrial[]>('');
}

export function getLeadTasks(): Promise<LeadTask[]> {
  return request<LeadTask[]>('/leads');
}

/** Klik tombol FU Leads; tanggal klik diisi server, tanpa ClassDate. */
export function saveLeadClick(
  leadId: string,
  taskType: LeadClickType
): Promise<LeadClick> {
  return request<LeadClick>('/clicks', 'POST', { trialId: leadId, taskType });
}

/** Mencatat klik. Tanggal klik dan ClassDate diisi oleh server. */
export function saveTaskClick(
  trialId: string,
  taskType: TaskClickType
): Promise<TaskClick> {
  return request<TaskClick>('/clicks', 'POST', { trialId, taskType });
}

export async function undoTaskClick(
  trialId: string,
  taskType: TaskClickType
): Promise<void> {
  // trialId berisi "sha256:..." sehingga harus di-encode.
  await request(`/clicks/${encodeURIComponent(trialId)}/${taskType}`, 'DELETE');
}
