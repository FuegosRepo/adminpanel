'use client'

import { useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useApprovedOrders } from '@/hooks/useApprovedOrders'
import { PaymentSummaryCards } from './components/PaymentSummaryCards'
import { PaymentFilterBar, type PaymentFilters } from './components/PaymentFilterBar'
import { PaymentsTable } from './components/PaymentsTable'
import { PaymentDialogs } from './PaymentDialogs'
import { usePaymentActions } from './hooks/usePaymentActions'
import { buildRowModel, parseEventDate } from './utils'

/**
 * Pantalla de cobros con Stripe. Las acciones (link de Stripe, cobro
 * manual) están en usePaymentActions, compartidas con Gestión.
 */
export function PaymentsManager() {
    const { orders, loading } = useApprovedOrders()

    const [filters, setFilters] = useState<PaymentFilters>({ state: 'all', search: '', year: undefined })
    const [expandedId, setExpandedId] = useState<string | null>(null)
    const actions = usePaymentActions(setExpandedId)

    const allRows = useMemo(
        () => orders.map((order) => buildRowModel(order, actions.localLinks[order.id])),
        [orders, actions.localLinks]
    )

    const rows = useMemo(() => {
        const search = filters.search.trim().toLowerCase()
        return allRows
            .filter((r) => filters.state === 'all' || r.state === filters.state)
            .filter((r) => !search || (r.order.contact.name || '').toLowerCase().includes(search))
            .filter((r) => {
                if (!filters.year) return true
                const d = parseEventDate(r.order)
                return d ? String(d.getFullYear()) === filters.year : false
            })
            .sort((a, b) => {
                const da = parseEventDate(a.order)?.getTime() ?? Number.MAX_SAFE_INTEGER
                const db = parseEventDate(b.order)?.getTime() ?? Number.MAX_SAFE_INTEGER
                return da - db
            })
    }, [allRows, filters])

    if (loading) {
        return (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando pedidos aprobados...
            </div>
        )
    }

    return (
        <div className="space-y-4">
            <PaymentSummaryCards rows={allRows} />
            <PaymentFilterBar filters={filters} onChange={setFilters} resultsCount={rows.length} />
            <PaymentsTable
                rows={rows}
                expandedId={expandedId}
                onToggle={(id) => setExpandedId((prev) => (prev === id ? null : id))}
                onSendDeposit={(row) => actions.openLinkDialog(row, 'deposit')}
                onSendBalance={(row) => actions.openLinkDialog(row, 'balance')}
                onManualPayment={actions.openManualDialog}
            />
            <PaymentDialogs actions={actions} />
        </div>
    )
}
