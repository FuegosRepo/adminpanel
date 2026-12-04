import type { SupabaseClient } from '@supabase/supabase-js'
import type { Actor } from './functions'

/**
 * Registro de cada escritura del conector en agent_actions. Si el registro
 * falla, la acción ya ocurrió: se informa en los logs del servidor pero no se
 * revierte la nota o la propuesta.
 */
export async function logAgentAction(
    db: SupabaseClient,
    actor: Actor,
    tool: string,
    orderId: string | null,
    payload: Record<string, unknown>
): Promise<void> {
    const { error } = await db.from('agent_actions').insert({ actor: actor.id, tool, order_id: orderId, payload })
    if (error) console.error(`[conector] no se pudo registrar ${tool} en agent_actions:`, error.message)
}
