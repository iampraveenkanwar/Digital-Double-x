import React, { useState } from 'react';
import {
  LicenseValidationResult,
  signInWithEmailPassword,
  signOutMirage,
  updateUserPassword,
} from '../services/authLicenseService';

interface AuthGateScreenProps {
  isAuthenticated: boolean;
  needsPasswordSetup?: boolean;
  userEmail: string | null;
  licenseResult: LicenseValidationResult | null;
  isChecking: boolean;
  onRetryValidation: () => void;
  onSignedIn: () => void;
  onPasswordSet?: () => void;
}

function formatLicenseReason(result: LicenseValidationResult | null): string {
  if (!result) return 'Verifying license…';
  switch (result.reason) {
    case 'NO_ACTIVE_LICENSE':
      return 'No active license is assigned to this account. Contact your administrator.';
    case 'LICENSE_EXPIRED':
      return 'Your license has expired. Contact your administrator to extend or renew.';
    case 'DEVICE_LIMIT_REACHED':
      return `Device limit reached (${result.activeDevices ?? 2}/${result.maxDevices ?? 2} devices active). Ask your administrator to remove an old device.`;
    case 'DEVICE_REVOKED':
      return 'This device has been deactivated by an administrator.';
    case 'ACCOUNT_INACTIVE':
      return 'This account has been deactivated.';
    case 'OFFLINE_NO_VERIFIED_LICENSE':
      return 'Connect to the internet once to verify your license.';
    default:
      return result.reason ?? 'Unable to verify license.';
  }
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  isAuthenticated,
  needsPasswordSetup = false,
  userEmail,
  licenseResult,
  isChecking,
  onRetryValidation,
  onSignedIn,
  onPasswordSet,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePasswordSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const { error: updErr } = await updateUserPassword(password);
    setSubmitting(false);

    if (updErr) {
      setError(updErr);
      return;
    }

    setPassword('');
    setConfirmPassword('');
    onPasswordSet?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    setError(null);

    const { error: signInErr } = await signInWithEmailPassword(email, password);
    setSubmitting(false);

    if (signInErr) {
      setError(signInErr);
      return;
    }

    onSignedIn();
  };

  if (isAuthenticated && isChecking) {
    return (
      <div className="mirage-scroll aurora-bg" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="mirage-loader-wrap" aria-label="Loading Digital Double X">
          <img
            src="./icons/icon-192.png"
            alt="Digital Double X"
            className="mirage-loader-icon"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mirage-scroll aurora-bg" style={{ display: 'flex', alignItems: 'center' }}>
      <div className="mirage-container" style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 4 }}>
          <div className="mirage-kicker">Digital Double X</div>
          <h1 className="mirage-title" style={{ marginTop: 6 }}>
            {needsPasswordSetup
              ? 'Create Your Password'
              : isAuthenticated
              ? 'License Status'
              : 'Performer Sign In'}
          </h1>
        </div>

        <div className="mirage-card">
          {needsPasswordSetup ? (
            <form onSubmit={(e) => void handlePasswordSetup(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                Welcome{userEmail ? `, ${userEmail}` : ''}. Set a password to activate your account.
              </div>
              <div className="mirage-slider-group">
                <label className="mirage-slider-label" htmlFor="mirage-new-password">
                  New Password (min 8 chars)
                </label>
                <input
                  id="mirage-new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(9, 6, 7, 0.65)',
                    color: 'var(--text-primary)',
                    fontSize: 14,
                    outline: 'none',
                  }}
                />
              </div>
              <div className="mirage-slider-group">
                <label className="mirage-slider-label" htmlFor="mirage-confirm-password">
                  Confirm Password
                </label>
                <input
                  id="mirage-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(9, 6, 7, 0.65)',
                    color: 'var(--text-primary)',
                    fontSize: 14,
                    outline: 'none',
                  }}
                />
              </div>
              {error && (
                <div style={{ fontSize: 12, color: '#fca5a5', lineHeight: 1.4 }}>{error}</div>
              )}
              <button
                type="submit"
                className="mirage-btn mirage-btn-primary"
                disabled={submitting}
              >
                {submitting ? 'Saving Password…' : 'Save Password & Continue'}
              </button>
            </form>
          ) : !isAuthenticated ? (
            <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="mirage-slider-group">
                <label className="mirage-slider-label" htmlFor="mirage-email">
                  Email
                </label>
                <input
                  id="mirage-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="performer@example.com"
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(9, 6, 7, 0.65)',
                    color: 'var(--text-primary)',
                    fontSize: 14,
                    outline: 'none',
                  }}
                />
              </div>

              <div className="mirage-slider-group">
                <label className="mirage-slider-label" htmlFor="mirage-password">
                  Password
                </label>
                <input
                  id="mirage-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(9, 6, 7, 0.65)',
                    color: 'var(--text-primary)',
                    fontSize: 14,
                    outline: 'none',
                  }}
                />
              </div>

              {error && (
                <div style={{ fontSize: 12, color: '#fca5a5', lineHeight: 1.4 }}>{error}</div>
              )}

              <button
                type="submit"
                className="mirage-btn mirage-btn-primary"
                disabled={submitting || isChecking}
              >
                {submitting ? 'Signing In…' : 'Sign In'}
              </button>

              <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.4 }}>
                Invite-only access. Public sign-ups are disabled.
              </div>
            </form>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="mirage-row">
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Account</span>
                <span className="mirage-mono" style={{ fontSize: 12 }}>
                  {userEmail ?? 'Signed In'}
                </span>
              </div>

              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid rgba(239, 68, 68, 0.36)',
                  fontSize: 13,
                  color: '#fecaca',
                  lineHeight: 1.45,
                }}
              >
                {isChecking ? 'Validating license with server…' : formatLicenseReason(licenseResult)}
              </div>

              <div className="mirage-btn-row">
                <button
                  type="button"
                  className="mirage-btn mirage-btn-primary"
                  disabled={isChecking}
                  onClick={onRetryValidation}
                >
                  {isChecking ? 'Checking…' : 'Retry'}
                </button>
                <button
                  type="button"
                  className="mirage-btn"
                  onClick={() => void signOutMirage()}
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
