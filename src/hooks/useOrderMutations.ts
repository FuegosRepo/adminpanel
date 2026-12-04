import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabaseClient'
import { invalidateOrderData } from '@/lib/queryKeys'
import type { CateringOrder, PaymentMethod } from '@/types'

/**
 * Cambios sobre un pedido: estado (sincroniza el presupuesto), medio de
 * pago y notas internas. Antes vivían dentro de useOrders; se separaron
 * para que Pedidos y Gestión usen exactamente lo mismo.
 */
type StoredNote = { text: string; createdAt: string; [k: string]: unknown }

async function readNotes(orderId: string): Promise<StoredNote[]> {
    const { data, error } = await supabase.from('catering_orders').select('internal_note').eq('id', orderId).single()
    if (error) throw error
    const raw = data?.internal_note
    if (Array.isArray(raw)) return [...raw]
    if (raw && typeof raw === 'object') {
        // Formato viejo: un solo objeto.
        return [{ text: raw.text || '', createdAt: raw.createdAt || raw.updatedAt || new Date().toISOString() }]
    }
    return []
}

async function writeNotes(orderId: string, notes: StoredNote[]) {
    const { error } = await supabase
        .from('catering_orders')
        .update({ internal_note: notes.length > 0 ? notes : null, updated_at: new Date().toISOString() })
        .eq('id', orderId)
    if (error) throw error
}

const BUDGET_STATUS_FOR: Partial<Record<CateringOrder['status'], string>> = {
    rejected: 'rejected',
    pending: 'pending_review',
    approved: 'approved',
}

export function useOrderMutations() {
    const queryClient = useQueryClient()
    const refresh = () => invalidateOrderData(queryClient)

    const updateStatus = useMutation({
        mutationFn: async ({ orderId, newStatus }: { orderId: string; newStatus: CateringOrder['status'] }) => {
            const { error } = await supabase
                .from('catering_orders')
                .update({ status: newStatus, updated_at: new Date().toISOString() })
                .eq('id', orderId)
            if (error) throw error

            const budgetStatus = BUDGET_STATUS_FOR[newStatus]
            if (budgetStatus) {
                const { error: budgetError } = await supabase
                    .from('budgets')
                    .update({ status: budgetStatus, updated_at: new Date().toISOString() })
                    .eq('order_id', orderId)
                if (budgetError) console.error('Error syncing budget status:', budgetError)
            }
        },
        onSuccess: () => {
            refresh()
            toast.success('Estado actualizado correctamente')
        },
        onError: (err: Error) => toast.error(`Error al actualizar: ${err.message}`),
    })

    const addNote = useMutation({
        mutationFn: async ({ orderId, note }: { orderId: string; note: string }) => {
            if (!note.trim()) throw new Error('Nota vacía')
            const notes = await readNotes(orderId)
            await writeNotes(orderId, [{ text: note.trim(), createdAt: new Date().toISOString() }, ...notes])
        },
        onSuccess: () => {
            refresh()
            toast.success('Nota agregada')
        },
        onError: (err: Error) => toast.error(`Error: ${err.message}`),
    })

    const deleteNote = useMutation({
        mutationFn: async ({ orderId, noteIndex }: { orderId: string; noteIndex: number }) => {
            const notes = await readNotes(orderId)
            if (noteIndex >= 0 && noteIndex < notes.length) notes.splice(noteIndex, 1)
            await writeNotes(orderId, notes)
        },
        onSuccess: () => {
            refresh()
            toast.success('Nota eliminada')
        },
        onError: (err: Error) => toast.error(`Error: ${err.message}`),
    })

    const updatePaymentMethod = useMutation({
        mutationFn: async ({ orderId, paymentMethod }: { orderId: string; paymentMethod: PaymentMethod | null }) => {
            const { error } = await supabase
                .from('catering_orders')
                .update({ payment_method: paymentMethod, updated_at: new Date().toISOString() })
                .eq('id', orderId)
            if (error) throw error
        },
        onSuccess: () => {
            refresh()
            toast.success('Medio de pago actualizado')
        },
        onError: (err: Error) => toast.error(`Error al actualizar medio de pago: ${err.message}`),
    })

    return {
        handleStatusChange: (orderId: string, newStatus: CateringOrder['status']) =>
            updateStatus.mutate({ orderId, newStatus }),
        handleUpdatePaymentMethod: (orderId: string, paymentMethod: PaymentMethod | null) =>
            updatePaymentMethod.mutate({ orderId, paymentMethod }),
        isUpdatingPaymentMethod: updatePaymentMethod.isPending,
        handleUpdateOrder: (_orderId: string, _updates: Partial<CateringOrder>) => {
            refresh()
        },
        handleAddInternalNote: async (orderId: string, note: string) => {
            await addNote.mutateAsync({ orderId, note })
        },
        handleDeleteInternalNote: async (orderId: string, noteIndex: number) => {
            await deleteNote.mutateAsync({ orderId, noteIndex })
        },
        isAddingNote: addNote.isPending,
        isDeletingNote: deleteNote.isPending,
    }
}
