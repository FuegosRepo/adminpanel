-- =============================================================================
-- 2026-12-04 — Ajustes del panel compartidos entre dispositivos
-- =============================================================================
-- Qué hace: crea la tabla admin_settings (clave → valor JSON) para guardar los
-- prompts de los asistentes, el equipo y las asignaciones de la organización
-- semanal, que hasta ahora vivían solo en el navegador de quien los editaba.
--
-- Solo AGREGA: no modifica ni borra ninguna tabla ni dato existente.
-- El panel funciona con o sin esta tabla (sin ella, usa el navegador como antes).
--
-- Antes de correrla: backup de la base.
-- Para deshacerla:   drop table if exists public.admin_settings;
-- =============================================================================

create table if not exists public.admin_settings (
    key        text primary key,
    value      jsonb not null,
    updated_at timestamptz not null default now(),
    updated_by uuid references auth.users (id) on delete set null
);

comment on table public.admin_settings is
    'Ajustes del panel admin compartidos entre dispositivos (prompts de asistentes, equipo, asignaciones). Lo usa src/lib/settings/adminSettings.ts.';

-- Solo usuarios logueados del panel. La web pública no inicia sesión, así que
-- "authenticated" son los administradores.
alter table public.admin_settings enable row level security;

drop policy if exists "admin_settings_select" on public.admin_settings;
create policy "admin_settings_select" on public.admin_settings
    for select to authenticated using (true);

drop policy if exists "admin_settings_insert" on public.admin_settings;
create policy "admin_settings_insert" on public.admin_settings
    for insert to authenticated with check (true);

drop policy if exists "admin_settings_update" on public.admin_settings;
create policy "admin_settings_update" on public.admin_settings
    for update to authenticated using (true) with check (true);

-- Sin política de delete: nadie borra ajustes desde el panel.

-- Verificación (tiene que devolver la tabla vacía, sin error):
-- select * from public.admin_settings;
