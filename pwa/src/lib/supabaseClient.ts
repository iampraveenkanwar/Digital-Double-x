import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured: boolean =
  supabaseUrl.length > 0 && supabaseAnonKey.length > 0;

export function createMirageSupabaseClient(
  url: string = supabaseUrl,
  anonKey: string = supabaseAnonKey
): SupabaseClient | null {
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey) {
    return null;
  }

  return createClient(cleanUrl, cleanKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

/**
 * Shared Supabase client for Project Mirage PWA.
 * Returns null if environment variables are not configured so offline/local features remain unaffected.
 */
export const supabase: SupabaseClient | null = createMirageSupabaseClient();

export interface SupabaseConnectionCheckResult {
  configured: boolean;
  connected: boolean;
  error?: string;
}

/**
 * Lightweight connection check that verifies the Supabase client initializes
 * and can reach the Auth session endpoint without requiring any database tables yet.
 */
export async function checkSupabaseConnection(): Promise<SupabaseConnectionCheckResult> {
  if (!supabase) {
    return {
      configured: false,
      connected: false,
      error: 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.',
    };
  }

  try {
    const { error } = await supabase.auth.getSession();
    if (error) {
      return {
        configured: true,
        connected: false,
        error: error.message,
      };
    }
    return {
      configured: true,
      connected: true,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : 'Unknown Supabase connection error.',
    };
  }
}
