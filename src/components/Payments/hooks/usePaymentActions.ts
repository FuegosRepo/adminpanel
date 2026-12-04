'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { invalidateOrderData } from '@/lib/queryKeys'
import { formatEUR } from '../utils'
import type { PaymentRowModel, StripeLink, StripeLinkPurpose } from '../types'
import type { PaymentRecord } from '@/types'

/**
 * Cobrar un pedido: link de Stripe (adelanto, saldo) y cobro manual.
 * Lo usan Cobros y Gestión, con los mismos diálogos.
 *
 * Los links "esperando pago" son un indicador local: la v1 no guarda las
 * sesiones pendientes (ver lib/payments/sync.ts). Cuando el cliente paga,
 * el webhook escribe el cobro real en el pedido y ese sí sale de la base.
 */
export function usePaymentActions(onDone?: (orderId: string) => void) {
    const queryClient = useQueryClient()
    const [localLinks, setLocalLinks] = useState<Record<string, StripeLink[]>>({})
    const [linkDialog, setLinkDialog] = useState<{ row: PaymentRowModel; purpose: StripeLinkPurpose } | null>(null)
    const [manualDialogRow, setManualDialogRow] = useState<PaymentRowModel | null>(null)
    const [sendingLink, setSendingLink] = useState(false)
    const [savingManual, setSavingManual] = useState(false)

    const handleSendLink = async (row: PaymentRowModel, purpose: StripeLinkPurpose, amount: number) => {
        setSendingLink(true)
        try {
            const response = await fetch('/api/payments/stripe/create-checkout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: row.order.id, purpose, amountEUR: amount }),
            })
            const data = await response.json()

            if (!response.ok) {
                toast.error(`${data.error || 'Error al generar el link'}${data.details ? `: ${data.details}` : ''}`)
                return
            }

            // El monto real del link es el que confirma el servidor.
            const charged: number = typeof data.amount === 'number' ? data.amount : amount
            const link: StripeLink = {
                id: `local-${row.order.id}-${Date.now()}`,
                purpose,
                amount: charged,
                status: 'pending',
                createdAt: new Date().toISOString(),
            }
            setLocalLinks((prev) => ({ ...prev, [row.order.id]: [...(prev[row.order.id] || []), link] }))
            setLinkDialog(null)
            onDone?.(row.order.id)

            const label = purpose === 'deposit' ? 'adelanto' : purpose === 'balance' ? 'saldo' : 'cobro'
            if (data.emailSent) {
                toast.success(
                    `Link de ${label} por ${formatEUR(charged)} enviado por email` +
                        (data.pdfAttached ? ', con el devis adjunto.' : '. El pedido no tiene PDF generado: salió sin adjunto.')
                )
            } else {
                toast.warning(`Link generado, pero el email no se pudo enviar. Copiá el link a mano: ${data.checkoutUrl}`)
            }
        } catch (e) {
            toast.error(`No se pudo conectar con el servidor. ${e instanceof Error ? e.message : ''}`)
        } finally {
            setSendingLink(false)
        }
    }

    const handleSaveManual = async (row: PaymentRowModel, record: PaymentRecord) => {
        setSavingManual(true)
        try {
            const response = await fetch('/api/payments/record', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    orderId: row.order.id,
                    amount: record.amount,
                    method: record.method,
                    paymentType: record.paymentType,
                    reference: record.reference,
                    notes: record.notes,
                    date: record.date,
                }),
            })
            const data = await response.json()

            if (!response.ok) {
                toast.error(`${data.error || 'Error al registrar el cobro'}${data.details ? `: ${data.details}` : ''}`)
                return
            }

            // Quedó guardado en la base: se refresca todo lo que muestra pedidos.
            await invalidateOrderData(queryClient)
            setManualDialogRow(null)
            onDone?.(row.order.id)
            toast.success(`Cobro de ${formatEUR(record.amount)} registrado y guardado.`)
        } catch (e) {
            toast.error(`No se pudo conectar con el servidor. ${e instanceof Error ? e.message : ''}`)
        } finally {
            setSavingManual(false)
        }
    }

    return {
        localLinks,
        linkDialog,
        manualDialogRow,
        sendingLink,
        savingManual,
        openLinkDialog: (row: PaymentRowModel, purpose: StripeLinkPurpose) => setLinkDialog({ row, purpose }),
        closeLinkDialog: () => setLinkDialog(null),
        openManualDialog: (row: PaymentRowModel) => setManualDialogRow(row),
        closeManualDialog: () => setManualDialogRow(null),
        handleSendLink,
        handleSaveManual,
    }
}
