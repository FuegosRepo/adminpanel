'use client'

import { Banknote, Eye, FileText, FolderOpen, Link2, Mail, MailCheck, Pencil, Send, Trash2, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { TableCell, TableRow } from '@/components/ui/table'
import { SameDayOrdersAlert } from '@/components/OrderDetails/SameDayOrdersAlert'
import { ProposalsBanner } from '@/components/OrderCard/ProposalsBanner'
import { ProductListResolver } from '@/components/admin/ProductListResolver'
import PaymentMethodSelector from '@/components/common/PaymentMethodSelector'
import { PaymentHistory } from '@/components/Payments/components/PaymentHistory'
import { formatEUR } from '@/components/Payments/utils'
import type { PaymentRowModel } from '@/components/Payments/types'
import type { CateringOrder, PaymentMethod } from '@/types'
import { normalizeOrderStatus, type UnifiedRow } from '@/lib/unified/rows'

interface Props {
    row: UnifiedRow
    paymentRow: PaymentRowModel | null
    busy: string | null
    onStatusChange: (orderId: string, status: CateringOrder['status']) => void
    onUpdatePaymentMethod: (orderId: string, method: PaymentMethod | null) => void
    isUpdatingPaymentMethod: boolean
    onViewDetails: () => void
    onRelance: () => void
    onEmail: () => void
    onDelete: () => void
    onEditBudget: (budgetId: string) => void
    onMarkAsSent: (budgetId: string) => void
    onGenerateBudget: () => void
    onSendDeposit: (row: PaymentRowModel) => void
    onSendBalance: (row: PaymentRowModel) => void
    onManualPayment: (row: PaymentRowModel) => void
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="space-y-3 rounded-lg border bg-background p-4">
            <h4 className="text-sm font-semibold">{title}</h4>
            {children}
        </div>
    )
}

const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—')

