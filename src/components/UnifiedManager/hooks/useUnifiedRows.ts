import { useQuery } from '@tanstack/react-query'
import { fetchUnifiedRows } from '@/services/unifiedService'

/** Todos los eventos con presupuesto y cobro (filtrado y paginado en el navegador). */
export function useUnifiedRows() {
    const { data = [], isLoading, error, isFetching } = useQuery({
        queryKey: ['unifiedRows'],
        queryFn: fetchUnifiedRows,
        staleTime: 30_000,
    })
    return { rows: data, loading: isLoading, fetching: isFetching, error }
}
