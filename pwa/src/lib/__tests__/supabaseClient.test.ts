import { describe, expect, it } from 'vitest';
import { createMirageSupabaseClient } from '../supabaseClient';

describe('createMirageSupabaseClient', () => {
  it('returns null when URL or key is missing', () => {
    expect(createMirageSupabaseClient('', 'some-key')).toBeNull();
    expect(createMirageSupabaseClient('https://example.supabase.co', '')).toBeNull();
  });

  it('initializes a Supabase client when valid URL and key are provided', () => {
    const client = createMirageSupabaseClient(
      'https://example.supabase.co',
      'sb_publishable_example_key'
    );
    expect(client).not.toBeNull();
    expect(typeof client?.auth.getSession).toBe('function');
  });
});
