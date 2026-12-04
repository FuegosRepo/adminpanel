import type { QueryClient } from '@tanstack/react-query'

/**
 * Todo lo que muestra datos de pedidos, presupuestos o cobros. Después de
 * cualquier cambio sobre un pedido se refresca todo junto, así ninguna
 * pantalla queda mostrando un dato viejo.
 */
const ORDER_RELATED_KEYS = [
    ['orders'],
    ['budgets'],
    ['approvedOrders'],
    ['calendarOrders'],
    ['unifiedRows'],
    ['sameDayCounts'],
] as const

export function invalidateOrderData(queryClient: QueryClient) {
    return Promise.all(ORDER_RELATED_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey: [...queryKey] })))
}
