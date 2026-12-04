'use client'

import { useCallback, useMemo } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { BudgetBucket, PaymentState, SortKey, UnifiedFilters } from '@/lib/unified/rows'

/**
 * Filtros, página, subpestaña y presupuesto abierto, guardados en la URL:
 * al volver del editor (o recargar, o pasar el link) la lista queda igual.
 */
const KEYS = {
    status: 'estado',
    bucket: 'ppto',
    payment: 'cobro',
    year: 'anio',
    eventType: 'tipo',
    dateFrom: 'desde',
    dateTo: 'hasta',
    search: 'q',
    sort: 'orden',
} as const satisfies Record<keyof UnifiedFilters, string>

export type GestionTab = 'eventos' | 'externos'

export function useListParams() {
    const params = useSearchParams()
    const router = useRouter()
    const pathname = usePathname()

    const filters = useMemo<UnifiedFilters>(() => {
        const get = (k: keyof UnifiedFilters) => params.get(KEYS[k]) || undefined
        return {
            status: get('status'),
            bucket: get('bucket') as BudgetBucket | undefined,
            payment: get('payment') as PaymentState | undefined,
            year: get('year'),
            eventType: get('eventType'),
            dateFrom: get('dateFrom'),
            dateTo: get('dateTo'),
            search: get('search'),
            sort: (get('sort') as SortKey | undefined) ?? 'created',
        }
    }, [params])

    const page = Math.max(1, Number(params.get('pagina')) || 1)
    const tab: GestionTab = params.get('tab') === 'externos' ? 'externos' : 'eventos'
    const editing = params.get('editar')

    const update = useCallback(
        (changes: Record<string, string | undefined>) => {
            const next = new URLSearchParams(params.toString())
            for (const [k, v] of Object.entries(changes)) {
                if (v === undefined || v === '') next.delete(k)
                else next.set(k, v)
            }
            const qs = next.toString()
            router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
        },
        [params, pathname, router]
    )

    /** Cambiar un filtro vuelve a la página 1. */
    const setFilter = useCallback(
        <K extends keyof UnifiedFilters>(key: K, value: UnifiedFilters[K] | undefined) => {
            update({ [KEYS[key]]: value === 'created' && key === 'sort' ? undefined : (value as string | undefined), pagina: undefined })
        },
        [update]
    )

    const clearFilters = useCallback(() => {
        update(Object.fromEntries([...Object.values(KEYS), 'pagina'].map((k) => [k, undefined])))
    }, [update])

    return {
        filters,
        page,
        tab,
        editing,
        setFilter,
        clearFilters,
        setPage: (p: number) => update({ pagina: p > 1 ? String(p) : undefined }),
        setTab: (t: GestionTab) => update({ tab: t === 'eventos' ? undefined : t }),
        openEditor: (budgetId: string) => update({ editar: budgetId }),
        closeEditor: () => update({ editar: undefined }),
    }
}
