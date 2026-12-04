'use client'

import { ClipboardList } from 'lucide-react'
import { MiseEnPlaceManager } from '@/components/MiseEnPlace/MiseEnPlaceManager'

/**
 * Organización semanal / mise en place (asistente de operaciones, distinto
 * del de compras). Eventos: pedidos aprobados reales de la semana elegida.
 * La ruta se renombra en el lanzamiento (Etapa 7 del plan).
 */
export default function OrganizacionPreviewPage() {
    return (
        <div className="w-full max-w-[1200px] mx-auto p-4 md:p-6 space-y-4">
            <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" />
                <h1 className="text-lg font-semibold">Organización semanal · Mise en place</h1>
            </div>

            <MiseEnPlaceManager />
        </div>
    )
}
