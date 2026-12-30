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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ valid: false, reason: 'METHOD_NOT_ALLOWED' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse({ valid: false, reason: 'SERVER_MISCONFIGURED' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ valid: false, reason: 'UNAUTHORIZED' }, 401);
  }

  // 1. Verify the incoming user's JWT cryptographically (never trust frontend user IDs)
  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ valid: false, reason: 'INVALID_SESSION' }, 401);
  }

  // 2. Parse and validate device payload (user ID is strictly derived from verified user.id above)
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonResponse({ valid: false, reason: 'INVALID_JSON' }, 400);
  }

  if (rawBody === null || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return jsonResponse({ valid: false, reason: 'INVALID_BODY' }, 400);
  }

  const bodyObj = rawBody as Record<string, unknown>;
  const deviceId = typeof bodyObj.deviceId === 'string' ? bodyObj.deviceId.trim() : '';
  if (deviceId.length < 8 || deviceId.length > 128) {
    return jsonResponse({ valid: false, reason: 'INVALID_DEVICE_ID' }, 400);
  }

  let deviceName = 'iPhone Safari PWA';
  if (typeof bodyObj.deviceName === 'string' && bodyObj.deviceName.trim().length > 0) {
    deviceName = bodyObj.deviceName.trim().slice(0, 80);
  }

  // 3. Call atomic server-side RPC using service_role ONLY after auth verification
  const serviceClient = createClient(supabaseUrl, serviceRoleKey);
  const { data, error } = await serviceClient.rpc('validate_and_register_device', {
    p_user_id: user.id,
    p_device_id: deviceId,
    p_device_name: deviceName,
  });

  if (error) {
    return jsonResponse({ valid: false, reason: 'VALIDATION_FAILED' }, 500);
  }

  const result = data as Record<string, unknown>;
  const status = result?.valid === true ? 200 : 403;
  return jsonResponse(result, status);
});
