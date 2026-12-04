'use client'

import { X } from 'lucide-react'
import { Card } from '@/components/ui/card'

export interface ContextItem {
    id: string
    icon?: string
    label: string
    sublabel?: string
}

interface ContextChipsProps {
    items: ContextItem[]
    onRemove: (id: string) => void
}

/**
 * Muestra qué pedidos está mirando el chat.
 *
 * Antes mostraba una cantidad de "hilos de Gmail" inventada por pedido; se
 * sacó: los mails los lee Claude con su propio conector y deja lo relevante
 * como notas en el pedido.
 */
export function ContextChips({ items, onRemove }: ContextChipsProps) {
    if (items.length === 0) {
        return (
            <p className="text-sm text-muted-foreground italic">
                Sin eventos seleccionados. Elegí uno o más pedidos de la lista para empezar.
            </p>
        )
    }

    return (
        <div className="space-y-2">
            <span className="text-xs font-medium text-muted-foreground">
                Contexto ({items.length}):
            </span>
            <div className="grid sm:grid-cols-2 gap-2">
                {items.map((item) => (
                    <Card key={item.id} className="p-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                                {item.icon && <span className="mr-1">{item.icon}</span>}
                                {item.label}
                            </p>
                            {item.sublabel && (
                                <p className="text-xs text-muted-foreground truncate">{item.sublabel}</p>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => onRemove(item.id)}
                            className="rounded-full hover:bg-muted-foreground/20 p-1 shrink-0"
                            aria-label={`Quitar ${item.label} del contexto`}
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </Card>
                ))}
            </div>
        </div>
    )
}
