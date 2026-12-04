'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useAvailableYears } from '@/hooks/useAvailableYears'
import {
    BUCKET_LABELS,
    ORDER_STATUS_LABELS,
    PAYMENT_LABELS,
    countBy,
    type BudgetBucket,
    type PaymentState,
    type UnifiedFilters,
    type UnifiedRow,
} from '@/lib/unified/rows'

interface Props {
    rows: UnifiedRow[]
    filters: UnifiedFilters
    resultsCount: number
    setFilter: <K extends keyof UnifiedFilters>(key: K, value: UnifiedFilters[K] | undefined) => void
    clearFilters: () => void
}

function Chip({
    active,
    label,
    count,
    onClick,
    tone,
}: {
    active: boolean
    label: string
    count?: number
    onClick: () => void
    tone?: 'relance' | 'payment'
}) {
    return (
        <Button
            size="sm"
            variant={active ? 'default' : 'outline'}
            onClick={onClick}
            className={cn(
                'h-7 px-2.5 text-xs gap-1.5',
                tone === 'relance' && !active && 'border-indigo-200 text-indigo-700 hover:bg-indigo-50',
                tone === 'relance' && active && 'bg-indigo-600 hover:bg-indigo-700 border-indigo-600',
                tone === 'payment' && !active && 'border-emerald-200 text-emerald-800 hover:bg-emerald-50',
                tone === 'payment' && active && 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600'
            )}
        >
            {label}
            {count !== undefined && (
                <span className={cn('rounded-full px-1.5 text-[10px] font-semibold', active ? 'bg-white/25' : 'bg-muted')}>
                    {count}
                </span>
            )}
        </Button>
    )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-24 shrink-0 text-xs font-medium text-muted-foreground">{title}</span>
            {children}
        </div>
    )
}

const STATUS_OPTIONS = ['pending', 'sent', 'approved', 'rejected']
const BUCKET_OPTIONS: BudgetBucket[] = ['none', 'draft', 'pending', 'sent', 'relance_1', 'relance_2', 'relance_3', 'approved', 'rejected']
const PAYMENT_OPTIONS: PaymentState[] = ['pending', 'partial', 'completed']

export function UnifiedFilterBar({ rows, filters, resultsCount, setFilter, clearFilters }: Props) {
    const { years } = useAvailableYears()
    const statusCounts = countBy(rows, filters, 'status')
    const bucketCounts = countBy(rows, filters, 'bucket')
    const paymentCounts = countBy(rows, filters, 'payment')
    const allStatus = Object.values(statusCounts).reduce((a, b) => a + b, 0)
    const allBucket = Object.values(bucketCounts).reduce((a, b) => a + b, 0)

    // La búsqueda escribe en la URL medio segundo después de dejar de tipear.
    const [search, setSearch] = useState(filters.search || '')
    useEffect(() => setSearch(filters.search || ''), [filters.search])
    useEffect(() => {
        if ((filters.search || '') === search) return
        const t = setTimeout(() => setFilter('search', search || undefined), 400)
        return () => clearTimeout(t)
    }, [search, filters.search, setFilter])

    const toggle = <K extends keyof UnifiedFilters>(key: K, value: UnifiedFilters[K]) =>
        setFilter(key, filters[key] === value ? undefined : value)

    const hasFilters = Boolean(
        filters.status ||
            filters.bucket ||
            filters.payment ||
            filters.year ||
            filters.eventType ||
            filters.dateFrom ||
            filters.dateTo ||
            filters.search
    )

    return (
        <div className="space-y-2 rounded-lg border bg-card p-3">
            <Group title="Pedido">
                <Chip active={!filters.status} label="Todos" count={allStatus} onClick={() => setFilter('status', undefined)} />
                {STATUS_OPTIONS.map((s) => (
                    <Chip
                        key={s}
                        active={filters.status === s}
                        label={ORDER_STATUS_LABELS[s]}
                        count={statusCounts[s] || 0}
                        onClick={() => toggle('status', s)}
                    />
                ))}
            </Group>

            <Group title="Presupuesto">
                <Chip active={!filters.bucket} label="Todos" count={allBucket} onClick={() => setFilter('bucket', undefined)} />
                {BUCKET_OPTIONS.map((b) => (
                    <Chip
                        key={b}
                        active={filters.bucket === b}
                        label={BUCKET_LABELS[b]}
                        count={bucketCounts[b] || 0}
                        tone={b.startsWith('relance_') ? 'relance' : undefined}
                        onClick={() => toggle('bucket', b)}
                    />
                ))}
            </Group>

            <Group title="Cobro">
                <Chip active={!filters.payment} label="Todos" onClick={() => setFilter('payment', undefined)} />
                {PAYMENT_OPTIONS.map((p) => (
                    <Chip
                        key={p}
                        active={filters.payment === p}
                        label={PAYMENT_LABELS[p]}
                        count={paymentCounts[p] || 0}
                        tone="payment"
                        onClick={() => toggle('payment', p)}
                    />
                ))}
                <span className="text-[11px] text-muted-foreground">(solo pedidos aprobados)</span>
            </Group>

            <div className="flex flex-wrap items-center gap-1.5 border-t pt-2">
                <span className="w-24 shrink-0 text-xs font-medium text-muted-foreground">Fecha</span>
                {years.map((y) => (
                    <Chip key={y} active={filters.year === String(y)} label={String(y)} onClick={() => toggle('year', String(y))} />
                ))}
                <Chip
                    active={filters.eventType === 'mariage'}
                    label="Casamientos"
                    onClick={() => toggle('eventType', 'mariage')}
                />
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <span>desde</span>
                    <Input
                        type="date"
                        className="h-7 w-[140px] text-xs"
                        value={filters.dateFrom || ''}
                        onChange={(e) => setFilter('dateFrom', e.target.value || undefined)}
                    />
                    <span>hasta</span>
                    <Input
                        type="date"
                        className="h-7 w-[140px] text-xs"
                        value={filters.dateTo || ''}
                        onChange={(e) => setFilter('dateTo', e.target.value || undefined)}
                    />
                </div>
                <select
                    className="h-7 rounded-md border border-input bg-background px-2 text-xs"
                    value={filters.sort || 'created'}
                    onChange={(e) => setFilter('sort', e.target.value as UnifiedFilters['sort'])}
                    aria-label="Orden"
                >
                    <option value="created">Más nuevos primero</option>
                    <option value="event">Por fecha del evento</option>
                </select>
                <div className="ml-auto flex items-center gap-2">
                    <Input
                        placeholder="Buscar nombre, mail o teléfono..."
                        className="h-7 w-[240px] text-xs"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <span className="whitespace-nowrap text-xs text-muted-foreground">{resultsCount} eventos</span>
                    {hasFilters && (
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={clearFilters}>
                            <X className="h-3.5 w-3.5 mr-1" /> Limpiar
                        </Button>
                    )}
                </div>
            </div>
        </div>
    )
}
