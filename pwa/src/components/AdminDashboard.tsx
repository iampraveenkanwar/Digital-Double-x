import React, { useEffect, useState } from 'react';
import { callAdminManage } from '../services/authLicenseService';

interface AdminProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: 'admin' | 'user';
  is_active: boolean;
  created_at: string;
}

interface AdminLicense {
  id: string;
  user_id: string;
  license_key_prefix: string;
  license_type: 'trial' | '30-day' | '6-month' | '1-year' | 'lifetime';
  status: 'active' | 'expired' | 'suspended' | 'revoked';
  expires_at: string | null;
  max_devices: number;
}

interface AdminDevice {
  id: string;
  user_id: string;
  license_id: string;
  device_name: string;
  is_active: boolean;
  last_seen_at: string;
}

interface AuditLogRow {
  id: string;
  action: string;
  target_user_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface AdminDashboardProps {
  onBack: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBack }) => {
  const [tab, setTab] = useState<'users' | 'audit'>('users');
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [licenses, setLicenses] = useState<AdminLicense[]>([]);
  const [devices, setDevices] = useState<AdminDevice[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [plaintextKeyBanner, setPlaintextKeyBanner] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [newLicenseType, setNewLicenseType] = useState<'trial' | '30-day' | '6-month' | '1-year' | 'lifetime'>('30-day');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    const [usersRes, auditRes] = await Promise.all([
      callAdminManage<{ profiles: AdminProfile[]; licenses: AdminLicense[]; devices: AdminDevice[] }>('list_users'),
      callAdminManage<{ logs: AuditLogRow[] }>('list_audit_logs'),
    ]);

    if (usersRes.error) {
      setError(usersRes.error);
    } else if (usersRes.data) {
      setProfiles(usersRes.data.profiles ?? []);
      setLicenses(usersRes.data.licenses ?? []);
      setDevices(usersRes.data.devices ?? []);
    }

    if (auditRes.data) {
      setAuditLogs(auditRes.data.logs ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = inviteEmail.trim();
    if (!targetEmail || inviting) return;
    setInviting(true);
    setError(null);
    setStatusBanner(null);

    const res = await callAdminManage('invite_user', {
      email: targetEmail,
      fullName: inviteName.trim(),
    });
    setInviting(false);

    if (res.error) {
      setError(res.error);
      return;
    }
    setInviteEmail('');
    setInviteName('');
    setStatusBanner(`Invite sent to ${targetEmail}.`);
    await loadData();
  };

  const handleCreateLicense = async (userId: string) => {
    setError(null);
    setPlaintextKeyBanner(null);
    const res = await callAdminManage<{ plaintextKeyOnce?: string }>('create_license', {
      userId,
      licenseType: newLicenseType,
      maxDevices: 2,
    });
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.data?.plaintextKeyOnce) {
      setPlaintextKeyBanner(res.data.plaintextKeyOnce);
    }
    await loadData();
  };

  const runLicenseAction = async (action: string, payload: Record<string, unknown>) => {
    setError(null);
    const res = await callAdminManage(action, payload);
    if (res.error) {
      setError(res.error);
      return;
    }
    await loadData();
  };

  return (
    <div className="mirage-scroll aurora-bg">
      <div className="mirage-container">
        <div className="mirage-header">
          <div>
            <div className="mirage-kicker">Private Admin</div>
            <h1 className="mirage-title">License Console</h1>
          </div>
          <button type="button" className="mirage-btn" onClick={onBack}>
            Back to App
          </button>
        </div>

        <div className="mirage-segmented">
          <button
            type="button"
            className={tab === 'users' ? 'active' : ''}
            onClick={() => setTab('users')}
          >
            Users &amp; Licenses
          </button>
          <button
            type="button"
            className={tab === 'audit' ? 'active' : ''}
            onClick={() => setTab('audit')}
          >
            Audit Logs
          </button>
        </div>

        {error && (
          <div
            className="mirage-card"
            style={{ borderColor: 'rgba(239, 68, 68, 0.5)', color: '#fecaca', fontSize: 13 }}
          >
            {error}
          </div>
        )}

        {statusBanner && (
          <div
            className="mirage-card"
            style={{ borderColor: 'rgba(16, 185, 129, 0.55)', color: '#6ee7b7', fontSize: 13 }}
          >
            {statusBanner}
          </div>
        )}

        {plaintextKeyBanner && (
          <div
            className="mirage-card"
            style={{ borderColor: 'rgba(16, 185, 129, 0.6)', fontSize: 12 }}
          >
            <div style={{ fontWeight: 700, color: '#6ee7b7' }}>
              One-Time License Key (copy now — never shown again):
            </div>
            <div className="mirage-mono" style={{ fontSize: 13, wordBreak: 'break-all' }}>
              {plaintextKeyBanner}
            </div>
          </div>
        )}

        {tab === 'users' ? (
          <>
            <div className="mirage-card">
              <div style={{ fontSize: 13, fontWeight: 700 }}>Invite User</div>
              <form onSubmit={(e) => void handleInvite(e)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="email"
                  required
                  placeholder="Email address"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(9, 6, 7, 0.6)',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                />
                <input
                  type="text"
                  placeholder="Full name (optional)"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(9, 6, 7, 0.6)',
                    color: 'var(--text-primary)',
                    fontSize: 13,
                  }}
                />
                <button type="submit" className="mirage-btn mirage-btn-primary" disabled={inviting}>
                  {inviting ? 'Sending Invite…' : 'Send Invite'}
                </button>
              </form>
            </div>

            <div className="mirage-card">
              <div className="mirage-row">
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>New License Plan</span>
                <select
                  value={newLicenseType}
                  onChange={(e) => setNewLicenseType(e.target.value as typeof newLicenseType)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: '#1c181a',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 12,
                  }}
                >
                  <option value="trial">Trial (7 days)</option>
                  <option value="30-day">30-Day</option>
                  <option value="6-month">6-Month</option>
                  <option value="1-year">1-Year</option>
                  <option value="lifetime">Lifetime</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="mirage-card" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Loading accounts…
              </div>
            ) : (
              profiles.map((prof) => {
                const userLicenses = licenses.filter((l) => l.user_id === prof.id);
                const activeLicense = userLicenses.find((l) => l.status === 'active') ?? userLicenses[0];
                const userDevices = devices.filter((d) => d.user_id === prof.id && d.is_active);

                return (
                  <div key={prof.id} className="mirage-card">
                    <div className="mirage-row">
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700 }}>{prof.email}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {prof.role.toUpperCase()} · {prof.is_active ? 'Active' : 'Inactive'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="mirage-btn mirage-btn-highlight"
                        style={{ padding: '6px 10px', fontSize: 11 }}
                        onClick={() => void handleCreateLicense(prof.id)}
                      >
                        Issue License
                      </button>
                    </div>

                    {activeLicense && (
                      <div
                        style={{
                          borderTop: '1px solid var(--border-subtle)',
                          paddingTop: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div className="mirage-row" style={{ fontSize: 12 }}>
                          <span>
                            {activeLicense.license_type} ({activeLicense.status})
                          </span>
                          <span className="mirage-mono">
                            {activeLicense.expires_at
                              ? new Date(activeLicense.expires_at).toLocaleDateString()
                              : 'Lifetime'}
                          </span>
                        </div>
                        <div className="mirage-btn-row">
                          <button
                            type="button"
                            className="mirage-btn"
                            style={{ padding: '7px 10px', fontSize: 11 }}
                            onClick={() =>
                              void runLicenseAction('extend_license', {
                                licenseId: activeLicense.id,
                                licenseType: newLicenseType,
                              })
                            }
                          >
                            Extend ({newLicenseType})
                          </button>
                          {activeLicense.status === 'active' ? (
                            <button
                              type="button"
                              className="mirage-btn"
                              style={{ padding: '7px 10px', fontSize: 11 }}
                              onClick={() =>
                                void runLicenseAction('suspend_license', { licenseId: activeLicense.id })
                              }
                            >
                              Suspend
                            </button>
                          ) : activeLicense.status === 'suspended' ? (
                            <button
                              type="button"
                              className="mirage-btn mirage-btn-highlight"
                              style={{ padding: '7px 10px', fontSize: 11 }}
                              onClick={() =>
                                void runLicenseAction('reactivate_license', { licenseId: activeLicense.id })
                              }
                            >
                              Reactivate
                            </button>
                          ) : null}
                        </div>
                        {activeLicense.status !== 'revoked' && (
                          <button
                            type="button"
                            className="mirage-btn mirage-btn-danger"
                            style={{ padding: '7px 10px', fontSize: 11 }}
                            onClick={() =>
                              void runLicenseAction('revoke_license', { licenseId: activeLicense.id })
                            }
                          >
                            Revoke License
                          </button>
                        )}
                      </div>
                    )}

                    {userDevices.length > 0 && (
                      <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 6 }}>
                          Active Devices ({userDevices.length})
                        </div>
                        {userDevices.map((dev) => (
                          <div key={dev.id} className="mirage-row" style={{ fontSize: 12, marginTop: 4 }}>
                            <span>{dev.device_name}</span>
                            <button
                              type="button"
                              className="mirage-btn mirage-btn-danger"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              onClick={() =>
                                void runLicenseAction('remove_device', { deviceRowId: dev.id })
                              }
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </>
        ) : (
          <div className="mirage-card">
            {auditLogs.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No audit entries yet.</div>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    borderBottom: '1px solid var(--border-subtle)',
                    paddingBottom: 8,
                    fontSize: 12,
                  }}
                >
                  <div className="mirage-row">
                    <span className="mirage-mono" style={{ fontWeight: 700 }}>
                      {log.action}
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="mirage-mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {JSON.stringify(log.metadata)}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
