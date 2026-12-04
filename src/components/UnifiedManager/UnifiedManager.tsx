'use client'

import { Fragment, useMemo, useState } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import ConfirmationModal from '@/components/common/ConfirmationModal'
import { BudgetEditor } from '@/components/BudgetEditor'
import ExternalBudgetsList from '@/components/ExternalBudgets/ExternalBudgetsList'
import EmailModal from '@/components/EmailModal/EmailModal'
import OrderDetails from '@/components/OrderDetails/OrderDetails'
import InternalNoteModal from '@/components/InternalNoteModal/InternalNoteModal'
import { PaymentDialogs } from '@/components/Payments/PaymentDialogs'
import { usePaymentActions } from '@/components/Payments/hooks/usePaymentActions'
import { buildRowModel, formatEUR } from '@/components/Payments/utils'
import { useOrderMutations } from '@/hooks/useOrderMutations'
import { useChangeProposals } from '@/hooks/useChangeProposals'
import { useSameDayCounts } from '@/hooks/useSameDayCounts'
import { filterRows, normalizeOrderStatus, summarize, type UnifiedRow } from '@/lib/unified/rows'
import { useListParams } from './hooks/useListParams'
import { useUnifiedRows } from './hooks/useUnifiedRows'
import { useRowActions } from './hooks/useRowActions'
import { UnifiedFilterBar } from './components/UnifiedFilterBar'
import { UnifiedTableRow } from './components/UnifiedTableRow'
import { UnifiedExpandedRow } from './components/UnifiedExpandedRow'

const PAGE_SIZE = 20

/**
 * Pestaña Gestión: cada fila es un evento con su presupuesto y su cobro.
 * Lista ⟷ editor de presupuesto a pantalla completa (con volver); Devis
 * Externos como subpestaña. Convive con Pedidos, Presupuestos y Cobros
 * hasta comparar que los números den igual.
 */
