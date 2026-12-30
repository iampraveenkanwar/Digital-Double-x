import { describe, expect, it } from 'vitest';
import { getDeviceName, getOrCreateDeviceId } from '../authLicenseService';

describe('authLicenseService helpers', () => {
  it('generates a persistent device ID of at least 8 characters', () => {
    const id1 = getOrCreateDeviceId();
    const id2 = getOrCreateDeviceId();
    expect(id1.length).toBeGreaterThanOrEqual(8);
    expect(id1).toBe(id2);
  });

  it('returns a non-empty device name', () => {
    expect(getDeviceName().length).toBeGreaterThan(0);
  });
});
