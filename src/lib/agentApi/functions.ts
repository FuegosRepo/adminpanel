import type { SupabaseClient } from '@supabase/supabase-js'
import { sanitizeSearchTerm } from '@/utils/queryHelpers'
import { pickBudget, summarizeBudgets, type BudgetSummaryRow } from '@/lib/payments/budgetTotal'
import { computePaymentState } from '@/lib/payments/sync'
import type { PaymentInfo } from '@/types'
import {
    PROPOSAL_FIELDS,
    buildAgentNote,
    existingNotes,
    isDriveFolderUrl,
    isProposalField,
    normalizeProposedValue,
} from './validation'
import { logAgentAction } from './audit'

/**
 * Las siete funciones del conector de Claude. Corren en el servidor con la
 * clave de servicio (Claude no tiene sesión de Supabase), así que cada
 * consulta pide solo las columnas que hacen falta.
 *
 * Reglas:
 * - Lectura: buscar cliente, ver evento, eventos de la semana, eventos sin carpeta.
 * - Escritura acotada: agregar nota (solo agrega), guardar link de carpeta (solo si está vacío).
 * - Propuesta: proponer cambio (queda pendiente hasta que alguien lo acepta en el panel).
 * - Nada más: no hay forma de aprobar presupuestos, cambiar precios, mandar mails, cobrar ni borrar.
 */

export class AgentError extends Error {}

export interface Actor {
    /** Usuario de WorkOS (sub del token). */
    id: string
}

const ORDER_SUMMARY = 'id, name, email, phone, event_date, event_time, event_type, guest_count, address, status, drive_folder_url'

interface OrderSummaryRow {
    id: string
    name: string | null
    email: string | null
    phone: string | null
    event_date: string | null
    event_time: string | null
    event_type: string | null
    guest_count: number | null
    address: string | null
    status: string | null
    drive_folder_url: string | null
}

