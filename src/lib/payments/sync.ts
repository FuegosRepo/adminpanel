import type { SupabaseClient } from '@supabase/supabase-js'
import type { PaymentInfo, PaymentRecord } from '@/types'
import { DEPOSIT_PCT } from '@/config/payments'
import { BUDGET_SUMMARY_SELECT, resolveOrderTotal, summarizeBudgets, type BudgetSummary, type BudgetSummaryRow } from './budgetTotal'

/**
 * Capa de pagos v1: sigue usando el JSONB `catering_orders.payment` que ya
 * existe (el mismo que usaba el webhook de Systempay), en vez de la tabla
 * `payments` completa del plan original. Decisión deliberada: evita la
 * migración (nuevas columnas, tabla stripe_events) mientras no haya
 * credenciales de Stripe probadas. La idempotencia se resuelve buscando
 * la referencia (session id / payment intent) en el historial existente,
 * en vez de un índice único — más débil, pero cero cambios de esquema.
 *
 * Cuando el volumen lo justifique, migrar a la tabla real (ver el plan,
 * sección "FASE PAGOS — Stripe") sin cambiar la forma de esta función.
 */

interface OrderPaymentRow {
    id: string
    payment: PaymentInfo | null
    estimated_price: number | null
}

export interface PaymentState {
    total: number
    paid: number
    pending: number
}

const round = (n: number) => Math.round(n * 100) / 100

/** Lo cobrado de verdad: la suma del historial (paidAmount es solo un resumen). */
function paidFrom(payment: PaymentInfo | null | undefined): number {
    const history = payment?.paymentHistory
    if (Array.isArray(history)) return round(history.reduce((sum, r) => sum + (Number(r.amount) || 0), 0))
    return payment?.paidAmount || 0
}

/**
 * Estado de cobro de un pedido. El total sale del presupuesto que manda
 * (ver budgetTotal.ts), igual que en la pantalla de Cobros.
 */
export function computePaymentState(order: OrderPaymentRow, budget?: BudgetSummary | null): PaymentState {
    const total = resolveOrderTotal({
        budgetTotalTTC: budget?.totalTTC,
        paymentTotal: order.payment?.totalAmount,
        estimatedPrice: order.estimated_price,
    })
    const paid = paidFrom(order.payment)
    return { total, paid, pending: Math.max(0, round(total - paid)) }
}

/** Presupuesto que manda para un pedido: total TTC y link del PDF. */
export async function fetchBudgetSummary(supabase: SupabaseClient, orderId: string): Promise<BudgetSummary> {
    const { data, error } = await supabase
        .from('budgets')
        .select(BUDGET_SUMMARY_SELECT)
        .eq('order_id', orderId)
    if (error) {
        console.error('No se pudo leer el presupuesto del pedido', orderId, error)
        return { totalTTC: null, pdfUrl: null }
    }
    // El select de una ruta JSON viene tipado como Json; la forma real es BudgetSummaryRow.
    return summarizeBudgets(data as unknown as BudgetSummaryRow[])
}

export type StripePurpose = 'deposit' | 'balance' | 'custom'

/**
 * Calcula el monto a cobrar según el motivo, validado contra el
 * pendiente real. Nunca confía en un monto que venga del cliente sin
 * este chequeo (hallazgo 4 del plan original, sobre Systempay).
 */
export function resolveAmount(purpose: StripePurpose, state: PaymentState, requestedAmount?: number): number | null {
    // El admin puede ajustar el monto en el diálogo (otro % de adelanto, un
    // saldo parcial). Antes el servidor lo ignoraba para adelanto y saldo y
    // cobraba otro monto que el que se le confirmaba en pantalla.
    const requested = Number(requestedAmount)
    let amount: number
    if (Number.isFinite(requested) && requested > 0) {
        amount = round(requested)
    } else if (purpose === 'deposit') {
        amount = round(state.total * DEPOSIT_PCT)
    } else if (purpose === 'balance') {
        amount = state.pending
    } else {
        return null
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > state.pending + 0.01) return null
    return amount
}

/**
 * Agrega un cobro ya confirmado (Stripe pagado, o manual) al historial del
 * pedido y recalcula los totales. Si `reference` ya existe en el
 * historial, no duplica (esto es lo que hace idempotente al webhook).
 */
export async function appendPaidRecord(
    supabase: SupabaseClient,
    orderId: string,
    record: Omit<PaymentRecord, 'id'> & { id?: string }
): Promise<{ applied: boolean; payment: PaymentInfo }> {
    const { data: order, error } = await supabase
        .from('catering_orders')
        .select('payment, estimated_price')
        .eq('id', orderId)
        .single()

    if (error || !order) {
        throw new Error(`Pedido ${orderId} no encontrado`)
    }

    const budget = await fetchBudgetSummary(supabase, orderId)
    const total = computePaymentState({ id: orderId, ...order }, budget).total

    const existing: PaymentInfo = order.payment || {
        totalAmount: total,
        paidAmount: 0,
        pendingAmount: total,
        paymentStatus: 'pending',
        paymentHistory: [],
    }

    if (record.reference && existing.paymentHistory.some((r) => r.reference === record.reference)) {
        return { applied: false, payment: existing }
    }

    const fullRecord: PaymentRecord = { id: record.id || crypto.randomUUID(), ...record }
    const paidAmount = round(paidFrom(existing) + fullRecord.amount)
    // El total se actualiza al del presupuesto vigente solo en este momento
    // (cuando alguien registra un cobro), nunca en lote.
    const pendingAmount = Math.max(0, round(total - paidAmount))

    const updated: PaymentInfo = {
        ...existing,
        totalAmount: total,
        paidAmount,
        pendingAmount,
        paymentStatus: pendingAmount <= 0 ? 'completed' : 'partial',
        paymentHistory: [...existing.paymentHistory, fullRecord],
    }

    const { error: updateError } = await supabase
        .from('catering_orders')
        .update({ payment: updated })
        .eq('id', orderId)

    if (updateError) throw updateError

    return { applied: true, payment: updated }
}
