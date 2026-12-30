-- Migration 2: Row Level Security (RLS) Policies
-- Project Mirage (Supabase PostgreSQL)

alter table public.profiles enable row level security;
alter table public.licenses enable row level security;
alter table public.devices enable row level security;
alter table public.audit_logs enable row level security;

-- Revoke direct client writes on licenses and devices (all mutations go through service_role RPCs)
revoke insert, update, delete on public.licenses from anon, authenticated;
revoke insert, update, delete on public.devices from anon, authenticated;
grant select on public.licenses, public.devices to authenticated;

-- PROFILES: users can read/update own non-privileged fields; admins can read all
create policy "profiles_select_own_or_admin"
on public.profiles for select
to authenticated
using ((select auth.uid()) = id or (select private.is_admin()));

create policy "profiles_update_own_or_admin"
on public.profiles for update
to authenticated
using ((select auth.uid()) = id or (select private.is_admin()))
with check ((select auth.uid()) = id or (select private.is_admin()));

-- LICENSES: read-only for authenticated users (own) and admins (all); all writes via service_role RPCs
drop policy if exists "licenses_admin_insert" on public.licenses;
drop policy if exists "licenses_admin_update" on public.licenses;

create policy "licenses_select_own_or_admin"
on public.licenses for select
to authenticated
using ((select auth.uid()) = user_id or (select private.is_admin()));

-- DEVICES: read-only for authenticated users (own) and admins (all); all writes via service_role RPCs
drop policy if exists "devices_admin_manage" on public.devices;

create policy "devices_select_own_or_admin"
on public.devices for select
to authenticated
using ((select auth.uid()) = user_id or (select private.is_admin()));

-- AUDIT LOGS: admin read-only; no client insert/update/delete policies (Edge Functions insert via service_role)
create policy "audit_logs_admin_select"
on public.audit_logs for select
to authenticated
using ((select private.is_admin()));
