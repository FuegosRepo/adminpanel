import { Sparkles } from 'lucide-react'
import { ConnectorDashboard, type ConnectorSetup } from '@/components/ClaudeConnector/ConnectorDashboard'

/**
 * Conector de Claude: estado de la configuración, URL para cargar en Claude,
 * propuestas pendientes de todos los eventos y actividad del conector.
 *
 * Lee solo si cada variable está configurada (nunca su valor, salvo la URL
 * pública del conector). Dinámica: refleja las variables del servidor en
 * cada visita.
 */
export const dynamic = 'force-dynamic'

export default function ConectorClaudePage() {
    const setup: ConnectorSetup = {
        workosConfigured: !!process.env.WORKOS_AUTHKIT_DOMAIN && !!process.env.MCP_RESOURCE_URL,
        serviceKeyConfigured: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
        allowedUsers: (process.env.MCP_ALLOWED_SUBJECTS || '').split(',').filter((s) => s.trim()).length,
        resourceUrl: process.env.MCP_RESOURCE_URL || null,
    }

    return (
        <div className="w-full max-w-[1100px] mx-auto p-4 md:p-6 space-y-4">
            <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                <h1 className="text-lg font-semibold">Conector de Claude</h1>
            </div>
            <ConnectorDashboard setup={setup} />
        </div>
    )
}