function summarize(o: OrderSummaryRow) {
    return {
        id: o.id,
        cliente: o.name,
        email: o.email,
        telefono: o.phone,
        fecha: o.event_date,
        hora: o.event_time,
        tipo: o.event_type,
        invitados: o.guest_count,
        lugar: o.address,
        estado: o.status,
        carpetaDrive: o.drive_folder_url,
    }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function assertOrderId(id: string) {
    if (!UUID.test(id)) throw new AgentError('El id del evento no es válido.')
}

async function getOrder(db: SupabaseClient, id: string): Promise<OrderSummaryRow> {
    assertOrderId(id)
    const { data, error } = await db.from('catering_orders').select(ORDER_SUMMARY).eq('id', id).maybeSingle()
    if (error) throw new AgentError(`No se pudo leer el evento: ${error.message}`)
    if (!data) throw new AgentError('No existe un evento con ese id.')
    return data as OrderSummaryRow
}

// --- Lectura -------------------------------------------------------------------

export async function buscarCliente(db: SupabaseClient, texto: string) {
    const term = sanitizeSearchTerm(texto)
    if (term.length < 2) throw new AgentError('Escribí al menos 2 letras del nombre o el mail.')
    const { data, error } = await db
        .from('catering_orders')
        .select(ORDER_SUMMARY)
        .or(`name.ilike.%${term}%,email.ilike.%${term}%`)
        .order('event_date', { ascending: false })
        .limit(10)
    if (error) throw new AgentError(`No se pudo buscar: ${error.message}`)
    return (data as OrderSummaryRow[]).map(summarize)
}

export async function verEvento(db: SupabaseClient, orderId: string) {
    assertOrderId(orderId)
    const [{ data: order, error }, { data: budgets }, { data: proposals }] = await Promise.all([
        db
            .from('catering_orders')
            .select(`${ORDER_SUMMARY}, menu_type, notes, internal_note, extras, payment, estimated_price`)
            .eq('id', orderId)
            .maybeSingle(),
        db
            .from('budgets')
            .select('status, version, pdf_url, totals:budget_data->totals, menu:budget_data->menu')
            .eq('order_id', orderId),
        db
            .from('change_proposals')
            .select('id, field, current_value, proposed_value, created_at')
            .eq('order_id', orderId)
            .eq('status', 'pending'),
    ])
    if (error) throw new AgentError(`No se pudo leer el evento: ${error.message}`)
    if (!order) throw new AgentError('No existe un evento con ese id.')

    type BudgetRow = BudgetSummaryRow & {
        menu?: { entrees?: { name: string }[]; viandes?: { name: string }[]; dessert?: { name: string } | null } | null
    }
    const budgetRows = (budgets || []) as unknown as BudgetRow[]
    const budget = pickBudget(budgetRows)
    const summary = summarizeBudgets(budgetRows)
    const payment = computePaymentState(
        {
            id: order.id,
            payment: (order.payment as PaymentInfo | null) ?? null,
            estimated_price: (order.estimated_price as number | null) ?? null,
        },
        summary
    )

    return {
        ...summarize(order as OrderSummaryRow),
        momento: order.menu_type,
        pedidoEspecial: (order.extras as { specialRequest?: string } | null)?.specialRequest || null,
        notasDelCliente: order.notes,
        notasInternas: existingNotes(order.internal_note).map((n) => ({
            texto: n.text,
            fecha: n.createdAt,
            origen: n.source === 'claude' ? `Claude${n.sourceRef ? ` — ${n.sourceRef}` : ''}` : 'Panel',
        })),
        presupuesto: budget
            ? {
                  estado: budget.status,
                  version: budget.version,
                  totalTTC: summary.totalTTC,
                  entradas: budget.menu?.entrees?.map((i) => i.name) ?? [],
                  carnes: budget.menu?.viandes?.map((i) => i.name) ?? [],
                  postre: budget.menu?.dessert?.name ?? null,
              }
            : null,
        cobros: { total: payment.total, cobrado: payment.paid, pendiente: payment.pending },
        propuestasPendientes: (proposals || []).map((p) => ({
            campo: isProposalField(p.field) ? PROPOSAL_FIELDS[p.field].label : p.field,
            actual: p.current_value,
            propuesto: p.proposed_value,
            fecha: p.created_at,
        })),
    }
}

function isoDate(value: string, label: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AgentError(`${label} tiene que tener el formato AAAA-MM-DD.`)
    return value
}

export async function eventosEntreFechas(db: SupabaseClient, desde: string, hasta: string) {
    const from = isoDate(desde, 'La fecha desde')
    const to = isoDate(hasta, 'La fecha hasta')
    if (from > to) throw new AgentError('La fecha desde es posterior a la fecha hasta.')
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000
    if (days > 62) throw new AgentError('El rango máximo es de dos meses.')

    const { data, error } = await db
        .from('catering_orders')
        .select(ORDER_SUMMARY)
        .gte('event_date', from)
        .lte('event_date', to)
        .neq('status', 'rejected')
        .order('event_date', { ascending: true })
    if (error) throw new AgentError(`No se pudieron leer los eventos: ${error.message}`)
    return (data as OrderSummaryRow[]).map(summarize)
}

export async function eventosSinCarpeta(db: SupabaseClient, hoy: string = new Date().toISOString().slice(0, 10)) {
    const { data, error } = await db
        .from('catering_orders')
        .select(ORDER_SUMMARY)
        .eq('status', 'approved')
        .is('drive_folder_url', null)
        .gte('event_date', hoy)
        .order('event_date', { ascending: true })
        .limit(50)
    if (error) throw new AgentError(`No se pudieron leer los eventos: ${error.message}`)
    return (data as OrderSummaryRow[]).map(summarize)
}

// --- Escritura acotada --------------------------------------------------------------

export async function agregarNota(
    db: SupabaseClient,
    actor: Actor,
    args: { orderId: string; texto: string; origen?: string }
) {
    if (!args.texto?.trim()) throw new AgentError('La nota está vacía.')
    assertOrderId(args.orderId)

    const { data, error } = await db.from('catering_orders').select('id, internal_note').eq('id', args.orderId).maybeSingle()
    if (error) throw new AgentError(`No se pudo leer el evento: ${error.message}`)
    if (!data) throw new AgentError('No existe un evento con ese id.')

    const note = buildAgentNote(args.texto, args.origen)
    // Más nueva primero, igual que las notas que se agregan desde el panel.
    const notes = [note, ...existingNotes(data.internal_note)]

    const { error: updateError } = await db
        .from('catering_orders')
        .update({ internal_note: notes, updated_at: new Date().toISOString() })
        .eq('id', args.orderId)
    if (updateError) throw new AgentError(`No se pudo guardar la nota: ${updateError.message}`)

    await logAgentAction(db, actor, 'agregar_nota', args.orderId, { texto: note.text, origen: note.sourceRef ?? null })
    return { ok: true, nota: note }
}

export async function guardarLinkCarpeta(db: SupabaseClient, actor: Actor, args: { orderId: string; url: string }) {
    const url = args.url?.trim()
    if (!isDriveFolderUrl(url)) {
        throw new AgentError('El link tiene que ser una carpeta de Google Drive (https://drive.google.com/drive/folders/…).')
    }
    const order = await getOrder(db, args.orderId)
    if (order.drive_folder_url && order.drive_folder_url !== url) {
        throw new AgentError(
            'Este evento ya tiene otra carpeta guardada. Para cambiarla, hay que hacerlo desde el panel.'
        )
    }
    if (order.drive_folder_url === url) return { ok: true, sinCambios: true }

    const { error } = await db
        .from('catering_orders')
        .update({ drive_folder_url: url, updated_at: new Date().toISOString() })
        .eq('id', args.orderId)
        .is('drive_folder_url', null)
    if (error) throw new AgentError(`No se pudo guardar el link: ${error.message}`)

    await logAgentAction(db, actor, 'guardar_link_carpeta', args.orderId, { url })
    return { ok: true }
}

// --- Propuesta ----------------------------------------------------------------------

export async function proponerCambio(
    db: SupabaseClient,
    actor: Actor,
    args: { orderId: string; campo: string; valor: string; cita?: string; linkHilo?: string }
) {
    if (!isProposalField(args.campo)) {
        throw new AgentError(`Solo se pueden proponer cambios de: ${Object.keys(PROPOSAL_FIELDS).join(', ')}.`)
    }
    const normalized = normalizeProposedValue(args.campo, args.valor ?? '')
    if (!normalized.ok) throw new AgentError(normalized.error)

    const order = await getOrder(db, args.orderId)
    const column = PROPOSAL_FIELDS[args.campo].column
    const current = order[column as keyof OrderSummaryRow]
    if (current !== null && String(current) === String(normalized.value)) {
        return { ok: true, sinCambios: true, mensaje: 'El evento ya tiene ese valor.' }
    }

    const { data, error } = await db
        .from('change_proposals')
        .insert({
            order_id: args.orderId,
            field: args.campo,
            current_value: current === null || current === undefined ? null : String(current),
            proposed_value: String(normalized.value),
            source_quote: args.cita?.trim().slice(0, 1000) || null,
            source_link: args.linkHilo?.trim().slice(0, 500) || null,
            created_by: 'claude',
        })
        .select('id')
        .single()
    if (error) throw new AgentError(`No se pudo guardar la propuesta: ${error.message}`)

    await logAgentAction(db, actor, 'proponer_cambio', args.orderId, {
        propuesta: data.id,
        campo: args.campo,
        valor: normalized.value,
    })
    return {
        ok: true,
        mensaje: 'Propuesta guardada. Queda pendiente hasta que alguien la acepte o la rechace en el panel; no se aplicó ningún cambio.',
    }
}
