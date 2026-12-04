-- =============================================================================
-- 2026-12-04 — Permisos para guardar plantillas de email desde el panel
-- =============================================================================
-- Qué hace: agrega políticas para que los usuarios logueados del panel puedan
-- leer, crear, editar y borrar plantillas personalizadas en email_templates.
--
-- Solo AGREGA políticas. No modifica la tabla ni ningún dato. Si ya existe una
-- política que lo permite (por ejemplo la de database/secure-rls.sql), esta no
-- cambia nada: las políticas de Postgres se suman.
--
-- Hace falta solo si al guardar una plantilla el panel dice que la base no lo
-- permite. Verificarlo antes con el diagnóstico (políticas de email_templates).
--
-- Para deshacerla:
--   drop policy if exists "email_templates_panel_select" on public.email_templates;
--   drop policy if exists "email_templates_panel_insert" on public.email_templates;
--   drop policy if exists "email_templates_panel_update" on public.email_templates;
--   drop policy if exists "email_templates_panel_delete" on public.email_templates;
-- =============================================================================

alter table public.email_templates enable row level security;

drop policy if exists "email_templates_panel_select" on public.email_templates;
create policy "email_templates_panel_select" on public.email_templates
    for select to authenticated using (true);

drop policy if exists "email_templates_panel_insert" on public.email_templates;
create policy "email_templates_panel_insert" on public.email_templates
    for insert to authenticated with check (true);

drop policy if exists "email_templates_panel_update" on public.email_templates;
create policy "email_templates_panel_update" on public.email_templates
    for update to authenticated using (true) with check (true);

drop policy if exists "email_templates_panel_delete" on public.email_templates;
create policy "email_templates_panel_delete" on public.email_templates
    for delete to authenticated using (true);
