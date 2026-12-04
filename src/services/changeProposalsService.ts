import { supabase } from '@/lib/supabaseClient'
import { PROPOSAL_FIELDS, isProposalField, normalizeProposedValue } from '@/lib/agentApi/validation'

/**
 * Propuestas de cambio que deja el conector de Claude (tabla change_proposals).
 * Se aplican solo cuando alguien las acepta acá.
 */

export interface ChangeProposal {
    id: string
    orderId: string
    orderName: string | null
    orderDate: string | null
    field: string
    fieldLabel: string
    currentValue: string | null
    proposedValue: string
    sourceQuote: string | null
    sourceLink: string | null
    createdAt: string
}

interface ProposalRow {
    id: string
    order_id: string
    field: string
    current_value: string | null
    proposed_value: string
    source_quote: string | null
    source_link: string | null
    created_at: string
    catering_orders?: { name: string | null; event_date: string | null } | null
}

/** Todas las pendientes (son pocas). Si la tabla no existe todavía, lista vacía. */
export async function fetchPendingProposals(): Promise<ChangeProposal[]> {
    const { data, error } = await supabase
        .from('change_proposals')
        .select('id, order_id, field, current_value, proposed_value, source_quote, source_link, created_at, catering_orders(name, event_date)')
        .eq('status', 'pending')
        .order('created_at', { ascending: true })
    if (error) {
        // Migración sin aplicar: no hay propuestas que mostrar.
        if (error.code === '42P01' || error.code === 'PGRST205') return []
        throw error
    }
    return (data as unknown as ProposalRow[]).map((r) => ({
        id: r.id,
        orderId: r.order_id,
        orderName: r.catering_orders?.name ?? null,
        orderDate: r.catering_orders?.event_date ?? null,
        field: r.field,
        fieldLabel: isProposalField(r.field) ? PROPOSAL_FIELDS[r.field].label : r.field,
        currentValue: r.current_value,
        proposedValue: r.proposed_value,
        sourceQuote: r.source_quote,
        sourceLink: r.source_link,
        createdAt: r.created_at,
    }))
}

async function markResolved(id: string, status: 'accepted' | 'rejected') {
    const {
        data: { user },
    } = await supabase.auth.getUser()
    const { error } = await supabase
        .from('change_proposals')
        .update({ status, resolved_at: new Date().toISOString(), resolved_by: user?.id ?? null })
        .eq('id', id)
        .eq('status', 'pending')
    if (error) throw error
}

/** Aplica el cambio al pedido y marca la propuesta como aceptada. */
export async function acceptProposal(proposal: ChangeProposal): Promise<void> {
    if (!isProposalField(proposal.field)) throw new Error(`Campo no permitido: ${proposal.field}`)
    const normalized = normalizeProposedValue(proposal.field, proposal.proposedValue)
    if (!normalized.ok) throw new Error(normalized.error)

    const column = PROPOSAL_FIELDS[proposal.field].column
    const { error } = await supabase
        .from('catering_orders')
        .update({ [column]: normalized.value, updated_at: new Date().toISOString() })
        .eq('id', proposal.orderId)
    if (error) throw error

    await markResolved(proposal.id, 'accepted')
}

export async function rejectProposal(proposal: ChangeProposal): Promise<void> {
    await markResolved(proposal.id, 'rejected')
}
