-- =============================================================================
-- 2026-12-15 — Asistente del panel: lectura de todo el sistema
-- =============================================================================
-- Qué hace:
--   1. Crea el esquema `asistente` con vistas de solo lectura y nombres en
--      español (eventos, presupuestos, cobros, devis externos, productos,
--      mails enviados, mise en place, propuestas de cambio). Calculan el
--      estado del presupuesto y del cobro con el mismo criterio que Gestión.
--   2. Crea el rol `asistente_lector` (sin login), que solo puede leer esas
--      vistas. No ve las tablas originales, ni usuarios, ni plantillas.
--   3. Crea public.asistente_consulta(consulta text): corre UNA consulta
--      SELECT como `asistente_lector`, en una transacción de solo lectura,
--      rechaza consultas muy pesadas y devuelve como máximo 200 filas.
--      Solo la puede llamar la clave de servicio (el servidor del panel).
--
-- Solo AGREGA objetos nuevos. No modifica ni borra datos ni tablas existentes.
-- El esquema `asistente` no está expuesto en la API pública de Supabase.
--
-- Antes de correrla: backup de la base.
-- Para deshacerla:
--   drop function if exists public.asistente_consulta(text);
--   drop schema if exists asistente cascade;
--   drop role if exists asistente_lector;
-- =============================================================================

create schema if not exists asistente;
revoke all on schema asistente from public, anon, authenticated;

do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'asistente_lector') then
        create role asistente_lector nologin noinherit;
    end if;
end $$;

-- postgres necesita poder "ser" el rol para dejarlo como dueño de la función.
grant asistente_lector to postgres;
grant usage on schema asistente to asistente_lector;

-- Número seguro desde JSON (los presupuestos guardan los totales en JSON).
create or replace function asistente.num(v jsonb) returns numeric
language sql immutable
as $$
    select case
        when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric
        when jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^\s*-?\d+(\.\d+)?\s*$' then trim(v #>> '{}')::numeric
        else null
    end
$$;

create or replace function asistente.estado_presupuesto(status text) returns text
language sql immutable
as $$
    select case lower(coalesce(status, ''))
        when 'approved' then 'Aprobado'
        when 'rejected' then 'Rechazado'
        when 'sent' then 'Enviado'
        when 'enviado' then 'Enviado'
        when 'draft' then 'Borrador'
        when '' then null
        else 'Pendiente'
    end
$$;

-- 1. Eventos (pedidos) con su presupuesto y su cobro -----------------------------
create or replace view asistente.eventos as
with ultimo as (
    select distinct on (order_id) *
    from public.budgets
    order by order_id, version desc nulls last
), vigente as (
    -- El que manda para cobrar: el aprobado de versión más alta, si no el último.
    select distinct on (order_id) *
    from public.budgets
    order by order_id, (lower(coalesce(status, '')) = 'approved') desc, version desc nulls last
), versiones as (
    select order_id, count(*) as n from public.budgets group by order_id
), base as (
    select
        o.*,
        u.status as u_status,
        u.relance_count as u_relances,
        u.budget_data -> 'clientInfo' as u_cliente,
        v.budget_data -> 'totals' as v_totales,
        coalesce(n.n, 0) as n_versiones,
        coalesce(
            nullif(greatest(asistente.num(v.budget_data -> 'totals' -> 'totalTTC'), 0), 0),
            nullif(asistente.num(o.payment -> 'totalAmount'), 0),
            nullif(o.estimated_price, 0),
            0
        ) as total,
        (
            select coalesce(round(sum(coalesce(asistente.num(e -> 'amount'), 0)), 2), 0)
            from jsonb_array_elements(
                case when jsonb_typeof(o.payment -> 'paymentHistory') = 'array'
                     then o.payment -> 'paymentHistory' else '[]'::jsonb end
            ) e
        ) as cobrado_calc
    from public.catering_orders o
    left join ultimo u on u.order_id = o.id
    left join vigente v on v.order_id = o.id
    left join versiones n on n.order_id = o.id
)
select
    id as evento_id,
    coalesce(nullif(name, ''), u_cliente ->> 'name') as cliente,
    coalesce(nullif(email, ''), u_cliente ->> 'email') as email,
    coalesce(nullif(phone, ''), u_cliente ->> 'phone') as telefono,
    event_date as fecha_evento,
    event_time as hora,
    event_type as tipo_evento,
    address as direccion,
    guest_count as invitados,
    menu_type as menu,
    entrees,
    viandes,
    dessert as postre,
    extras,
    case status
        when 'ENVIADO' then 'Enviado'
        when 'sent' then 'Enviado'
        when 'pending' then 'Pendiente'
        when 'approved' then 'Aprobado'
        when 'rejected' then 'Rechazado'
        when 'draft' then 'Borrador'
        else status
    end as estado_pedido,
    case
        when u_status is null then 'Sin presupuesto'
        when lower(u_status) = 'approved' then 'Aprobado'
        when lower(u_status) = 'rejected' then 'Rechazado'
        when coalesce(u_relances, 0) >= 3 then 'Relanzado x3+'
        when u_relances = 2 then 'Relanzado x2'
        when u_relances = 1 then 'Relanzado x1'
        when lower(u_status) in ('sent', 'enviado') then 'Enviado'
        when lower(u_status) = 'draft' then 'Borrador'
        else 'Pendiente'
    end as estado_presupuesto,
    coalesce(u_relances, 0) as relances,
    n_versiones as versiones_presupuesto,
    round(total, 2) as total_ttc,
    asistente.num(v_totales -> 'totalHT') as total_ht,
    asistente.num(v_totales -> 'discount' -> 'amount') as descuento,
    cobrado_calc as cobrado,
    greatest(0, round(total - cobrado_calc, 2)) as pendiente_cobro,
    case
        when status <> 'approved' then 'Sin aprobar'
        when total > 0 and cobrado_calc >= total then 'Cobrado'
        when cobrado_calc > 0 then 'Parcial'
        else 'Sin cobrar'
    end as estado_cobro,
    notes as notas_cliente,
    internal_note as notas_internas,
    drive_folder_url as carpeta_drive,
    created_at as creado,
    updated_at as actualizado
