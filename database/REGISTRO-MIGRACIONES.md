# Registro de migraciones

Las migraciones se aplican a mano en Supabase → SQL Editor. Este archivo dice
cuáles se aplicaron, dónde y cuándo, para no tener que adivinarlo.

Reglas hasta el lanzamiento de enero 2027:
- Solo migraciones que **agregan** (tablas, columnas, vistas, índices). Nada que modifique o borre datos.
- Backup antes de cada una.
- Ensayarla primero en el proyecto de pruebas, después en la base real.
- Staging y producción usan la **misma** base: aplicar una migración la aplica para los dos.

Las migraciones anteriores a este registro (archivos sueltos en esta carpeta y en
`../supabase/migrations`) no tienen constancia de cuáles se aplicaron.

| Fecha de aplicación | Archivo | Proyecto de pruebas | Base real | Quién | Notas |
|---|---|---|---|---|---|
| 2026-12-14 | `2026-12-04_admin_settings.sql` | — (no hay proyecto de pruebas) | ☑ | Claude vía MCP, con OK de Franco | Tabla de ajustes compartidos (Etapa 2) |
| no se aplica | `2026-12-04_email_templates_permisos.sql` | — | — | | Permisos para guardar plantillas (Etapa 4). No hace falta: el diagnóstico del 2026-12-14 muestra que `authenticated` ya puede escribir en `email_templates` |
| 2026-12-14 | `2026-12-05_conector_claude.sql` | — (no hay proyecto de pruebas) | ☑ | Claude vía MCP, con OK de Franco | Carpeta de Drive, propuestas de cambio y registro del conector (Etapa 3) |
| 2026-12-15 | `2026-12-15_asistente_lectura.sql` | — (no hay proyecto de pruebas) | ☑ | Claude vía MCP, con OK de Franco | Vistas de solo lectura (esquema `asistente`), rol `asistente_lector` y función `asistente_consulta` para el Asistente del panel. Solo agrega objetos; backup de referencia: el del 2026-12-14 |

## Backups

| Fecha | Dónde | Contenido | Verificado |
|---|---|---|---|
| 2026-12-14 | `Documentos\\backups-fuegos` en la PC de Franco (fuera de los repos) | Esquema `public`, datos `public`, `auth.users` (pg_dump 17) | 1201 pedidos, 1186 presupuestos, 462 devis externos, 60 productos, 3 usuarios |

La base está en el plan **Free** de Supabase: no tiene backups automáticos.