export function UnifiedExpandedRow(props: Props) {
    const { row, paymentRow, busy } = props
    const { order, budget } = row
    const status = normalizeOrderStatus(order.status)
    const budgetStatus = (budget?.status || '').toLowerCase()
    const canMarkSent = !!budget?.pdf_url && !['approved', 'sent', 'enviado'].includes(budgetStatus)

    return (
        <TableRow className="bg-muted/30 hover:bg-muted/30">
            <TableCell colSpan={6} className="border-b p-0">
                <div className="space-y-4 p-4 sm:p-6">
                    <SameDayOrdersAlert eventDate={order.contact.eventDate} excludeOrderId={order.id} />
                    <ProposalsBanner orderId={order.id} />
                    {order.driveFolderUrl && (
                        <a
                            href={order.driveFolderUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
                        >
                            <FolderOpen className="h-4 w-4" /> Carpeta del evento en Drive
                        </a>
                    )}

                    <div className="grid gap-4 lg:grid-cols-3">
                        {/* Pedido */}
                        <Section title="Pedido">
                            <div className="flex items-center gap-2">
                                <span className="text-sm text-muted-foreground">Estado:</span>
                                <select
                                    className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                                    value={status}
                                    onChange={(e) => props.onStatusChange(order.id, e.target.value as CateringOrder['status'])}
                                >
                                    <option value="pending">Pendiente</option>
                                    <option value="sent">Enviado</option>
                                    <option value="approved">Aprobado</option>
                                    <option value="rejected">Rechazado</option>
                                </select>
                            </div>
                            {status === 'approved' && (
                                <div className="flex items-center gap-2">
                                    <span className="text-sm text-muted-foreground">Medio de pago:</span>
                                    <PaymentMethodSelector
                                        orderId={order.id}
                                        currentMethod={order.paymentMethod ?? null}
                                        onUpdate={props.onUpdatePaymentMethod}
                                        isUpdating={props.isUpdatingPaymentMethod}
                                    />
                                </div>
                            )}
                            <div className="flex flex-wrap gap-2">
                                <Button size="sm" variant="outline" onClick={props.onViewDetails}>
                                    <Eye className="mr-1 h-4 w-4" /> Ver detalles
                                </Button>
                                <Button size="sm" variant="outline" onClick={props.onRelance} disabled={busy === `relance:${order.id}`}>
                                    <Mail className="mr-1 h-4 w-4" /> Relanzar
                                    {row.relanceCount > 0 && (
                                        <Badge variant="info" className="ml-1.5 px-1 py-0 text-[10px]">
                                            {row.relanceCount}x
                                        </Badge>
                                    )}
                                </Button>
                                <Button size="sm" variant="outline" onClick={props.onEmail}>
                                    <Send className="mr-1 h-4 w-4" /> Email
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
                                    onClick={props.onDelete}
                                >
                                    <Trash2 className="mr-1 h-4 w-4" /> Eliminar
                                </Button>
                            </div>
                        </Section>

                        {/* Presupuesto */}
                        <Section title="Presupuesto">
                            {budget ? (
                                <>
                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                        <span>Versión v{budget.version ?? 1}</span>
                                        <span>Creado {fmtDate(budget.created_at)}</span>
                                        {budget.updated_at && <span>Actualizado {fmtDate(budget.updated_at)}</span>}
                                    </div>
                                    {row.total > 0 && <p className="text-lg font-semibold">{formatEUR(row.total)} TTC</p>}
                                    <div className="flex flex-wrap gap-2">
                                        <Button size="sm" onClick={() => props.onEditBudget(budget.id)}>
                                            <Pencil className="mr-1 h-4 w-4" /> Ver y editar
                                        </Button>
                                        {budget.pdf_url && (
                                            <Button size="sm" variant="outline" asChild>
                                                <a href={budget.pdf_url} target="_blank" rel="noopener noreferrer">
                                                    <FileText className="mr-1 h-4 w-4" /> Ver PDF
                                                </a>
                                            </Button>
                                        )}
                                        {canMarkSent && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => props.onMarkAsSent(budget.id)}
                                                disabled={busy === `sent:${budget.id}`}
                                                title="Marcar como enviado sin mandar email"
                                            >
                                                <MailCheck className="mr-1 h-4 w-4" /> Marcar enviado
                                            </Button>
                                        )}
                                    </div>
                                </>
                            ) : (
                                <>
                                    <p className="text-sm text-muted-foreground">Este pedido todavía no tiene presupuesto.</p>
                                    <Button size="sm" onClick={props.onGenerateBudget} disabled={busy === `generate:${order.id}`}>
                                        <FileText className="mr-1 h-4 w-4" />
                                        {busy === `generate:${order.id}` ? 'Generando...' : 'Generar presupuesto'}
                                    </Button>
                                </>
                            )}
                        </Section>

                        {/* Cobro */}
                        <Section title="Cobro">
                            {paymentRow ? (
                                <>
                                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                                        <div>
                                            <p className="text-muted-foreground">Total</p>
                                            <p className="font-semibold">{formatEUR(paymentRow.total)}</p>
                                        </div>
                                        <div>
                                            <p className="text-muted-foreground">Cobrado</p>
                                            <p className="font-semibold text-emerald-700">{formatEUR(paymentRow.paid)}</p>
                                        </div>
                                        <div>
                                            <p className="text-muted-foreground">Pendiente</p>
                                            <p className="font-semibold">{formatEUR(paymentRow.pending)}</p>
                                        </div>
                                    </div>
                                    {paymentRow.pending > 0 && (
                                        <div className="flex flex-wrap gap-2">
                                            {!paymentRow.hasDepositPaid ? (
                                                <Button size="sm" variant="outline" onClick={() => props.onSendDeposit(paymentRow)}>
                                                    <Link2 className="mr-1 h-4 w-4" /> Link de adelanto
                                                </Button>
                                            ) : (
                                                <Button size="sm" variant="outline" onClick={() => props.onSendBalance(paymentRow)}>
                                                    <Wallet className="mr-1 h-4 w-4" /> Link de saldo
                                                </Button>
                                            )}
                                            <Button size="sm" variant="outline" onClick={() => props.onManualPayment(paymentRow)}>
                                                <Banknote className="mr-1 h-4 w-4" /> Cobro manual
                                            </Button>
                                        </div>
                                    )}
                                    <PaymentHistory row={paymentRow} />
                                </>
                            ) : (
                                <p className="text-sm text-muted-foreground">Se habilita cuando el pedido está aprobado.</p>
                            )}
                        </Section>
                    </div>

                    {/* Menú y pedidos especiales */}
                    <div className="grid gap-4 border-t pt-4 lg:grid-cols-2">
                        <div className="space-y-2">
                            <h4 className="text-sm font-semibold">Menú pedido en la web</h4>
                            {order.entrees.length > 0 && <ProductListResolver ids={order.entrees} category="entrees" />}
                            {order.viandes.length > 0 && <ProductListResolver ids={order.viandes} category="viandes" />}
                            {order.dessert && <ProductListResolver ids={order.dessert} category="desserts" />}
                            {!order.entrees.length && !order.viandes.length && !order.dessert && (
                                <p className="text-sm text-muted-foreground">Sin menú cargado desde la web.</p>
                            )}
                        </div>
                        <div className="space-y-3">
                            {order.extras?.specialRequest && (
                                <div>
                                    <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Petición especial</h4>
                                    <div className="rounded-r-md border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-sm italic dark:bg-amber-950/30">
                                        {order.extras.specialRequest}
                                    </div>
                                </div>
                            )}
                            {order.notes && (
                                <div>
                                    <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Notas del pedido</h4>
                                    <div className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">{order.notes}</div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </TableCell>
        </TableRow>
    )
}
