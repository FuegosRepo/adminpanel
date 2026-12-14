import { MessageCircle } from 'lucide-react'
import { AssistantChat } from '@/components/Assistant/AssistantChat'
import { assistantModel } from '@/lib/assistant/chat'

/**
 * Asistente: chat con Claude dentro del panel. Usa las mismas funciones que
 * el conector de Claude. Lee solo si la clave está configurada, nunca su valor.
 */
export const dynamic = 'force-dynamic'

export default function AsistentePage() {
    return (
        <div className="w-full max-w-[900px] mx-auto p-4 md:p-6 space-y-3">
            <div className="flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-primary" />
                <h1 className="text-lg font-semibold">Asistente</h1>
            </div>
            <AssistantChat configured={!!process.env.ANTHROPIC_API_KEY} model={assistantModel()} />
        </div>
    )
}
