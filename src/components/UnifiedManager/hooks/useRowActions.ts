'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { invalidateOrderData } from '@/lib/queryKeys'
import { RELANCE_TEMPLATE_ID } from '@/lib/emails/templates/presets'
import { deleteOrderWithBudgets } from '@/services/ordersService'
import type { SendEmailPayload } from '@/components/EmailModal/EmailModal'

/**
 * Acciones de la fila que llaman a rutas del servidor: relance, email,
 * marcar enviado, generar presupuesto y borrar. Las mismas rutas que usan
 * hoy Pedidos y Presupuestos.
 */
async function postJson(url: string, body: unknown) {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`)
    return data
}

export function useRowActions() {
    const queryClient = useQueryClient()
    const [busy, setBusy] = useState<string | null>(null)
    const refresh = () => invalidateOrderData(queryClient)

    const run = async (key: string, fn: () => Promise<unknown>, ok: string, fail: string) => {
        setBusy(key)
        try {
            await fn()
            toast.success(ok)
            await refresh()
            return true
        } catch (e) {
            toast.error(`${fail}: ${e instanceof Error ? e.message : ''}`)
            return false
        } finally {
            setBusy(null)
        }
    }

    return {
        busy,
        relance: (orderId: string) =>
            run(
                `relance:${orderId}`,
                () => postJson('/api/send-email', { orderId, templateId: RELANCE_TEMPLATE_ID, type: 'reminder' }),
                'Email de relance enviado',
                'No se pudo enviar el relance'
            ),
        sendEmail: ({ orderId, subject, content, templateId, type }: SendEmailPayload) =>
            run(
                `email:${orderId}`,
                () => postJson('/api/send-email', { orderId, customSubject: subject, customContent: content, templateId, type }),
                'Email enviado correctamente',
                'No se pudo enviar el email'
            ),
        markAsSent: (budgetId: string) =>
            run(
                `sent:${budgetId}`,
                () => postJson('/api/mark-budget-as-sent', { budgetId }),
                'Presupuesto marcado como enviado',
                'No se pudo marcar como enviado'
            ),
        generateBudget: (orderId: string) =>
            run(
                `generate:${orderId}`,
                () => postJson('/api/generate-budget-from-order', { orderId }),
                'Presupuesto generado',
                'No se pudo generar el presupuesto'
            ),
        deleteOrder: (orderId: string) =>
            run(`delete:${orderId}`, () => deleteOrderWithBudgets(orderId), 'Pedido eliminado', 'No se pudo eliminar el pedido'),
    }
}
