import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
    acceptProposal,
    fetchPendingProposals,
    rejectProposal,
    type ChangeProposal,
} from '@/services/changeProposalsService'

const QUERY_KEY = ['changeProposals', 'pending']

/**
 * Propuestas pendientes del conector de Claude. Una sola consulta compartida
 * por todas las filas de pedidos (React Query la deduplica); cada fila filtra
 * las suyas con `forOrder`.
 */
export function useChangeProposals() {
    const queryClient = useQueryClient()
    const { data = [] } = useQuery({ queryKey: QUERY_KEY, queryFn: fetchPendingProposals, staleTime: 30_000 })

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: QUERY_KEY })
        queryClient.invalidateQueries({ queryKey: ['orders'] })
        queryClient.invalidateQueries({ queryKey: ['approvedOrders'] })
        queryClient.invalidateQueries({ queryKey: ['calendarOrders'] })
    }

    const accept = useMutation({
        mutationFn: acceptProposal,
        onSuccess: (_d, proposal: ChangeProposal) => {
            invalidate()
            const reviewBudget = proposal.field === 'guest_count' || proposal.field === 'event_date'
            toast.success(
                `${proposal.fieldLabel} actualizado a "${proposal.proposedValue}".` +
                    (reviewBudget ? ' Revisá el presupuesto: no se recalcula solo.' : '')
            )
        },
        onError: (e: Error) => toast.error(`No se pudo aplicar el cambio: ${e.message}`),
    })

    const reject = useMutation({
        mutationFn: rejectProposal,
        onSuccess: () => {
            invalidate()
            toast.success('Propuesta rechazada. El evento no cambió.')
        },
        onError: (e: Error) => toast.error(`No se pudo rechazar: ${e.message}`),
    })

    return {
        proposals: data,
        forOrder: (orderId: string) => data.filter((p) => p.orderId === orderId),
        accept: accept.mutate,
        reject: reject.mutate,
        busy: accept.isPending || reject.isPending,
    }
}
