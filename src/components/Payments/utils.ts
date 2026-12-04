import type { CateringOrder } from '@/types'
import { DEPOSIT_PCT } from '@/config/payments'
import { resolveOrderTotal } from '@/lib/payments/budgetTotal'
import type { PaymentRowModel, PaymentState, StripeLink } from './types'

/**
 * Formato de euros hecho a mano (1.234,50 €) en vez de toLocaleString:
 * Intl puede diferir entre el servidor y el navegador y provocar un
 * mismatch de hidratación. PaymentTracker lo esquivaba con un flag
 * isMounted; esto es más simple y determinista.
 */
export function formatEUR(amount: number): string {
    const fixed = Math.abs(amount).toFixed(2)
    const [int, dec] = fixed.split('.')
    const withThousands = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    return `${amount < 0 ? '-' : ''}${withThousands},${dec} €`
}

export function roundMoney(n: number): number {
    return Math.round(n * 100) / 100
}

export function depositFor(total: number, pct: number = DEPOSIT_PCT): number {
    return roundMoney(total * pct)
}

function stateFor(total: number, paid: number): PaymentState {
    if (total > 0 && paid >= total) return 'completed'
    if (paid > 0) return 'partial'
    return 'pending'
}

/**
 * Arma el modelo de una fila.
 *
 * - Total: el del presupuesto aprobado (resolveOrderTotal), igual que las
 *   rutas de cobro del servidor.
 * - Cobrado: solo lo registrado de verdad en el pedido (`payment.paymentHistory`).
 *   Los pagos por Stripe entran ahí cuando el webhook confirma el pago.
 * - Links: los enviados en esta sesión, para mostrar que hay uno esperando
 *   pago. No cuentan como cobrado.
 *
 * Antes había links de Stripe simulados que marcaban adelantos como pagados
 * sin que nadie hubiera pagado; se sacaron.
 */
export function buildRowModel(order: CateringOrder, localLinks: StripeLink[] = []): PaymentRowModel {
    const total = resolveOrderTotal({
        budgetTotalTTC: order.budgetTotalTTC,
        paymentTotal: order.payment?.totalAmount,
        estimatedPrice: order.estimatedPrice,
    })
    const history = order.payment?.paymentHistory || []
    const paid = roundMoney(history.reduce((sum, r) => sum + (Number(r.amount) || 0), 0))
    const pending = roundMoney(Math.max(0, total - paid))

    return {
        order,
        total,
        paid,
        pending,
        state: stateFor(total, paid),
        history,
        stripeLinks: localLinks,
        hasDepositPaid: paid > 0,
        hasPendingLink: localLinks.some((l) => l.status === 'pending'),
    }
}

export function parseEventDate(order: CateringOrder): Date | null {
    const raw = order.contact.eventDate
    if (!raw) return null
    const d = new Date(raw)
    return Number.isNaN(d.getTime()) ? null : d
}
