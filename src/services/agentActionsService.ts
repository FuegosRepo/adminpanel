import { supabase } from '@/lib/supabaseClient'

/** Registro de lo que hizo el conector de Claude (tabla agent_actions). */

export interface AgentAction {
    id: string
    createdAt: string
    actor: string
    tool: string
    orderId: string | null
    orderName: string | null
    payload: Record<string, unknown> | null
}

interface ActionRow {
    id: string
    created_at: string
    actor: string
    tool: string
    order_id: string | null
    payload: Record<string, unknown> | null
    catering_orders?: { name: string | null } | null
}

/**
 * Últimas acciones. `tableMissing` = la migración del conector todavía no se
 * aplicó (la pantalla lo muestra como paso pendiente, no como error).
 */
export async function fetchRecentAgentActions(limit = 30): Promise<{ actions: AgentAction[]; tableMissing: boolean }> {
    const { data, error } = await supabase
        .from('agent_actions')
        .select('id, created_at, actor, tool, order_id, payload, catering_orders(name)')
        .order('created_at', { ascending: false })
        .limit(limit)
    if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') return { actions: [], tableMissing: true }
        throw error
    }
    return {
        tableMissing: false,
        actions: (data as unknown as ActionRow[]).map((r) => ({
            id: r.id,
            createdAt: r.created_at,
            actor: r.actor,
            tool: r.tool,
            orderId: r.order_id,
            orderName: r.catering_orders?.name ?? null,
            payload: r.payload,
        })),
    }
}