export function UnifiedManager() {
    const list = useListParams()
    const { rows, loading, fetching, error } = useUnifiedRows()
    const mutations = useOrderMutations()
    const actions = useRowActions()
    const proposals = useChangeProposals()

    const [expandedId, setExpandedId] = useState<string | null>(null)
    const payments = usePaymentActions(setExpandedId)
    const [notesFor, setNotesFor] = useState<UnifiedRow | null>(null)
    const [emailFor, setEmailFor] = useState<UnifiedRow | null>(null)
    const [detailsFor, setDetailsFor] = useState<UnifiedRow | null>(null)
    const [confirm, setConfirm] = useState<{ kind: 'relance' | 'delete'; row: UnifiedRow } | null>(null)

    const filtered = useMemo(() => filterRows(rows, list.filters), [rows, list.filters])
    const totals = useMemo(() => summarize(filtered), [filtered])
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
    const page = Math.min(list.page, totalPages)
    const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

    // Pedidos aprobados/enviados el mismo día, sin contar el de la fila.
    const sameDayCounts = useSameDayCounts(pageRows.map((r) => r.order.contact.eventDate))
    const sameDayFor = (row: UnifiedRow) => {
        const c = sameDayCounts[row.order.contact.eventDate] || { approved: 0, sent: 0 }
        const status = normalizeOrderStatus(row.order.status)
        return {
            approved: status === 'approved' ? Math.max(0, c.approved - 1) : c.approved,
            sent: status === 'sent' ? Math.max(0, c.sent - 1) : c.sent,
        }
    }

    // Las notas se leen de la fila actualizada (después de agregar una, la lista se refresca).
    const notesRow = notesFor ? rows.find((r) => r.order.id === notesFor.order.id) ?? notesFor : null

    if (list.editing) {
        return (
            <div className="space-y-4">
                <Button variant="ghost" onClick={list.closeEditor} className="gap-2">
                    <ArrowLeft className="h-4 w-4" /> Volver a Gestión
                </Button>
                <BudgetEditor budgetId={list.editing} onBudgetDeleted={list.closeEditor} />
            </div>
        )
    }

    return (
        <Tabs value={list.tab} onValueChange={(v) => list.setTab(v as 'eventos' | 'externos')} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <TabsList>
                    <TabsTrigger value="eventos" className="gap-2">
                        Eventos <Badge variant="secondary" className="text-[11px]">{rows.length}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="externos">Devis Externos</TabsTrigger>
                </TabsList>
                {fetching && !loading && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Loader2 className="h-3 w-3 animate-spin" /> Actualizando...
                    </span>
                )}
            </div>

            <TabsContent value="eventos" className="space-y-4">
                {loading ? (
                    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" /> Cargando eventos...
                    </div>
                ) : error ? (
                    <div className="rounded-lg border border-destructive/40 p-6 text-sm text-destructive">
                        No se pudieron cargar los eventos: {(error as Error).message}
                    </div>
                ) : (
                    <>
                        <UnifiedFilterBar
                            rows={rows}
                            filters={list.filters}
                            resultsCount={filtered.length}
                            setFilter={list.setFilter}
                            clearFilters={list.clearFilters}
                        />

                        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                            {[
                                { label: 'Eventos', value: String(totals.events) },
                                { label: 'Total aprobado', value: formatEUR(totals.approvedTotal) },
                                { label: 'Cobrado', value: formatEUR(totals.paid) },
                                { label: 'Pendiente de cobro', value: formatEUR(totals.pending) },
                            ].map((c) => (
                                <div key={c.label} className="rounded-lg border bg-card px-3 py-2">
                                    <p className="text-[11px] text-muted-foreground">{c.label}</p>
                                    <p className="text-base font-semibold">{c.value}</p>
                                </div>
                            ))}
                        </div>

                        {pageRows.length === 0 ? (
                            <div className="rounded-md border bg-card py-16 text-center text-sm text-muted-foreground">
                                No hay eventos con estos filtros.
                            </div>
                        ) : (
                            <div className="overflow-x-auto rounded-md border bg-card">
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-muted/50">
                                            <TableHead>Cliente</TableHead>
                                            <TableHead>Evento</TableHead>
                                            <TableHead className="text-center">Pedido</TableHead>
                                            <TableHead>Presupuesto</TableHead>
                                            <TableHead className="text-right">Total y cobro</TableHead>
                                            <TableHead className="pr-4 text-right">Acciones</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {pageRows.map((row) => {
                                            const id = row.order.id
                                            const expanded = expandedId === id
                                            const paymentRow =
                                                row.paymentState !== 'na' ? buildRowModel(row.order, payments.localLinks[id]) : null
                                            return (
                                                <Fragment key={id}>
                                                    <UnifiedTableRow
                                                        row={row}
                                                        expanded={expanded}
                                                        sameDay={sameDayFor(row)}
                                                        pendingProposals={proposals.forOrder(id).length}
                                                        onToggle={() => setExpandedId(expanded ? null : id)}
                                                        onOpenNotes={() => setNotesFor(row)}
                                                    />
                                                    {expanded && (
                                                        <UnifiedExpandedRow
                                                            row={row}
                                                            paymentRow={paymentRow}
                                                            busy={actions.busy}
                                                            onStatusChange={mutations.handleStatusChange}
                                                            onUpdatePaymentMethod={mutations.handleUpdatePaymentMethod}
                                                            isUpdatingPaymentMethod={mutations.isUpdatingPaymentMethod}
                                                            onViewDetails={() => setDetailsFor(row)}
                                                            onRelance={() => setConfirm({ kind: 'relance', row })}
                                                            onEmail={() => setEmailFor(row)}
                                                            onDelete={() => setConfirm({ kind: 'delete', row })}
                                                            onEditBudget={list.openEditor}
                                                            onMarkAsSent={actions.markAsSent}
                                                            onGenerateBudget={() => actions.generateBudget(id)}
                                                            onSendDeposit={(r) => payments.openLinkDialog(r, 'deposit')}
                                                            onSendBalance={(r) => payments.openLinkDialog(r, 'balance')}
                                                            onManualPayment={payments.openManualDialog}
                                                        />
                                                    )}
                                                </Fragment>
                                            )
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        )}

                        {totalPages > 1 && (
                            <div className="flex items-center justify-center gap-4 pb-4">
                                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => list.setPage(page - 1)}>
                                    Anterior
                                </Button>
                                <span className="text-sm text-muted-foreground">
                                    Página {page} de {totalPages}
                                </span>
                                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => list.setPage(page + 1)}>
                                    Siguiente
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </TabsContent>

            <TabsContent value="externos">
                <ExternalBudgetsList />
            </TabsContent>

            <PaymentDialogs actions={payments} />

            {notesRow && (
                <InternalNoteModal
                    isOpen
                    orderName={notesRow.name}
                    notes={notesRow.order.internalNotes || []}
                    onClose={() => setNotesFor(null)}
                    onAddNote={(note) => mutations.handleAddInternalNote(notesRow.order.id, note)}
                    onDeleteNote={(i) => mutations.handleDeleteInternalNote(notesRow.order.id, i)}
                    isAdding={mutations.isAddingNote}
                    isDeleting={mutations.isDeletingNote}
                />
            )}

            {emailFor && (
                <EmailModal
                    isOpen
                    order={emailFor.order}
                    onClose={() => setEmailFor(null)}
                    onSend={async (payload) => {
                        if (await actions.sendEmail(payload)) setEmailFor(null)
                    }}
                />
            )}

            {detailsFor && <OrderDetails isOpen order={detailsFor.order} onClose={() => setDetailsFor(null)} />}

            <ConfirmationModal
                isOpen={confirm?.kind === 'relance'}
                onClose={() => setConfirm(null)}
                onConfirm={() => {
                    if (confirm) actions.relance(confirm.row.order.id)
                    setConfirm(null)
                }}
                title="Confirmar relance"
                message={confirm ? `¿Enviar el email de relance a ${confirm.row.name} (${confirm.row.email})?` : ''}
                confirmLabel="Sí, enviar"
                variant="warning"
            />
            <ConfirmationModal
                isOpen={confirm?.kind === 'delete'}
                onClose={() => setConfirm(null)}
                onConfirm={() => {
                    if (confirm) actions.deleteOrder(confirm.row.order.id)
                    setConfirm(null)
                    setExpandedId(null)
                }}
                title="¿Eliminar pedido?"
                message="Se borran el pedido y todos sus presupuestos. Esta acción es permanente."
                confirmLabel="Eliminar"
                variant="danger"
            />
        </Tabs>
    )
}
