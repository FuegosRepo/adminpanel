import type { CateringOrder } from '@/types'
import { resolveOrderTotal, summarizeBudgets, type BudgetSummaryRow } from '@/lib/payments/budgetTotal'

/**
 * Pestaña Gestión: una fila por evento con su presupuesto y su cobro.
 *
 * Lógica pura (sin Supabase ni React) para poder probarla y para que la
 * pantalla, los conteos de los filtros y la comparación con las pestañas
 * viejas calculen exactamente igual.
 */

/** Presupuesto embebido en el pedido, solo con las columnas que hacen falta. */
export interface UnifiedBudget extends BudgetSummaryRow {
    id: string
    relance_count?: number | null
    created_at?: string | null
    updated_at?: string | null
    /** `budget_data->clientInfo`, para pedidos manuales sin nombre ni mail. */
    client?: { name?: string | null; email?: string | null; phone?: string | null } | null
}

export type BudgetBucket =
    | 'none'
    | 'draft'
    | 'pending'
    | 'sent'
    | 'relance_1'
    | 'relance_2'
    | 'relance_3'
    | 'approved'
    | 'rejected'

/** 'na' = el pedido no está aprobado, todavía no hay nada que cobrar. */
export type PaymentState = 'na' | 'pending' | 'partial' | 'completed'

export interface UnifiedRow {
    order: CateringOrder
    /** El presupuesto más reciente (versión más alta). */
    budget: UnifiedBudget | null
    budgetCount: number
    bucket: BudgetBucket
    relanceCount: number
    name: string
    email: string
    phone: string
    total: number
    paid: number
    pending: number
    paymentState: PaymentState
}

export const BUCKET_LABELS: Record<BudgetBucket, string> = {
    none: 'Sin presupuesto',
    draft: 'Borrador',
    pending: 'Pendiente',
    sent: 'Enviado',
    relance_1: 'Relanzado x1',
    relance_2: 'Relanzado x2',
    relance_3: 'Relanzado x3+',
    approved: 'Aprobado',
    rejected: 'Rechazado',
}

export const PAYMENT_LABELS: Record<PaymentState, string> = {
    na: 'Sin aprobar',
    pending: 'Sin cobrar',
    partial: 'Parcial',
    completed: 'Cobrado',
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
    pending: 'Pendiente',
    sent: 'Enviado',
    approved: 'Aprobado',
    rejected: 'Rechazado',
}

const round = (n: number) => Math.round(n * 100) / 100

export function latestBudget(budgets: UnifiedBudget[] | null | undefined): UnifiedBudget | null {
    if (!budgets || budgets.length === 0) return null
    return [...budgets].sort((a, b) => (b.version ?? 0) - (a.version ?? 0))[0]
}

/**
 * Estado del presupuesto en un solo valor. Mismo criterio que la pestaña
 * Presupuestos: "relanzado N" son los que no están aprobados ni rechazados
 * y tienen N relances; aprobado y rechazado mandan sobre los relances.
 */
export function budgetBucket(budget: UnifiedBudget | null): BudgetBucket {
    if (!budget) return 'none'
    const status = (budget.status || '').toLowerCase()
    if (status === 'approved') return 'approved'
    if (status === 'rejected') return 'rejected'
    const relances = budget.relance_count ?? 0
    if (relances >= 3) return 'relance_3'
    if (relances === 2) return 'relance_2'
    if (relances === 1) return 'relance_1'
    if (status === 'sent' || status === 'enviado') return 'sent'
    if (status === 'draft') return 'draft'
    return 'pending'
}

/** 'ENVIADO' (viejo) cuenta como 'sent'. */
export function normalizeOrderStatus(status: string): string {
    return status === 'ENVIADO' ? 'sent' : status
}

