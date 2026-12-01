import { MOCK_EC_ACCOUNTS } from '../data/mockData';
import { EcProfile } from '../types/ec';

const SESSION_STORAGE_KEY = 'ec_tracker_active_session_v1';

export interface AuthResult {
  success: boolean;
  profile?: EcProfile;
  error?: string;
}

/**
 * Prototype authentication service.
 * Future integration: replace with `supabase.auth.signInWithPassword` and profile fetch.
 */
export function signInWithMockCredentials(identifier: string, password: string): AuthResult {
  const cleanIdentifier = identifier.trim().toLowerCase();
  const cleanPassword = password.trim();

  if (!cleanIdentifier) {
    return { success: false, error: 'Masukkan username EC atau email terlebih dahulu.' };
  }

  if (!cleanPassword) {
    return { success: false, error: 'Masukkan password terlebih dahulu.' };
  }

  const matched = MOCK_EC_ACCOUNTS.find(
    (account) =>
      account.code.toLowerCase() === cleanIdentifier ||
      account.email.toLowerCase() === cleanIdentifier
  );

  if (!matched || matched.password !== cleanPassword) {
    return {
      success: false,
      error: 'Username/email atau password tidak sesuai. Gunakan akun demo EC001 atau EC002.',
    };
  }

  const { password: _removed, ...profile } = matched;
  saveActiveSession(profile);
  return { success: true, profile };
}

export function saveActiveSession(profile: EcProfile): void {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getActiveSession(): EcProfile | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as EcProfile;
  } catch {
    return null;
  }
}

export function signOutSession(): void {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getDemoAccountHints(): Array<{ code: string; email: string; name: string; passwordHint: string }> {
  return MOCK_EC_ACCOUNTS.map((acc) => ({
    code: acc.code,
    email: acc.email,
    name: acc.name,
    passwordHint: acc.password,
  }));
}
