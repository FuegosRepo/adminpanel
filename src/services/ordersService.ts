import { supabase } from '@/lib/supabaseClient'
import { CateringOrder, InternalNote, PaymentMethod } from '@/types'
import { sanitizeSearchTerm, getPaginationRange } from '@/utils/queryHelpers'
import { BUDGET_SUMMARY_SELECT, summarizeBudgets } from '@/lib/payments/budgetTotal'

export type OrdersFilters = {
    status?: string
    searchTerm?: string
    dateFrom?: string
    dateTo?: string
    year?: string
    eventType?: string
}

export type FetchOrdersParams = {
    page?: number
    pageSize?: number
    filters?: OrdersFilters
}

export type OrdersResponse = {
    data: CateringOrder[]
    count: number
    error: string | null
}


/**
 * Parses internal_notes with defensive handling for array/object/string formats
 * @param rawData - Raw internal_note data from database
 * @returns Normalized array of notes or undefined
 */
function parseInternalNotes(rawData: unknown): InternalNote[] | undefined {
    if (!rawData) return undefined

    let data: unknown = rawData

    // If it's a string, try to parse it
    if (typeof data === 'string') {
        try {
            data = JSON.parse(data)
        } catch {
            // Return the raw string as a note
            return [{ text: String(rawData), createdAt: new Date().toISOString() }]
        }
    }

    // If it's an array (new format)
    if (Array.isArray(data)) {
        return data.map((note: { text?: string; createdAt?: string; created_at?: string; source?: string; sourceRef?: string }) => ({
            text: note.text || '',
            createdAt: note.createdAt || note.created_at || new Date().toISOString(),
            // Origen de las notas que carga el conector de Claude.
            ...(note.source === 'claude' ? { source: 'claude' as const, sourceRef: note.sourceRef } : {})
        }))
    }

    // If it's a single object (old format), wrap in array
    if (typeof data === 'object' && data !== null) {
        const obj = data as { text?: string; createdAt?: string; updatedAt?: string; updated_at?: string }
        return [{
            text: obj.text || '',
            createdAt: obj.createdAt || obj.updatedAt || obj.updated_at || new Date().toISOString()
        }]
    }

    return undefined
}

