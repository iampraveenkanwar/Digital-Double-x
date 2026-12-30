import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateLicenseKey(): { plaintext: string; prefix: string } {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  const groups = hex.match(/.{1,4}/g) ?? [];
  const plaintext = `MIR-${groups.join('-')}`;
  return { plaintext, prefix: plaintext.slice(0, 8) };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Server misconfigured' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  // 1. Verify caller JWT
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: 'Invalid session' }, 401);
  }

  // 2. Verify administrator role server-side (never trust frontend role claims)
  const serviceClient = createClient(supabaseUrl, serviceRoleKey);
  const { data: adminProfile, error: profileErr } = await serviceClient
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', user.id)
    .single();

  if (profileErr || !adminProfile || adminProfile.role !== 'admin' || !adminProfile.is_active) {
    return jsonResponse({ error: 'Forbidden: administrator access required' }, 403);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  if (rawBody === null || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return jsonResponse({ error: 'Request body must be a JSON object' }, 400);
  }

  const bodyObj = rawBody as Record<string, unknown>;
  if (typeof bodyObj.action !== 'string' || bodyObj.action.trim().length === 0) {
    return jsonResponse({ error: 'action must be a non-empty string' }, 400);
  }

  if (
    bodyObj.payload !== undefined &&
    (bodyObj.payload === null || typeof bodyObj.payload !== 'object' || Array.isArray(bodyObj.payload))
  ) {
    return jsonResponse({ error: 'payload must be a JSON object when provided' }, 400);
  }

  const action = bodyObj.action.trim();
  const payload = (bodyObj.payload as Record<string, unknown> | undefined) ?? {};

  // Used only for invite_user (external Auth API + DB audit cannot share one Postgres transaction)
  const writeAudit = async (entry: {
    action: string;
    target_user_id?: string | null;
    license_id?: string | null;
    device_id?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<string | null> => {
    const { error: auditErr } = await serviceClient.from('audit_logs').insert({
      admin_id: user.id,
      target_user_id: entry.target_user_id ?? null,
      license_id: entry.license_id ?? null,
      device_id: entry.device_id ?? null,
      action: entry.action,
      metadata: entry.metadata ?? {},
    });
    return auditErr ? auditErr.message : null;
  };

  switch (action) {
    case 'list_users': {
      const [{ data: profiles, error: pErr }, { data: licenses, error: lErr }, { data: devices, error: dErr }] =
        await Promise.all([
          serviceClient
            .from('profiles')
            .select('id, email, full_name, role, is_active, created_at, updated_at')
            .order('created_at', { ascending: false }),
          serviceClient
            .from('licenses')
            .select(
              'id, user_id, license_key_prefix, license_type, status, activated_at, expires_at, max_devices, revoked_at, revoked_by, revocation_reason, notes, created_at, updated_at'
            )
            .order('created_at', { ascending: false }),
          serviceClient
            .from('devices')
            .select('id, user_id, license_id, device_id, device_name, registered_at, last_seen_at, is_active')
            .order('registered_at', { ascending: false }),
        ]);

      if (pErr || lErr || dErr) {
        return jsonResponse({ error: 'Failed to load admin data' }, 500);
      }
      return jsonResponse({ profiles, licenses, devices });
    }

    case 'list_audit_logs': {
      const { data: logs, error: err } = await serviceClient
        .from('audit_logs')
        .select('id, admin_id, target_user_id, license_id, device_id, action, metadata, created_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (err) return jsonResponse({ error: err.message }, 500);
      return jsonResponse({ logs });
    }

    case 'invite_user': {
      const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
      const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
      if (!email) return jsonResponse({ error: 'Email is required' }, 400);

      const { data: invited, error: invErr } = await serviceClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName },
      });
      if (invErr || !invited.user) {
        return jsonResponse({ error: invErr?.message ?? 'Failed to invite user' }, 400);
      }

      const auditError = await writeAudit({
        action: 'user_invited',
        target_user_id: invited.user.id,
        metadata: { email, fullName },
      });

      if (auditError) {
        return jsonResponse(
          {
            error: 'User was invited in Supabase Auth, but audit log recording failed.',
            partialFailure: true,
            reconciliation: {
              invitedUserId: invited.user.id,
              email,
              auditError,
            },
          },
          500
        );
      }

      return jsonResponse({ user: invited.user });
    }

    case 'create_license': {
      const targetUserId = typeof payload.userId === 'string' ? payload.userId : '';
      const licenseType = typeof payload.licenseType === 'string' ? payload.licenseType : '30-day';
      const maxDevices = typeof payload.maxDevices === 'number' ? payload.maxDevices : 2;
      const notes = typeof payload.notes === 'string' ? payload.notes : null;

      if (!targetUserId) return jsonResponse({ error: 'userId is required' }, 400);

      const { plaintext, prefix } = generateLicenseKey();
      const keyHash = await sha256Hex(plaintext);

      const { data: res, error: rpcErr } = await serviceClient.rpc('admin_create_license', {
        p_admin_id: user.id,
        p_target_user_id: targetUserId,
        p_key_hash: keyHash,
        p_key_prefix: prefix,
        p_license_type: licenseType,
        p_max_devices: maxDevices,
        p_notes: notes,
      });

      const created = (res as { ok?: boolean; license?: unknown } | null)?.license ?? res;
      if (rpcErr || !created) {
        return jsonResponse({ error: rpcErr?.message ?? 'Failed to create license' }, 400);
      }

      return jsonResponse({ license: created, plaintextKeyOnce: plaintext });
    }

    case 'extend_license': {
      const licenseId = typeof payload.licenseId === 'string' ? payload.licenseId : '';
      const extensionType = typeof payload.licenseType === 'string' ? payload.licenseType : '30-day';
      if (!licenseId) return jsonResponse({ error: 'licenseId is required' }, 400);

      const { data: res, error: rpcErr } = await serviceClient.rpc('admin_extend_license', {
        p_admin_id: user.id,
        p_license_id: licenseId,
        p_extension_type: extensionType,
      });

      const updated = (res as { ok?: boolean; license?: unknown } | null)?.license ?? res;
      if (rpcErr || !updated) {
        return jsonResponse({ error: rpcErr?.message ?? 'Failed to extend license' }, 400);
      }

      return jsonResponse({ license: updated });
    }

    case 'suspend_license': {
      const licenseId = typeof payload.licenseId === 'string' ? payload.licenseId : '';
      if (!licenseId) return jsonResponse({ error: 'licenseId is required' }, 400);

      const { data: result, error: rpcErr } = await serviceClient.rpc('admin_set_license_status', {
        p_admin_id: user.id,
        p_license_id: licenseId,
        p_new_status: 'suspended',
      });

      if (rpcErr || !result) {
        return jsonResponse({ error: rpcErr?.message ?? 'Failed to suspend license' }, 400);
      }

      const typed = result as { ok?: boolean; error?: string; message?: string; license?: unknown };
      if (typed.ok === false) {
        return jsonResponse(
          { error: typed.message ?? 'Cannot suspend license', code: typed.error, license: typed.license },
          400
        );
      }

      return jsonResponse({ license: typed.license ?? result });
    }

    case 'reactivate_license': {
      const licenseId = typeof payload.licenseId === 'string' ? payload.licenseId : '';
      if (!licenseId) return jsonResponse({ error: 'licenseId is required' }, 400);

      const { data: result, error: rpcErr } = await serviceClient.rpc('admin_set_license_status', {
        p_admin_id: user.id,
        p_license_id: licenseId,
        p_new_status: 'active',
      });

      if (rpcErr || !result) {
        return jsonResponse({ error: rpcErr?.message ?? 'Failed to reactivate license' }, 400);
      }

      const typed = result as { ok?: boolean; error?: string; message?: string; license?: unknown };
      if (typed.ok === false) {
        return jsonResponse(
          { error: typed.message ?? 'Cannot reactivate license', code: typed.error, license: typed.license },
          400
        );
      }

      return jsonResponse({ license: typed.license ?? result });
    }

    case 'revoke_license': {
      const licenseId = typeof payload.licenseId === 'string' ? payload.licenseId : '';
      const reason = typeof payload.reason === 'string' ? payload.reason : 'Revoked by administrator';
      if (!licenseId) return jsonResponse({ error: 'licenseId is required' }, 400);

      const { data: res, error: rpcErr } = await serviceClient.rpc('admin_revoke_license', {
        p_admin_id: user.id,
        p_license_id: licenseId,
        p_reason: reason,
      });

      const updated = (res as { ok?: boolean; license?: unknown } | null)?.license ?? res;
      if (rpcErr || !updated) {
        return jsonResponse({ error: rpcErr?.message ?? 'Failed to revoke license' }, 400);
      }

      return jsonResponse({ license: updated });
    }

    case 'remove_device': {
      const deviceRowId = typeof payload.deviceRowId === 'string' ? payload.deviceRowId : '';
      if (!deviceRowId) return jsonResponse({ error: 'deviceRowId is required' }, 400);

      const { data: res, error: rpcErr } = await serviceClient.rpc('admin_remove_device', {
        p_admin_id: user.id,
        p_device_row_id: deviceRowId,
      });

      const updated = (res as { ok?: boolean; device?: unknown } | null)?.device ?? res;
      if (rpcErr || !updated) {
        return jsonResponse({ error: rpcErr?.message ?? 'Failed to remove device' }, 400);
      }

      return jsonResponse({ device: updated });
    }

    default:
      return jsonResponse({ error: `Unknown action: ${action}` }, 400);
  }
});
