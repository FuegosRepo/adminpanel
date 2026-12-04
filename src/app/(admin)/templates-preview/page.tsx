'use client'

import { Mail } from 'lucide-react'
import { EmailTemplatesManager } from '@/components/EmailTemplates/EmailTemplatesManager'

/**
 * Plantillas de email: predefinidas (código) y personalizadas (tabla
 * email_templates). Las usan el modal de envío, "Relanzar" y el relance
 * masivo. La ruta se renombra en el lanzamiento (Etapa 7 del plan).
 */
export default function TemplatesPage() {
    return (
        <div className="w-full max-w-[1100px] mx-auto p-4 md:p-6 space-y-4">
            <div className="flex items-center gap-2">
                <Mail className="h-5 w-5 text-primary" />
                <h1 className="text-lg font-semibold">Plantillas</h1>
            </div>

            <EmailTemplatesManager />
        </div>
    )
}