export const fetchOrders = async ({
    page = 1,
    pageSize = 50,
    filters
}: FetchOrdersParams): Promise<OrdersResponse> => {
    // Optimization: Select only necessary fields instead of '*'
    let query = supabase
        .from('catering_orders')
        .select('*, budgets(id)', { count: 'exact' })

    // Apply filters
    if (filters?.status && filters.status !== 'all') {
        query = query.eq('status', filters.status)
    }

    if (filters?.searchTerm) {
        // ✅ Use shared sanitization helper
        const term = sanitizeSearchTerm(filters.searchTerm)
        if (term.length > 0) {
            // Search in multiple columns using OR syntax
            query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%`)
        }
    }

    // Apply date filters
    if (filters?.dateFrom) {
        query = query.gte('event_date', filters.dateFrom)
    }
    if (filters?.dateTo) {
        query = query.lte('event_date', filters.dateTo)
    }

    if (filters?.year) {
        query = query.gte('event_date', `${filters.year}-01-01`).lte('event_date', `${filters.year}-12-31`)
    }

    if (filters?.eventType) {
        query = query.ilike('event_type', `%${filters.eventType}%`)
    }

    // ✅ Use shared pagination helper
    const { from, to } = getPaginationRange(page, pageSize)

    query = query
        .order('created_at', { ascending: false })
        .range(from, to)

    const { data, error, count } = await query

    if (error) {
        throw error
    }

    const mapped = (data || []).map(mapRowToOrder)

    return {
        data: mapped,
        count: count || 0,
        error: null
    }
}

/** Fila de catering_orders → CateringOrder. La usa también la pestaña Gestión. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapRowToOrder(row: any): CateringOrder {
    return {
        id: row.id,
        contact: {
            email: row.email,
            name: row.name,
            phone: row.phone || '',
            eventDate: row.event_date || '',
            eventType: row.event_type || '',
            address: row.address || '',
            guestCount: row.guest_count || 0
        },
        menu: { type: (row.menu_type as 'dejeuner' | 'diner') || null },
        entrees: row.entrees || [],
        viandes: row.viandes || [],
        dessert: row.dessert || null,
        extras: {
            wines: row.extras?.wines ?? false,
            equipment: row.extras?.equipment ?? [],
            decoration: row.extras?.decoration ?? false,
            specialRequest: row.extras?.specialRequest ?? ''
        },
        status: (row.status || 'pending') as 'pending' | 'sent' | 'approved' | 'rejected' | 'ENVIADO',
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        estimatedPrice: row.estimated_price || undefined,
        notes: row.notes || undefined,
        internalNotes: parseInternalNotes(row.internal_note),
        payment: row.payment,
        paymentMethod: (row.payment_method as PaymentMethod) || null,
        hasBudget: row.budgets && row.budgets.length > 0,
        // Solo viene cuando el select pide BUDGET_SUMMARY_SELECT (fetchApprovedOrders).
        budgetTotalTTC: summarizeBudgets(row.budgets).totalTTC ?? undefined,
        driveFolderUrl: row.drive_folder_url ?? null
    }
}

/**
 * Fetch all approved orders (status = 'approved'), no pagination.
 * Used by Calculator, Reminders, Reports, Payments.
 *
 * Trae también el resumen del presupuesto (total TTC) para que Cobros
 * calcule sobre el presupuesto aprobado y no sobre el estimado del pedido.
 */
export const fetchApprovedOrders = async (): Promise<CateringOrder[]> => {
    const { data, error } = await supabase
        .from('catering_orders')
        .select(`*, budgets(id, ${BUDGET_SUMMARY_SELECT})`)
        .eq('status', 'approved')
        .order('event_date', { ascending: true })

    if (error) throw error
    return (data || []).map(mapRowToOrder)
}

export type SameDayOrder = {
    id: string
    name: string
    guestCount: number
    estimatedPrice: number | null
    status: string
    eventType: string
}

/**
 * Pedidos ya confirmados/enviados para una fecha, excluyendo el pedido
 * actual — para que el admin vea de entrada cuánto tiene comprometido ese
 * día antes de decidir si manda un presupuesto más (plan "visibilidad de
 * la misma fecha"). Solo lectura, no toca nada.
 */
export const fetchOrdersByEventDate = async (
    eventDate: string,
    excludeOrderId?: string
): Promise<SameDayOrder[]> => {
    if (!eventDate) return []

    let query = supabase
        .from('catering_orders')
        .select('id, name, guest_count, estimated_price, status, event_type')
        .eq('event_date', eventDate)
        .in('status', ['sent', 'ENVIADO', 'approved'])

    if (excludeOrderId) {
        query = query.neq('id', excludeOrderId)
    }

    const { data, error } = await query
    if (error) throw error

    return (data || []).map((row) => ({
        id: row.id,
        name: row.name || 'Sin nombre',
        guestCount: row.guest_count || 0,
        estimatedPrice: row.estimated_price ?? null,
        status: row.status,
        eventType: row.event_type || '',
    }))
}

export type SameDayCount = { approved: number; sent: number }

/**
 * Para cada fecha de la lista, cuántos pedidos aprobados y cuántos enviados
 * (sin confirmar) hay — separados, porque el dueño necesita distinguirlos
 * de un vistazo (un aprobado es un compromiso firme, un enviado todavía
 * puede no confirmarse). Una sola consulta para toda la página en vez de
 * una por fila, así no genera N+1.
 */
export const fetchSameDayCounts = async (eventDates: string[]): Promise<Record<string, SameDayCount>> => {
    const uniqueDates = [...new Set(eventDates.filter(Boolean))]
    if (uniqueDates.length === 0) return {}

    const { data, error } = await supabase
        .from('catering_orders')
        .select('event_date, status')
        .in('event_date', uniqueDates)
        .in('status', ['sent', 'ENVIADO', 'approved'])

    if (error) throw error

    const counts: Record<string, SameDayCount> = {}
    for (const row of data || []) {
        if (!counts[row.event_date]) counts[row.event_date] = { approved: 0, sent: 0 }
        if (row.status === 'approved') counts[row.event_date].approved += 1
        else counts[row.event_date].sent += 1
    }
    return counts
}

/**
 * Fetch all orders (all statuses) for reporting, no pagination.
 * Optionally filter by created_at date range.
 * Used by Reports page for historical analysis.
 */
export const fetchAllOrdersForReports = async (
    dateFrom?: string,
    dateTo?: string
): Promise<CateringOrder[]> => {
    let query = supabase
        .from('catering_orders')
        .select('*, budgets(id)')

    if (dateFrom) {
        query = query.gte('created_at', dateFrom)
    }
    if (dateTo) {
        query = query.lte('created_at', dateTo)
    }

    query = query.order('created_at', { ascending: true })

    const { data, error } = await query

    if (error) throw error
    return (data || []).map(mapRowToOrder)
}

/**
 * Fetch all orders that have an event_date (any status), no pagination.
 * Used by Calendar to show all events.
 */
export const fetchOrdersWithEvents = async (): Promise<CateringOrder[]> => {
    const { data, error } = await supabase
        .from('catering_orders')
        .select('*, budgets(id)')
        .not('event_date', 'is', null)
        .order('event_date', { ascending: true })

    if (error) throw error
    return (data || []).map(mapRowToOrder)
}

/**
 * Borra un pedido y sus presupuestos (los presupuestos se borran después:
 * si falla, queda avisado en consola como antes). Lo usan Pedidos y Gestión.
 */
export const deleteOrderWithBudgets = async (orderId: string): Promise<void> => {
    const { data: relatedBudgets } = await supabase.from('budgets').select('id').eq('order_id', orderId)

    const { error: orderError } = await supabase.from('catering_orders').delete().eq('id', orderId)
    if (orderError) throw orderError

    if (relatedBudgets && relatedBudgets.length > 0) {
        const { error: budgetError } = await supabase
            .from('budgets')
            .delete()
            .in('id', relatedBudgets.map((b) => b.id))
        if (budgetError) console.warn('Failed to delete related budgets:', budgetError)
    }
}
