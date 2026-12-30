-- Migration 1: Core Auth, Licensing, Devices & Append-Only Audit Schema
-- Project Mirage (Supabase PostgreSQL)

create schema if not exists private;
grant usage on schema private to authenticated, service_role;
revoke all on schema private from public, anon;

-- 1. PROFILES (1:1 with auth.users; deactivation uses is_active = false to preserve history)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  email text not null,
  full_name text,
  role text not null default 'user' check (role in ('admin', 'user')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_email on public.profiles(email);

-- 2. LICENSES (max 1 active license per user; cryptographic SHA-256 key hash only)
create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  license_key_hash text not null unique,
  license_key_prefix text not null,
  license_type text not null check (license_type in ('trial', '30-day', '6-month', '1-year', 'lifetime')),
  status text not null default 'active' check (status in ('active', 'expired', 'suspended', 'revoked')),
  activated_at timestamptz not null default now(),
  expires_at timestamptz,
  max_devices integer not null default 2 check (max_devices between 1 and 20),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id) on delete set null,
  revocation_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_license_expiry_by_type check (
    (license_type = 'lifetime' and expires_at is null)
    or (license_type in ('trial', '30-day', '6-month', '1-year') and expires_at is not null)
  ),
  constraint chk_revocation_fields check (
    (status = 'revoked' and revoked_at is not null)
    or (status <> 'revoked')
  )
);

create index if not exists idx_licenses_user_id on public.licenses(user_id);
create index if not exists idx_licenses_status on public.licenses(status);
create unique index if not exists idx_licenses_one_active_per_user
  on public.licenses(user_id)
  where status = 'active';

-- 3. DEVICES (persistent generated device_id, atomic 2-device limit enforced server-side)
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  license_id uuid not null references public.licenses(id) on delete restrict,
  device_id text not null,
  device_name text not null default 'iPhone Safari PWA',
  registered_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  is_active boolean not null default true,
  constraint devices_license_device_id_unique unique (license_id, device_id)
);

create index if not exists idx_devices_user_id on public.devices(user_id);
create index if not exists idx_devices_license_active on public.devices(license_id, is_active);

-- 4. AUDIT LOGS (strictly append-only; written only by trusted backend/service_role)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  target_user_id uuid references public.profiles(id) on delete set null,
  license_id uuid references public.licenses(id) on delete set null,
  device_id uuid references public.devices(id) on delete set null,
  action text not null check (
    action in (
      'user_invited',
      'license_created',
      'license_extended',
      'license_suspended',
      'license_reactivated',
      'license_revoked',
      'device_removed'
    )
  ),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_admin_created on public.audit_logs(admin_id, created_at desc);
create index if not exists idx_audit_logs_target_created on public.audit_logs(target_user_id, created_at desc);
create index if not exists idx_audit_logs_action_created on public.audit_logs(action, created_at desc);

-- 5. HELPERS & TRIGGERS (all with fixed search_path = '')
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

create trigger trg_licenses_updated_at
before update on public.licenses
for each row execute function private.set_updated_at();

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active = true
  );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated, service_role;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

create or replace function private.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if (
      new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.email is distinct from old.email
    ) then
      raise exception 'Forbidden: protected profile fields (role, is_active, email) cannot be modified via client requests.';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_prevent_profile_privilege_escalation
before update on public.profiles
for each row execute function private.prevent_profile_privilege_escalation();

-- Make audit_logs strictly append-only at the database level
create or replace function private.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only; updates and deletes are prohibited.';
end;
$$;

create trigger trg_audit_logs_immutable
before update or delete on public.audit_logs
for each row execute function private.prevent_audit_log_mutation();

-- Server-time expiry calculation helper (callable only by service_role)
create or replace function public.compute_license_expiry(
  p_license_type text,
  p_base_time timestamptz default null
)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_base timestamptz := coalesce(p_base_time, now());
begin
  case p_license_type
    when 'trial' then return v_base + interval '7 days';
    when '30-day' then return v_base + interval '30 days';
    when '6-month' then return v_base + interval '6 months';
    when '1-year' then return v_base + interval '1 year';
    when 'lifetime' then return null;
    else raise exception 'Unsupported license_type: %', p_license_type;
  end case;
end;
$$;

revoke all on function public.compute_license_expiry(text, timestamptz) from public, anon, authenticated;
grant execute on function public.compute_license_expiry(text, timestamptz) to service_role;