from base;

-- 2. Presupuestos (todas las versiones) -------------------------------------------
create or replace view asistente.presupuestos as
with vigente as (
    select distinct on (order_id) id, order_id
    from public.budgets
    order by order_id, (lower(coalesce(status, '')) = 'approved') desc, version desc nulls last
)
select
    b.id as presupuesto_id,
    b.order_id as evento_id,
    b.version,
    asistente.estado_presupuesto(b.status) as estado,
    coalesce(nullif(o.name, ''), b.budget_data -> 'clientInfo' ->> 'name') as cliente,
    o.event_date as fecha_evento,
    o.event_type as tipo_evento,
    o.guest_count as invitados,
    asistente.num(b.budget_data -> 'totals' -> 'totalHT') as total_ht,
    asistente.num(b.budget_data -> 'totals' -> 'totalTVA') as total_tva,
    asistente.num(b.budget_data -> 'totals' -> 'totalTTC') as total_ttc,
    asistente.num(b.budget_data -> 'totals' -> 'discount' -> 'amount') as descuento,
    asistente.num(b.budget_data -> 'totals' -> 'discount' -> 'percentage') as descuento_pct,
    b.budget_data -> 'totals' -> 'discount' ->> 'reason' as motivo_descuento,
    coalesce(b.relance_count, 0) as relances,
    (b.id = v.id) as es_el_vigente,
    b.generated_at as generado,
    b.sent_at as enviado,
    b.approved_at as aprobado,
    b.created_at as creado,
    b.pdf_url
from public.budgets b
left join public.catering_orders o on o.id = b.order_id
left join vigente v on v.order_id = b.order_id;

-- 3. Cobros registrados ---------------------------------------------------------
create or replace view asistente.cobros as
select
    o.id as evento_id,
    o.name as cliente,
    o.event_date as fecha_evento,
    asistente.num(e -> 'amount') as monto,
    case when (e ->> 'date') ~ '^\d{4}-\d{2}-\d{2}' then left(e ->> 'date', 10)::date end as fecha_cobro,
    case e ->> 'method'
        when 'cash' then 'Efectivo'
        when 'card' then 'Tarjeta'
        when 'transfer' then 'Transferencia'
        when 'check' then 'Cheque'
        else e ->> 'method'
    end as metodo,
    e ->> 'reference' as referencia,
    e ->> 'notes' as notas
from public.catering_orders o
cross join lateral jsonb_array_elements(
    case when jsonb_typeof(o.payment -> 'paymentHistory') = 'array'
         then o.payment -> 'paymentHistory' else '[]'::jsonb end
) e;

-- 4. Devis externos -----------------------------------------------------------
create or replace view asistente.devis_externos as
select
    id as devis_id,
    client_name as cliente,
    client_email as email,
    client_phone as telefono,
    event_date as fecha_evento,
    event_type as tipo_evento,
    event_address as direccion,
    guest_count as invitados,
    meal_type as tipo_comida,
    case status
        when 'accepted' then 'Aceptado'
        when 'rejected' then 'Rechazado'
        when 'sent' then 'Enviado'
        when 'pending' then 'Pendiente'
        else status
    end as estado,
    categoria,
    coalesce(relance_count, 0) as relances,
    sent_at as enviado,
    last_sent_at as ultimo_envio,
    notes as notas,
    admin_comments as comentarios,
    created_at as creado
