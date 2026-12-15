
import { APP_CONFIG } from '../config/appConfig';
import { EcProfile } from '../types/ec';

const SESSION_STORAGE_KEY = 'ec_tracker_active_session_v2';

interface StoredSession {
  profile: EcProfile;
  token: string;
}

interface LoginResponse {
  success: boolean;
  token?: string;
  profile?: EcProfile;
  message?: string;
}

export interface AuthResult {
  success: boolean;
  profile?: EcProfile;
  error?: string;
}

export async function signInWithCredentials(
  username: string,
  password: string
): Promise<AuthResult> {
  const cleanUsername = username.trim();
  const cleanPassword = password;

  if (!cleanUsername) {
    return {
      success: false,
      error: 'Masukkan username terlebih dahulu.',
    };
  }

  if (!cleanPassword) {
    return {
      success: false,
      error: 'Masukkan password terlebih dahulu.',
    };
  }

  try {
    const response = await fetch(
      `${APP_CONFIG.apiBaseUrl}/api/auth/login`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: cleanUsername,
          password: cleanPassword,
        }),
      }
    );

    const data = (await response.json()) as LoginResponse;

    if (!response.ok || !data.success || !data.token || !data.profile) {
      return {
        success: false,
        error: data.message || 'Username atau password tidak sesuai.',
      };
    }

    const profile: EcProfile = {
      id: data.profile.id,
      username: data.profile.username,
      name: data.profile.name,
    };

    saveActiveSession(profile, data.token);

    return {
      success: true,
      profile,
    };
  } catch {
    return {
      success: false,
      error: 'Tidak dapat terhubung ke server. Pastikan backend sedang berjalan.',
    };
  }
}

export function saveActiveSession(
  profile: EcProfile,
  token: string
): void {
  try {
    const session: StoredSession = {
      profile,
      token,
    };

    sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify(session)
    );
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getActiveSession(): EcProfile | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);

    if (!raw) return null;

    const session = JSON.parse(raw) as StoredSession;

    if (
      !session.profile?.id ||
      !session.profile?.username ||
      !session.profile?.name ||
      !session.token
    ) {
      return null;
    }

    return session.profile;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);

    if (!raw) return null;

    const session = JSON.parse(raw) as StoredSession;

    return session.token || null;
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
