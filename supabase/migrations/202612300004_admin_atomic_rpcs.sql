-- Migration 4: Atomic Admin Management RPCs with Transactional Audit Logging
-- Project Mirage (Supabase PostgreSQL)
-- Callable ONLY by service_role (Edge Functions).

-- Allow 'license_expired' in audit_logs.action for automatic expiration transitions
alter table public.audit_logs drop constraint if exists audit_logs_action_check;
alter table public.audit_logs
  add constraint audit_logs_action_check check (
    action in (
      'user_invited',
      'license_created',
      'license_extended',
      'license_suspended',
      'license_reactivated',
      'license_revoked',
      'license_expired',
      'device_removed'
    )
  );

-- Helper to serialize a license row WITHOUT exposing license_key_hash
create or replace function private.sanitize_license_row(p_lic public.licenses)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_lic.id,
    'user_id', p_lic.user_id,
    'license_key_prefix', p_lic.license_key_prefix,
    'license_type', p_lic.license_type,
    'status', p_lic.status,
    'activated_at', p_lic.activated_at,
    'expires_at', p_lic.expires_at,
    'max_devices', p_lic.max_devices,
    'revoked_at', p_lic.revoked_at,
    'revoked_by', p_lic.revoked_by,
    'revocation_reason', p_lic.revocation_reason,
    'notes', p_lic.notes,
    'created_at', p_lic.created_at,
    'updated_at', p_lic.updated_at
  );
$$;

-- 1. Create License (with server-time expiry, inactive account guard, and expired-replacement audit)
create or replace function public.admin_create_license(
  p_admin_id uuid,
  p_target_user_id uuid,
  p_key_hash text,
  p_key_prefix text,
  p_license_type text,
  p_max_devices integer default 2,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_ok boolean;
  v_target_profile public.profiles%rowtype;
  v_expired_prev public.licenses%rowtype;
  v_expires_at timestamptz;
  v_created public.licenses%rowtype;
begin
  if p_admin_id is null or p_target_user_id is null then
    raise exception 'admin_id and target_user_id are required.';
  end if;

  select exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'admin' and is_active = true
  ) into v_admin_ok;

  if not v_admin_ok then
    raise exception 'Forbidden: administrator authorization failed.';
  end if;

  if p_license_type is null or p_license_type not in ('trial', '30-day', '6-month', '1-year', 'lifetime') then
    raise exception 'Invalid license_type.';
  end if;

  if p_max_devices is null or p_max_devices < 1 or p_max_devices > 20 then
    raise exception 'Invalid max_devices (must be 1..20).';
  end if;

  if p_key_hash is null or length(trim(p_key_hash)) < 32 or p_key_prefix is null or length(trim(p_key_prefix)) < 4 then
    raise exception 'Invalid license key hash or prefix.';
  end if;

  select * into v_target_profile
  from public.profiles
  where id = p_target_user_id
  for update;

  if not found then
    raise exception 'Target user profile not found.';
  end if;

  if not v_target_profile.is_active then
    raise exception 'Cannot issue a license for an inactive user account.';
  end if;

  -- If an existing active license is past-due, transition it to expired and record an audit row
  select * into v_expired_prev
  from public.licenses
  where user_id = p_target_user_id
    and status = 'active'
    and expires_at is not null
    and expires_at <= now()
  for update;

  if found then
    update public.licenses
    set status = 'expired'
    where id = v_expired_prev.id;

    insert into public.audit_logs (
      admin_id,
      target_user_id,
      license_id,
      action,
      metadata
    )
    values (
      p_admin_id,
      p_target_user_id,
      v_expired_prev.id,
      'license_expired',
      jsonb_build_object(
        'previousStatus', v_expired_prev.status,
        'resultingStatus', 'expired',
        'expiresAt', v_expired_prev.expires_at,
        'reason', 'Auto-expired before replacement license creation'
      )
    );
  end if;

  v_expires_at := public.compute_license_expiry(p_license_type, now());

  insert into public.licenses (
    user_id,
    license_key_hash,
    license_key_prefix,
    license_type,
    status,
    expires_at,
    max_devices,
    notes
  )
  values (
    p_target_user_id,
    p_key_hash,
    p_key_prefix,
    p_license_type,
    'active',
    v_expires_at,
    p_max_devices,
    p_notes
  )
  returning * into v_created;

  insert into public.audit_logs (
    admin_id,
    target_user_id,
    license_id,
    action,
    metadata
  )
  values (
    p_admin_id,
    p_target_user_id,
    v_created.id,
    'license_created',
    jsonb_build_object(
      'licenseType', p_license_type,
      'maxDevices', p_max_devices,
      'prefix', p_key_prefix,
      'expiresAt', v_expires_at
    )
  );

  return jsonb_build_object('ok', true, 'license', private.sanitize_license_row(v_created));
