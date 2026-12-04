-- =============================================================================
-- 2026-12-05 — Conector de Claude (Etapa 3)
-- =============================================================================
-- Qué hace:
--   1. Agrega a catering_orders una columna vacía para el link de la carpeta
--      de Drive de cada evento.
--   2. Crea change_proposals: cambios que Claude propone a partir de un mail
--      (por ejemplo "al final somos 140"). Quedan pendientes hasta que alguien
--      los acepta o rechaza en el panel. Nada se aplica solo.
--   3. Crea agent_actions: registro de cada escritura que hace el conector.
--
-- Solo AGREGA. No modifica ni borra datos existentes. La columna nueva arranca
-- vacía en todos los pedidos y el panel de producción actual la ignora.
--
-- Escrituras: las hace el servidor del conector con la clave de servicio, que
-- no pasa por RLS. Desde el panel (usuarios logueados) solo se leen las dos
-- tablas y se resuelven propuestas.
--
-- Antes de correrla: backup de la base.
-- Para deshacerla:
--   drop table if exists public.agent_actions;
--   drop table if exists public.change_proposals;
--   alter table public.catering_orders drop column if exists drive_folder_url;
-- =============================================================================

-- 1. Carpeta de Drive ------------------------------------------------------------
alter table public.catering_orders
    add column if not exists drive_folder_url text;

comment on column public.catering_orders.drive_folder_url is
    'Link a la carpeta de Google Drive del evento. Lo guarda el conector de Claude.';

-- 2. Propuestas de cambio ---------------------------------------------------------
create table if not exists public.change_proposals (
    id             uuid primary key default gen_random_uuid(),
    order_id       uuid not null references public.catering_orders (id) on delete cascade,
    field          text not null check (field in ('guest_count', 'event_date', 'event_time', 'address', 'phone')),
    current_value  text,
    proposed_value text not null,
    source_quote   text,
    source_link    text,
    status         text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
    created_at     timestamptz not null default now(),
    created_by     text not null default 'claude',
    resolved_at    timestamptz,
    resolved_by    uuid references auth.users (id) on delete set null
);

create index if not exists change_proposals_pending_idx
    on public.change_proposals (order_id) where status = 'pending';

comment on table public.change_proposals is
    'Cambios propuestos por el conector de Claude a partir de mails. Se aplican solo cuando alguien los acepta en el panel.';

alter table public.change_proposals enable row level security;

drop policy if exists "change_proposals_select" on public.change_proposals;
create policy "change_proposals_select" on public.change_proposals
    for select to authenticated using (true);

drop policy if exists "change_proposals_resolve" on public.change_proposals;
create policy "change_proposals_resolve" on public.change_proposals
    for update to authenticated using (status = 'pending') with check (status in ('accepted', 'rejected'));

-- Sin insert ni delete para usuarios: las propuestas las crea solo el conector.

-- 3. Registro de acciones del conector -------------------------------------------
create table if not exists public.agent_actions (
    id         uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    actor      text not null,
    tool       text not null,
    order_id   uuid references public.catering_orders (id) on delete set null,
    payload    jsonb
);

create index if not exists agent_actions_created_idx on public.agent_actions (created_at desc);

comment on table public.agent_actions is
    'Cada escritura del conector de Claude (notas, carpetas, propuestas): quién, qué, cuándo.';

alter table public.agent_actions enable row level security;

drop policy if exists "agent_actions_select" on public.agent_actions;
create policy "agent_actions_select" on public.agent_actions
    for select to authenticated using (true);

-- Sin insert, update ni delete para usuarios: el registro no se edita.