export function buildUnifiedRow(order: CateringOrder, budgets: UnifiedBudget[] | null | undefined): UnifiedRow {
    const budget = latestBudget(budgets)
    const client = budget?.client || {}

    // Total como en Cobros: presupuesto aprobado, si no el último; después lo guardado en el pedido.
    const total = resolveOrderTotal({
        budgetTotalTTC: summarizeBudgets(budgets).totalTTC,
        paymentTotal: order.payment?.totalAmount,
        estimatedPrice: order.estimatedPrice,
    })
    const paid = round((order.payment?.paymentHistory || []).reduce((s, r) => s + (Number(r.amount) || 0), 0))
    const pending = round(Math.max(0, total - paid))

    let paymentState: PaymentState = 'na'
    if (order.status === 'approved') {
        paymentState = total > 0 && paid >= total ? 'completed' : paid > 0 ? 'partial' : 'pending'
    }

    return {
        order,
        budget,
        budgetCount: budgets?.length ?? 0,
        bucket: budgetBucket(budget),
        relanceCount: budget?.relance_count ?? 0,
        name: order.contact.name || client.name || 'Sin nombre',
        email: order.contact.email || client.email || '',
        phone: order.contact.phone || client.phone || '',
        total,
        paid,
        pending,
        paymentState,
    }
}

// --- Filtros ---------------------------------------------------------------------

export type SortKey = 'created' | 'event'

export interface UnifiedFilters {
    status?: string
    bucket?: BudgetBucket
    payment?: PaymentState
    year?: string
    eventType?: string
    dateFrom?: string
    dateTo?: string
    search?: string
    sort?: SortKey
}

export type FilterDimension = 'status' | 'bucket' | 'payment'

function matches(row: UnifiedRow, f: UnifiedFilters, skip?: FilterDimension): boolean {
    const date = row.order.contact.eventDate || ''
    if (skip !== 'status' && f.status && normalizeOrderStatus(row.order.status) !== f.status) return false
    if (skip !== 'bucket' && f.bucket && row.bucket !== f.bucket) return false
    if (skip !== 'payment' && f.payment && row.paymentState !== f.payment) return false
    if (f.year && !date.startsWith(`${f.year}-`)) return false
    if (f.eventType && !(row.order.contact.eventType || '').toLowerCase().includes(f.eventType.toLowerCase())) return false
    if (f.dateFrom && (!date || date < f.dateFrom)) return false
    if (f.dateTo && (!date || date > f.dateTo)) return false
    if (f.search) {
        const term = f.search.trim().toLowerCase()
        if (term && !`${row.name} ${row.email} ${row.phone}`.toLowerCase().includes(term)) return false
    }
    return true
}

export function filterRows(rows: UnifiedRow[], f: UnifiedFilters): UnifiedRow[] {
    const result = rows.filter((r) => matches(r, f))
    if (f.sort === 'event') {
        // Próximos primero; sin fecha al final.
        return result.sort((a, b) => {
            const da = a.order.contact.eventDate || '9999'
            const db = b.order.contact.eventDate || '9999'
            return da.localeCompare(db)
        })
    }
    return result.sort((a, b) => (b.order.createdAt || '').localeCompare(a.order.createdAt || ''))
}

/**
 * Cuántas filas quedan para cada opción de un filtro, con el resto de los
 * filtros aplicados (los números que se ven al lado de cada botón).
 */
export function countBy(rows: UnifiedRow[], f: UnifiedFilters, dimension: FilterDimension): Record<string, number> {
    const counts: Record<string, number> = {}
    for (const row of rows) {
        if (!matches(row, f, dimension)) continue
        const key =
            dimension === 'status' ? normalizeOrderStatus(row.order.status) : dimension === 'bucket' ? row.bucket : row.paymentState
        counts[key] = (counts[key] || 0) + 1
    }
    return counts
}

/** Totales de lo filtrado, para el resumen arriba de la tabla. */
export function summarize(rows: UnifiedRow[]) {
    const approved = rows.filter((r) => r.paymentState !== 'na')
    return {
        events: rows.length,
        approvedTotal: round(approved.reduce((s, r) => s + r.total, 0)),
        paid: round(approved.reduce((s, r) => s + r.paid, 0)),
        pending: round(approved.reduce((s, r) => s + r.pending, 0)),
    }
}