end;
$$;

-- 2. Extend License (uses server time now() and logs previous + resulting status)
create or replace function public.admin_extend_license(
  p_admin_id uuid,
  p_license_id uuid,
  p_extension_type text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_ok boolean;
  v_existing public.licenses%rowtype;
  v_base_time timestamptz;
  v_new_expires_at timestamptz;
  v_updated public.licenses%rowtype;
begin
  if p_admin_id is null or p_license_id is null then
    raise exception 'admin_id and license_id are required.';
  end if;

  select exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'admin' and is_active = true
  ) into v_admin_ok;

  if not v_admin_ok then
    raise exception 'Forbidden: administrator authorization failed.';
  end if;

  if p_extension_type is null or p_extension_type not in ('trial', '30-day', '6-month', '1-year', 'lifetime') then
    raise exception 'Invalid extension license_type.';
  end if;

  select * into v_existing
  from public.licenses
  where id = p_license_id
  for update;

  if not found then
    raise exception 'License not found.';
  end if;

  if v_existing.status = 'revoked' then
    raise exception 'Cannot extend a revoked license; issue a replacement license instead.';
  end if;

  if v_existing.expires_at is not null and v_existing.expires_at > now() then
    v_base_time := v_existing.expires_at;
  else
    v_base_time := now();
  end if;

  v_new_expires_at := public.compute_license_expiry(p_extension_type, v_base_time);

  update public.licenses
  set license_type = p_extension_type,
      expires_at = v_new_expires_at,
      status = case when status = 'expired' then 'active' else status end
  where id = p_license_id
  returning * into v_updated;

  insert into public.audit_logs (
    admin_id,
    target_user_id,
    license_id,
    action,
    metadata
  )
  values (
    p_admin_id,
    v_updated.user_id,
    v_updated.id,
    'license_extended',
    jsonb_build_object(
      'extensionType', p_extension_type,
      'previousStatus', v_existing.status,
      'resultingStatus', v_updated.status,
      'previousExpiresAt', v_existing.expires_at,
      'newExpiresAt', v_new_expires_at
    )
  );

  return jsonb_build_object('ok', true, 'license', private.sanitize_license_row(v_updated));
end;
$$;

-- 3. Suspend or Reactivate License (commits expired transition + audit log without rollback)
create or replace function public.admin_set_license_status(
  p_admin_id uuid,
  p_license_id uuid,
  p_new_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_ok boolean;
  v_existing public.licenses%rowtype;
  v_updated public.licenses%rowtype;
  v_audit_action text;
begin
  if p_admin_id is null or p_license_id is null then
    raise exception 'admin_id and license_id are required.';
  end if;

  select exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'admin' and is_active = true
  ) into v_admin_ok;

  if not v_admin_ok then
    raise exception 'Forbidden: administrator authorization failed.';
  end if;

  if p_new_status is null or p_new_status not in ('suspended', 'active') then
    raise exception 'Invalid target status.';
  end if;

  select * into v_existing
  from public.licenses
  where id = p_license_id
  for update;

  if not found then
    raise exception 'License not found.';
  end if;

  if v_existing.status = 'revoked' then
    raise exception 'Revoked licenses cannot be suspended or reactivated.';
  end if;

  if v_existing.status = p_new_status then
    raise exception 'License is already %.', p_new_status;
  end if;

  -- If attempting to reactivate an expired license, commit status='expired' + audit row and return structured failure
  if p_new_status = 'active' and v_existing.expires_at is not null and v_existing.expires_at <= now() then
    if v_existing.status <> 'expired' then
      update public.licenses
      set status = 'expired'
      where id = p_license_id
      returning * into v_updated;

      insert into public.audit_logs (
        admin_id,
        target_user_id,
        license_id,
        action,
        metadata
      )
      values (
        p_admin_id,
        v_updated.user_id,
        v_updated.id,
        'license_expired',
        jsonb_build_object(
          'previousStatus', v_existing.status,
          'resultingStatus', 'expired',
          'expiresAt', v_existing.expires_at,
          'reason', 'Reactivation attempted on expired license'
        )
      );
    else
      v_updated := v_existing;
    end if;

    return jsonb_build_object(
      'ok', false,
      'reason', 'LICENSE_EXPIRED',
      'message', 'Cannot reactivate an expired license; extend or issue a replacement license.',
      'license', private.sanitize_license_row(v_updated)
    );
  end if;

  update public.licenses
  set status = p_new_status
  where id = p_license_id
  returning * into v_updated;

  v_audit_action := case
    when p_new_status = 'suspended' then 'license_suspended'
    else 'license_reactivated'
  end;

  insert into public.audit_logs (
    admin_id,
    target_user_id,
    license_id,
    action,
    metadata
  )
  values (
    p_admin_id,
    v_updated.user_id,
    v_updated.id,
    v_audit_action,
    jsonb_build_object(
      'previousStatus', v_existing.status,
      'newStatus', p_new_status
    )
  );

  return jsonb_build_object('ok', true, 'license', private.sanitize_license_row(v_updated));