from public.external_budgets;

-- 5. Productos y precios ------------------------------------------------------
create or replace view asistente.productos as
select
    id as producto_id,
    name as nombre,
    category as categoria,
    subcategory as subcategoria,
    price_per_kg as precio_kg,
    price_per_portion as precio_porcion,
    unit_type as unidad,
    portion_per_person as porcion_por_persona,
    is_combo as es_combo,
    active as activo,
    origin as origen,
    description as descripcion,
    clarifications as aclaraciones,
    notes as notas
from public.products;

-- 6. Mails enviados (sin el contenido) ---------------------------------------
create or replace view asistente.mails_enviados as
select
    order_id as evento_id,
    recipient_name as destinatario,
    recipient_email as email,
    subject as asunto,
    status as estado,
    sent_at as enviado,
    error_message as error
from public.email_logs;

-- 7. Mise en place (calculadora de ingredientes) -----------------------------
create or replace view asistente.mise_en_place as
select
    id as calculo_id,
    order_id as evento_id,
    name as nombre,
    event_date as fecha_evento,
    guest_count as invitados,
    version_number as version,
    is_active as activo,
    total_cost as costo_total,
    cost_per_guest as costo_por_invitado,
    total_ingredients_count as cantidad_ingredientes,
    notes as notas,
    observations as observaciones,
    created_at as creado
from public.event_calculations;

-- 8. Propuestas de cambio (desde mails) -------------------------------------
create or replace view asistente.propuestas_cambio as
select
    id as propuesta_id,
    order_id as evento_id,
    field as campo,
    current_value as valor_actual,
    proposed_value as valor_propuesto,
    case status
        when 'pending' then 'Pendiente'
        when 'accepted' then 'Aceptada'
        when 'rejected' then 'Rechazada'
        else status
    end as estado,
    created_at as creada,
    resolved_at as resuelta
from public.change_proposals;

revoke all on all tables in schema asistente from public, anon, authenticated;
revoke all on all functions in schema asistente from public, anon, authenticated;
grant select on all tables in schema asistente to asistente_lector;
grant execute on all functions in schema asistente to asistente_lector;

-- 9. La función que usa el Asistente -----------------------------------------
create or replace function public.asistente_consulta(consulta text) returns jsonb
language plpgsql
security definer
set search_path = asistente, pg_catalog
as $$
declare
    q text := btrim(coalesce(consulta, ''));
    plan jsonb;
    costo numeric;
    filas jsonb;
    n integer;
begin
    q := regexp_replace(q, ';\s*$', '');
    if length(q) = 0 or length(q) > 8000 then
        raise exception 'La consulta está vacía o es demasiado larga' using errcode = '22023';
    end if;
    if q !~* '^(select|with)\s' then
        raise exception 'Solo se permiten consultas SELECT' using errcode = '22023';
    end if;
    if position(';' in q) > 0 then
        raise exception 'Una sola consulta, sin punto y coma' using errcode = '22023';
    end if;

    -- Nada de lo que siga puede escribir.
    set local transaction_read_only = on;

    execute 'explain (format json) ' || q into plan;
    costo := (plan -> 0 -> 'Plan' ->> 'Total Cost')::numeric;
    if costo > 5000000 then
        raise exception 'La consulta es demasiado pesada (costo %). Filtrá más o agregá con GROUP BY.', round(costo)
            using errcode = '54000';
    end if;

    execute 'select coalesce(jsonb_agg(to_jsonb(c)), ''[]''::jsonb), count(*) from (select * from (' || q || E'\n) as consulta limit 201) c'
        into filas, n;

    if n > 200 then
        filas := filas - 200;
    end if;
    return jsonb_build_object('filas', filas, 'cantidad', least(n, 200), 'cortado', n > 200);
end
$$;

-- Postgres pide que el dueño nuevo pueda crear en el esquema; se da y se saca enseguida.
grant create on schema public to asistente_lector;
alter function public.asistente_consulta(text) owner to asistente_lector;
revoke create on schema public from asistente_lector;
revoke all on function public.asistente_consulta(text) from public, anon, authenticated;
grant execute on function public.asistente_consulta(text) to service_role;

comment on function public.asistente_consulta(text) is
    'Asistente del panel: corre una consulta SELECT sobre el esquema asistente, solo lectura, máx. 200 filas. Solo service_role.';
