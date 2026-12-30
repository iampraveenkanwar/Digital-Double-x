-- Migration 3: Atomic Server-Side License Validation & Device Registration RPC
-- Project Mirage (Supabase PostgreSQL)
-- Placed in public so supabaseAdmin.rpc() can call it, but REVOKE ALL from public/anon/authenticated
-- ensures ONLY service_role (Edge Functions) can execute it.

create or replace function public.validate_and_register_device(
  p_user_id uuid,
  p_device_id text,
  p_device_name text default 'iPhone Safari PWA'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_license public.licenses%rowtype;
  v_existing_device public.devices%rowtype;
  v_active_count integer;
begin
  -- 0. Validate device_id input
  if p_device_id is null or length(trim(p_device_id)) < 8 then
    return jsonb_build_object(
      'valid', false,
      'reason', 'INVALID_DEVICE_ID'
    );
  end if;

  -- 1. Verify user profile is active
  select * into v_profile
  from public.profiles
  where id = p_user_id;

  if not found or not v_profile.is_active then
    return jsonb_build_object(
      'valid', false,
      'reason', 'ACCOUNT_INACTIVE'
    );
  end if;

  -- 2. Lock the user's active license row to serialize concurrent device activations
  --    Explicitly filters status = 'active' (suspended, revoked, expired are rejected)
  select * into v_license
  from public.licenses
  where user_id = p_user_id
    and status = 'active'
  for update;

  if not found then
    return jsonb_build_object(
      'valid', false,
      'reason', 'NO_ACTIVE_LICENSE'
    );
  end if;

  -- 3. Check expiry using PostgreSQL server time now() (never client clock)
  if v_license.expires_at is not null and v_license.expires_at <= now() then
    update public.licenses
    set status = 'expired'
    where id = v_license.id;

    insert into public.audit_logs (
      admin_id,
      target_user_id,
      license_id,
      action,
      metadata
    )
    values (
      null,
      p_user_id,
      v_license.id,
      'license_expired',
      jsonb_build_object(
        'previousStatus', v_license.status,
        'newStatus', 'expired',
        'expiresAt', v_license.expires_at,
        'reason', 'expired_during_validation'
      )
    );

    return jsonb_build_object(
      'valid', false,
      'reason', 'LICENSE_EXPIRED',
      'expiresAt', v_license.expires_at
    );
  end if;

  -- 4. Check if this persistent device_id is already registered on this license
  select * into v_existing_device
  from public.devices
  where license_id = v_license.id
    and device_id = p_device_id;

  if found then
    if not v_existing_device.is_active then
      return jsonb_build_object(
        'valid', false,
        'reason', 'DEVICE_REVOKED'
      );
    end if;

    update public.devices
    set last_seen_at = now(),
        device_name = coalesce(nullif(trim(p_device_name), ''), device_name)
    where id = v_existing_device.id;

    select count(*) into v_active_count
    from public.devices
    where license_id = v_license.id
      and is_active = true;

    return jsonb_build_object(
      'valid', true,
      'role', v_profile.role,
      'licenseId', v_license.id,
      'licenseType', v_license.license_type,
      'expiresAt', v_license.expires_at,
      'maxDevices', v_license.max_devices,
      'activeDevices', v_active_count
    );
  end if;

  -- 5. New device: atomically enforce max_devices (default 2) over active devices only
  select count(*) into v_active_count
  from public.devices
  where license_id = v_license.id
    and is_active = true;

  if v_active_count >= v_license.max_devices then
    return jsonb_build_object(
      'valid', false,
      'reason', 'DEVICE_LIMIT_REACHED',
      'maxDevices', v_license.max_devices,
      'activeDevices', v_active_count
    );
  end if;

  insert into public.devices (user_id, license_id, device_id, device_name, registered_at, last_seen_at, is_active)
  values (p_user_id, v_license.id, p_device_id, coalesce(nullif(trim(p_device_name), ''), 'iPhone Safari PWA'), now(), now(), true);

  return jsonb_build_object(
    'valid', true,
    'role', v_profile.role,
    'licenseId', v_license.id,
    'licenseType', v_license.license_type,
    'expiresAt', v_license.expires_at,
    'maxDevices', v_license.max_devices,
    'activeDevices', v_active_count + 1
  );
end;
$$;

revoke all on function public.validate_and_register_device(uuid, text, text) from public, anon, authenticated;
grant execute on function public.validate_and_register_device(uuid, text, text) to service_role;
