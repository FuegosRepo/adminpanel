'use client'

import { Sparkles, Check, X, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useChangeProposals } from '@/hooks/useChangeProposals'

/**
 * Cambios que propuso Claude a partir de mails, para este evento. Nada se
 * aplica hasta que alguien acepta acá.
 */
export function ProposalsBanner({ orderId }: { orderId: string }) {
    const { forOrder, accept, reject, busy } = useChangeProposals()
    const proposals = forOrder(orderId)
    if (proposals.length === 0) return null

    return (
        <div className="rounded-lg border border-violet-200 bg-violet-50 dark:bg-violet-950/30 dark:border-violet-900 p-3 space-y-2">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-violet-900 dark:text-violet-200">
                <Sparkles className="h-4 w-4" />
                Claude propone {proposals.length === 1 ? 'un cambio' : `${proposals.length} cambios`} a partir de mails
            </p>
            {proposals.map((p) => (
                <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md bg-background/80 px-3 py-2 text-sm"
                >
                    <div className="min-w-0 space-y-0.5">
                        <p>
                            <span className="font-medium">{p.fieldLabel}:</span>{' '}
                            <span className="text-muted-foreground line-through">{p.currentValue || '—'}</span>
                            {' → '}
                            <span className="font-semibold">{p.proposedValue}</span>
                        </p>
                        {p.sourceQuote && (
                            <p className="text-xs italic text-muted-foreground truncate" title={p.sourceQuote}>
                                «{p.sourceQuote}»
                            </p>
                        )}
                        {p.sourceLink && (
                            <a
                                href={p.sourceLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-violet-700 hover:underline"
                            >
                                <ExternalLink className="h-3 w-3" /> Ver el mail
                            </a>
                        )}
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => reject(p)}>
                            <X className="h-3.5 w-3.5 mr-1" /> Rechazar
                        </Button>
                        <Button size="sm" disabled={busy} onClick={() => accept(p)}>
                            <Check className="h-3.5 w-3.5 mr-1" /> Aceptar
                        </Button>
                    </div>
                </div>
            ))}
        </div>
    )
}
