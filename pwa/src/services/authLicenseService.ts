import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const DEVICE_ID_KEY = 'mirage_persistent_device_id';
const LAST_LICENSE_CACHE_KEY = 'mirage_last_verified_license';

export interface LicenseValidationResult {
  valid: boolean;
  reason?: string;
  role?: 'admin' | 'user';
  licenseId?: string;
  licenseType?: string;
  expiresAt?: string | null;
  maxDevices?: number;
  activeDevices?: number;
  offlineGrace?: boolean;
}

export function getOrCreateDeviceId(): string {
  if (typeof localStorage === 'undefined') {
    return 'server-test-device-id';
  }
  const existing = localStorage.getItem(DEVICE_ID_KEY);
  if (existing && existing.trim().length >= 8) {
    return existing;
  }
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `mir-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  localStorage.setItem(DEVICE_ID_KEY, generated);
  return generated;
}

export function getDeviceName(): string {
  if (typeof navigator === 'undefined') return 'iPhone Safari PWA';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone Safari PWA';
  if (/iPad/i.test(ua)) return 'iPad Safari PWA';
  if (/Mac/i.test(ua)) return 'Mac Browser';
  if (/Windows/i.test(ua)) return 'Windows Browser';
  return 'Web Browser';
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  return { error: error ? error.message : null };
}

export async function updateUserPassword(
  newPassword: string
): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Supabase is not configured.' };
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  return { error: error ? error.message : null };
}

export async function signOutMirage(): Promise<void> {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(LAST_LICENSE_CACHE_KEY);
  }
  if (supabase) {
    await supabase.auth.signOut();
  }
}

export async function validateLicenseWithServer(): Promise<LicenseValidationResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { valid: true, reason: 'SUPABASE_NOT_CONFIGURED', role: 'user' };
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return { valid: false, reason: 'UNAUTHENTICATED' };
  }

  const deviceId = getOrCreateDeviceId();
  const deviceName = getDeviceName();

  // Offline performance grace: only when browser is offline and user already had a valid session + license
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cachedRaw =
      typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_LICENSE_CACHE_KEY) : null;
    if (cachedRaw) {
      try {
        const cached = JSON.parse(cachedRaw) as LicenseValidationResult & { userId?: string };
        if (
          cached.valid &&
          cached.userId === session.user.id &&
          (!cached.expiresAt || new Date(cached.expiresAt).getTime() > Date.now())
        ) {
          return { ...cached, offlineGrace: true };
        }
      } catch {
        // Ignore malformed cache
      }
    }
    return { valid: false, reason: 'OFFLINE_NO_VERIFIED_LICENSE' };
  }

  const { data, error } = await supabase.functions.invoke('validate-license', {
    body: { deviceId, deviceName },
  });

  if (error && !data) {
    return { valid: false, reason: error.message || 'VALIDATION_ERROR' };
  }

  const result = (data ?? { valid: false, reason: 'EMPTY_RESPONSE' }) as LicenseValidationResult;

  if (result.valid && typeof localStorage !== 'undefined') {
    localStorage.setItem(
      LAST_LICENSE_CACHE_KEY,
      JSON.stringify({ ...result, userId: session.user.id })
    );
  } else if (!result.valid && typeof localStorage !== 'undefined') {
    localStorage.removeItem(LAST_LICENSE_CACHE_KEY);
  }

  return result;
}

export async function callAdminManage<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<{ data: T | null; error: string | null }> {
  if (!supabase) {
    return { data: null, error: 'Supabase is not configured.' };
  }

  const { data, error } = await supabase.functions.invoke('admin-manage', {
    body: { action, payload },
  });

  if (error) {
    let detailedError: string | undefined;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const parsed = (await ctx.json()) as { error?: string };
        detailedError = parsed?.error;
      }
    } catch {
      // Fallback to error.message
    }
    const errBody = data as { error?: string } | null;
    return { data: null, error: detailedError ?? errBody?.error ?? error.message ?? 'Admin request failed' };
  }

  const typed = data as { error?: string } | null;
  if (typed?.error) {
    return { data: null, error: typed.error };
  }

  return { data: data as T, error: null };
}
