import { Suspense } from 'react'
import { LayoutList } from 'lucide-react'
import { UnifiedManager } from '@/components/UnifiedManager/UnifiedManager'

/**
 * Gestión: pedidos, presupuestos y cobros en una sola pestaña (Etapa 5).
 * Suspense porque la lista lee los filtros de la URL.
 */
export default function GestionPage() {
    return (
        <div className="w-full space-y-4 p-4 md:p-6">
            <div className="flex items-center gap-2">
                <LayoutList className="h-5 w-5 text-primary" />
                <h1 className="text-lg font-semibold">Gestión</h1>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                    Nueva · en prueba junto a Pedidos, Presupuestos y Cobros
                </span>
            </div>
            <Suspense fallback={<p className="text-sm text-muted-foreground">Cargando...</p>}>
                <UnifiedManager />
            </Suspense>
        </div>
    )
}
