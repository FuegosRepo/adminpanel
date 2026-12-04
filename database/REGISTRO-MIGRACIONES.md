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
| _pendiente_ | `2026-12-04_admin_settings.sql` | ☐ | ☐ | | Tabla de ajustes compartidos (Etapa 2) |
| _pendiente_ | `2026-12-04_email_templates_permisos.sql` | ☐ | ☐ | | Permisos para guardar plantillas (Etapa 4). Solo si el panel dice que la base no permite guardar |
| _pendiente_ | `2026-12-05_conector_claude.sql` | ☐ | ☐ | | Carpeta de Drive, propuestas de cambio y registro del conector (Etapa 3) |
