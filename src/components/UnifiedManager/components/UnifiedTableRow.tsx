'use client'

import { ChevronDown, ChevronUp, Sparkles, StickyNote } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TableCell, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { formatLocalDate } from '@/utils/dateUtils'
import { formatEUR } from '@/components/Payments/utils'
import { BUCKET_LABELS, ORDER_STATUS_LABELS, normalizeOrderStatus, type BudgetBucket, type UnifiedRow } from '@/lib/unified/rows'

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'success' | 'warning' | 'info' | 'sent'

const ORDER_VARIANT: Record<string, BadgeVariant> = {
    pending: 'warning',
    sent: 'sent',
    approved: 'success',
    rejected: 'destructive',
}

const BUCKET_VARIANT: Record<BudgetBucket, BadgeVariant> = {
    none: 'secondary',
    draft: 'secondary',
    pending: 'warning',
    sent: 'sent',
    relance_1: 'info',
    relance_2: 'info',
    relance_3: 'info',
    approved: 'success',
    rejected: 'destructive',
}

const EVENT_TYPES: Record<string, string> = {
    mariage: 'Boda',
    anniversaire: 'Cumpleaños',
    bapteme: 'Bautizo',
    'baptême': 'Bautizo',
    'fête privée': 'Fiesta privada',
    corporatif: 'Corporativo',
    autre: 'Otro',
}

interface Props {
    row: UnifiedRow
    expanded: boolean
    sameDay: { approved: number; sent: number }
    pendingProposals: number
    onToggle: () => void
    onOpenNotes: () => void
}

export function UnifiedTableRow({ row, expanded, sameDay, pendingProposals, onToggle, onOpenNotes }: Props) {
    const { order } = row
    const status = normalizeOrderStatus(order.status)
    const notes = order.internalNotes?.length || 0
    const pct = row.total > 0 ? Math.min(100, Math.round((row.paid / row.total) * 100)) : 0

    return (
        <TableRow className={cn('cursor-pointer hover:bg-muted/50', expanded && 'bg-muted/20')} onClick={onToggle}>
            <TableCell>
                <div className="font-medium">{row.name}</div>
                <div className="text-sm text-muted-foreground">{row.email}</div>
                {row.phone && <div className="text-xs text-muted-foreground">{row.phone}</div>}
            </TableCell>

            <TableCell>
                <div className="flex flex-wrap gap-1">
                    <Badge variant="outline" className="text-xs font-normal whitespace-nowrap">
                        📅 {formatLocalDate(order.contact.eventDate)}
                    </Badge>
                    {sameDay.approved > 0 && (
                        <Badge
                            className="text-xs font-normal whitespace-nowrap bg-emerald-600 hover:bg-emerald-600 text-white border-transparent"
                            title="Otros pedidos aprobados ese mismo día"
                        >
                            ✅ +{sameDay.approved}
                        </Badge>
                    )}
                    {sameDay.sent > 0 && (
                        <Badge variant="warning" className="text-xs font-normal whitespace-nowrap" title="Otros pedidos enviados sin confirmar ese día">
                            📤 +{sameDay.sent}
                        </Badge>
                    )}
                    <Badge variant="outline" className="text-xs font-normal whitespace-nowrap">
                        👥 {order.contact.guestCount} pax
                    </Badge>
                    {order.contact.eventType && (
                        <Badge variant="outline" className="text-xs font-normal whitespace-nowrap">
                            {EVENT_TYPES[order.contact.eventType.toLowerCase()] || order.contact.eventType}
                        </Badge>
                    )}
                </div>
            </TableCell>

            <TableCell className="text-center">
                <Badge variant={ORDER_VARIANT[status] || 'secondary'}>{ORDER_STATUS_LABELS[status] || status}</Badge>
            </TableCell>

            <TableCell>
                <div className="flex flex-col items-start gap-1">
                    <Badge variant={BUCKET_VARIANT[row.bucket]} className="whitespace-nowrap">
                        {BUCKET_LABELS[row.bucket]}
                    </Badge>
                    {row.budget && (
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                            v{row.budget.version ?? 1}
                            {row.budgetCount > 1 && ` · ${row.budgetCount} versiones`}
                        </span>
                    )}
                </div>
            </TableCell>

            <TableCell className="min-w-[160px]">
                {row.total > 0 && <div className="text-right font-semibold whitespace-nowrap">{formatEUR(row.total)}</div>}
                {row.paymentState !== 'na' && (
                    <div className="mt-1 space-y-0.5">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-emerald-500' : 'bg-primary')} style={{ width: `${pct}%` }} />
                        </div>
                        <div className="text-right text-[11px] text-muted-foreground whitespace-nowrap">
                            {row.paymentState === 'completed' ? 'Cobrado' : `Cobrado ${formatEUR(row.paid)}`}
                        </div>
                    </div>
                )}
            </TableCell>

            <TableCell className="text-right pr-4" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-end gap-1">
                    {pendingProposals > 0 && (
                        <Button
                            variant="ghost"
                            size="icon"
                            className="relative h-8 w-8 text-violet-600"
                            onClick={onToggle}
                            title={`Claude propone ${pendingProposals} cambio(s)`}
                        >
                            <Sparkles className="h-4 w-4" />
                            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-violet-600 text-[10px] font-bold text-white">
                                {pendingProposals}
                            </span>
                        </Button>
                    )}
                    <Button
                        variant="ghost"
                        size="icon"
                        className={cn('relative h-8 w-8', notes > 0 && 'text-amber-600')}
                        onClick={onOpenNotes}
                        title={notes ? `${notes} nota(s)` : 'Notas'}
                    >
                        <StickyNote className="h-4 w-4" />
                        {notes > 0 && (
                            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-white">
                                {notes}
                            </span>
                        )}
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onToggle} aria-label={expanded ? 'Contraer' : 'Expandir'}>
                        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                </div>
            </TableCell>
        </TableRow>
    )
}
