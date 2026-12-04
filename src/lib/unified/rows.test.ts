import { describe, expect, it } from 'vitest'
import type { CateringOrder } from '@/types'
import { budgetBucket, buildUnifiedRow, countBy, filterRows, summarize, type UnifiedBudget } from './rows'

function order(over: Partial<CateringOrder> & { date?: string; name?: string; type?: string } = {}): CateringOrder {
    const { date = '2027-06-19', name = 'Jean Dupont', type = 'anniversaire', ...rest } = over
    return {
        id: Math.random().toString(36).slice(2),
        contact: { email: 'jean@example.com', name, phone: '', eventDate: date, eventType: type, address: '', guestCount: 80 },
        menu: { type: null },
        entrees: [],
        viandes: [],
        dessert: null,
        extras: { wines: false, equipment: [], decoration: false, specialRequest: '' },
        status: 'pending',
        createdAt: '2026-11-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
        ...rest,
    } as CateringOrder
}

const budget = (over: Partial<UnifiedBudget> = {}): UnifiedBudget => ({ id: 'b1', status: 'pending_review', version: 1, ...over })

describe('budgetBucket', () => {
    it('sin presupuesto, borrador, pendiente y enviado', () => {
        expect(budgetBucket(null)).toBe('none')
        expect(budgetBucket(budget({ status: 'draft' }))).toBe('draft')
        expect(budgetBucket(budget())).toBe('pending')
        expect(budgetBucket(budget({ status: 'sent' }))).toBe('sent')
        expect(budgetBucket(budget({ status: 'ENVIADO' }))).toBe('sent')
    })

    it('los relances cuentan solo si no está aprobado ni rechazado (como Presupuestos)', () => {
        expect(budgetBucket(budget({ status: 'sent', relance_count: 1 }))).toBe('relance_1')
        expect(budgetBucket(budget({ status: 'sent', relance_count: 2 }))).toBe('relance_2')
        expect(budgetBucket(budget({ status: 'sent', relance_count: 7 }))).toBe('relance_3')
        expect(budgetBucket(budget({ status: 'APPROVED', relance_count: 2 }))).toBe('approved')
        expect(budgetBucket(budget({ status: 'rejected', relance_count: 3 }))).toBe('rejected')
    })
})

describe('buildUnifiedRow', () => {
    it('usa el presupuesto de versión más alta para el estado', () => {
        const row = buildUnifiedRow(order(), [budget({ id: 'v1', version: 1, status: 'sent' }), budget({ id: 'v2', version: 2, status: 'draft' })])
        expect(row.budget?.id).toBe('v2')
        expect(row.bucket).toBe('draft')
        expect(row.budgetCount).toBe(2)
    })

    it('total del presupuesto aprobado y cobrado desde el historial; cobro solo si el pedido está aprobado', () => {
        const approved = order({
            status: 'approved',
            payment: { totalAmount: 0, paymentHistory: [{ amount: 300 }, { amount: 200 }] } as unknown as CateringOrder['payment'],
        })
        const row = buildUnifiedRow(approved, [budget({ status: 'approved', totals: { totalTTC: 2000 } })])
        expect(row).toMatchObject({ total: 2000, paid: 500, pending: 1500, paymentState: 'partial' })

        const notApproved = buildUnifiedRow(order(), [budget({ totals: { totalTTC: 2000 } })])
        expect(notApproved.paymentState).toBe('na')
    })

    it('pedido manual sin nombre: toma el del presupuesto', () => {
        const row = buildUnifiedRow(order({ name: '' }), [budget({ client: { name: 'Marie Curie', email: 'm@c.fr' } })])
        expect(row.name).toBe('Marie Curie')
    })
})

describe('filtros', () => {
    const rows = [
        buildUnifiedRow(order({ id: 'a', status: 'approved', date: '2027-05-01', createdAt: '2026-10-01' }), [budget({ status: 'approved' })]),
        buildUnifiedRow(order({ id: 'b', status: 'sent', date: '2027-03-01', createdAt: '2026-11-01', type: 'mariage' }), [
            budget({ status: 'sent', relance_count: 1 }),
        ]),
        buildUnifiedRow(order({ id: 'c', status: 'ENVIADO', date: '2028-01-10', createdAt: '2026-09-01', name: 'Paul Martin' }), [
            budget({ status: 'sent' }),
        ]),
        buildUnifiedRow(order({ id: 'd', date: '', createdAt: '2026-12-01' }), null),
    ]

    it('combina estado, año, tipo y búsqueda', () => {
        expect(filterRows(rows, { status: 'sent' }).map((r) => r.order.id)).toEqual(['b', 'c'])
        expect(filterRows(rows, { year: '2027' }).map((r) => r.order.id).sort()).toEqual(['a', 'b'])
        expect(filterRows(rows, { eventType: 'mariage' }).map((r) => r.order.id)).toEqual(['b'])
        expect(filterRows(rows, { search: 'paul' }).map((r) => r.order.id)).toEqual(['c'])
        expect(filterRows(rows, { dateFrom: '2027-04-01', dateTo: '2027-12-31' }).map((r) => r.order.id)).toEqual(['a'])
    })

    it('orden: más nuevos primero, o por fecha del evento con los sin fecha al final', () => {
        expect(filterRows(rows, {}).map((r) => r.order.id)).toEqual(['d', 'b', 'a', 'c'])
        expect(filterRows(rows, { sort: 'event' }).map((r) => r.order.id)).toEqual(['b', 'a', 'c', 'd'])
    })

    it('los conteos de un filtro ignoran ese mismo filtro pero respetan los demás', () => {
        expect(countBy(rows, { status: 'sent' }, 'status')).toEqual({ approved: 1, sent: 2, pending: 1 })
        expect(countBy(rows, { year: '2027' }, 'bucket')).toEqual({ approved: 1, relance_1: 1 })
    })

    it('el resumen suma solo los aprobados', () => {
        expect(summarize(rows).events).toBe(4)
    })
})
