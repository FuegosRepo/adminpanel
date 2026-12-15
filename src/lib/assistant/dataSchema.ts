/**
 * Qué datos puede consultar el Asistente con `consultar_datos`.
 *
 * Describe las vistas del esquema `asistente` (database/2026-12-15_asistente_lectura.sql).
 * Si cambia una vista, actualizar este texto: es lo único que el modelo sabe de ellas.
 */
export const DATA_SCHEMA = `Datos que podés consultar con consultar_datos (PostgreSQL, solo SELECT, una consulta por vez, máximo 200 filas por respuesta):

eventos: un registro por pedido/evento, con su presupuesto vigente y su cobro.
  evento_id, cliente, email, telefono, fecha_evento (date), hora, tipo_evento (texto libre: mariage, anniversaire, entreprise...), direccion, invitados (int), menu, entrees (text[]), viandes (text[]), postre, extras (jsonb),
  estado_pedido: Pendiente | Enviado | Aprobado | Rechazado | Borrador,
  estado_presupuesto (del último presupuesto): Sin presupuesto | Borrador | Pendiente | Enviado | Relanzado x1 | Relanzado x2 | Relanzado x3+ | Aprobado | Rechazado,
  relances, versiones_presupuesto, total_ttc (euros, del presupuesto vigente; 0 si no hay), total_ht, descuento,
  cobrado, pendiente_cobro, estado_cobro: Sin aprobar | Sin cobrar | Parcial | Cobrado (solo los pedidos aprobados tienen algo para cobrar),
  notas_cliente (lo que escribió el cliente en el formulario), notas_internas (jsonb: [{text, createdAt}]), carpeta_drive, creado (cuándo llegó el pedido), actualizado.

presupuestos: todas las versiones de cada presupuesto.
  presupuesto_id, evento_id, version, estado (Borrador | Pendiente | Enviado | Aprobado | Rechazado), cliente, fecha_evento, tipo_evento, invitados,
  total_ht, total_tva, total_ttc, descuento, descuento_pct, motivo_descuento, relances, es_el_vigente (bool: el que cuenta para cobrar), generado, enviado, aprobado, creado, pdf_url.
  Para no contar dos veces un mismo evento, filtrá es_el_vigente o usá la vista eventos.

cobros: cada pago registrado en el panel. evento_id, cliente, fecha_evento, monto, fecha_cobro, metodo (Efectivo | Tarjeta | Transferencia | Cheque), referencia, notas.
  Ojo: el registro de cobros en el panel es nuevo y todavía tiene pocos pagos cargados.

devis_externos: devis hechos fuera del formulario web (importados). devis_id, cliente, email, telefono, fecha_evento, tipo_evento, direccion, invitados (texto), tipo_comida, estado (Pendiente | Enviado | Aceptado | Rechazado), categoria, relances, enviado, ultimo_envio, notas, comentarios, creado.
  No tienen montos.

productos: carta y precios. producto_id, nombre, categoria, subcategoria, precio_kg, precio_porcion, unidad, porcion_por_persona, es_combo, activo, origen, descripcion, aclaraciones, notas.

mails_enviados: mails que mandó el panel (sin el contenido). evento_id, destinatario, email, asunto, estado, enviado, error.

mise_en_place: cálculos de ingredientes por evento. calculo_id, evento_id, nombre, fecha_evento, invitados, version, activo, costo_total, costo_por_invitado, cantidad_ingredientes, notas, observaciones, creado.

propuestas_cambio: cambios propuestos desde mails. propuesta_id, evento_id, campo, valor_actual, valor_propuesto, estado (Pendiente | Aceptada | Rechazada), creada, resuelta.

Consejos de SQL:
- Las vistas se cruzan por evento_id.
- Para texto usá ILIKE ('%mariage%'). Para un año: fecha_evento >= '2026-01-01' AND fecha_evento < '2027-01-01'.
- Para conteos, sumas, promedios y rankings agregá en SQL (COUNT, SUM, AVG, GROUP BY, ORDER BY ... LIMIT): no traigas filas sueltas para sumar vos.
- Pedí solo las columnas que necesitás.`