end;
$$;

-- 4. Revoke License (irreversible revocation + server timestamp + audit log)
create or replace function public.admin_revoke_license(
  p_admin_id uuid,
  p_license_id uuid,
  p_reason text default 'Revoked by administrator'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_ok boolean;
  v_existing public.licenses%rowtype;
  v_updated public.licenses%rowtype;
  v_clean_reason text;
begin
  if p_admin_id is null or p_license_id is null then
    raise exception 'admin_id and license_id are required.';
  end if;

  select exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'admin' and is_active = true
  ) into v_admin_ok;

  if not v_admin_ok then
    raise exception 'Forbidden: administrator authorization failed.';
  end if;

  select * into v_existing
  from public.licenses
  where id = p_license_id
  for update;

  if not found then
    raise exception 'License not found.';
  end if;

  if v_existing.status = 'revoked' then
    raise exception 'License is already revoked.';
  end if;

  v_clean_reason := coalesce(nullif(trim(p_reason), ''), 'Revoked by administrator');

  update public.licenses
  set status = 'revoked',
      revoked_at = now(),
      revoked_by = p_admin_id,
      revocation_reason = v_clean_reason
  where id = p_license_id
  returning * into v_updated;

  insert into public.audit_logs (
    admin_id,
    target_user_id,
    license_id,
    action,
    metadata
  )
  values (
    p_admin_id,
    v_updated.user_id,
    v_updated.id,
    'license_revoked',
    jsonb_build_object(
      'previousStatus', v_existing.status,
      'reason', v_clean_reason
    )
  );

  return jsonb_build_object('ok', true, 'license', private.sanitize_license_row(v_updated));
end;
$$;

-- 5. Remove Device (soft-deactivate to preserve history + atomic audit log)
create or replace function public.admin_remove_device(
  p_admin_id uuid,
  p_device_row_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_ok boolean;
  v_existing public.devices%rowtype;
  v_updated public.devices%rowtype;
begin
  if p_admin_id is null or p_device_row_id is null then
    raise exception 'admin_id and device_row_id are required.';
  end if;

  select exists (
    select 1 from public.profiles
    where id = p_admin_id and role = 'admin' and is_active = true
  ) into v_admin_ok;

  if not v_admin_ok then
    raise exception 'Forbidden: administrator authorization failed.';
  end if;

  select * into v_existing
  from public.devices
  where id = p_device_row_id
  for update;

  if not found then
    raise exception 'Device not found.';
  end if;

  if not v_existing.is_active then
    raise exception 'Device is already removed.';
  end if;

  update public.devices
  set is_active = false
  where id = p_device_row_id
  returning * into v_updated;

  insert into public.audit_logs (
    admin_id,
    target_user_id,
    license_id,
    device_id,
    action,
    metadata
  )
  values (
    p_admin_id,
    v_updated.user_id,
    v_updated.license_id,
    v_updated.id,
    'device_removed',
    jsonb_build_object(
      'deviceName', v_updated.device_name,
      'deviceId', v_updated.device_id
    )
  );

  return jsonb_build_object('ok', true, 'device', to_jsonb(v_updated));
end;
$$;

-- Lock down execution strictly to service_role
revoke all on function public.admin_create_license(uuid, uuid, text, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.admin_create_license(uuid, uuid, text, text, text, integer, text) to service_role;

revoke all on function public.admin_extend_license(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_extend_license(uuid, uuid, text) to service_role;

revoke all on function public.admin_set_license_status(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_set_license_status(uuid, uuid, text) to service_role;

revoke all on function public.admin_revoke_license(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_revoke_license(uuid, uuid, text) to service_role;

revoke all on function public.admin_remove_device(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_remove_device(uuid, uuid) to service_role;
