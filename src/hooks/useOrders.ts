import { useQuery } from '@tanstack/react-query'
import { fetchOrders, OrdersFilters } from '@/services/ordersService'
import { useState } from 'react'
import { useOrderMutations } from './useOrderMutations'

/**
 * Lista paginada de Pedidos más las acciones sobre un pedido (estado,
 * medio de pago, notas), que viven en useOrderMutations y comparte Gestión.
 */
export const useOrders = (initialFilters?: OrdersFilters) => {
    const [page, setPage] = useState(1)
    const [pageSize] = useState(10)
    const [filters, setFilters] = useState<OrdersFilters>(initialFilters || {})

    const {
        data: ordersData,
        isLoading: loading,
        error
    } = useQuery({
        queryKey: ['orders', page, pageSize, filters],
        queryFn: () => fetchOrders({ page, pageSize, filters }),
        placeholderData: (previousData) => previousData
    })

    return {
        orders: ordersData?.data || [],
        totalCount: ordersData?.count || 0,
        loading,
        error,
        page,
        setPage,
        pageSize,
        filters,
        setFilters,
        ...useOrderMutations()
    }
}
