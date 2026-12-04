import { supabase } from '@/lib/supabaseClient'
import { BUDGET_SUMMARY_SELECT } from '@/lib/payments/budgetTotal'
import { buildUnifiedRow, type UnifiedBudget, type UnifiedRow } from '@/lib/unified/rows'
import { mapRowToOrder } from './ordersService'

/**
 * Todos los eventos con su presupuesto, para la pestaña Gestión.
 *
 * Primera versión sin cambios en la base: trae los pedidos de a 1000 (el
 * máximo que devuelve Supabase por consulta) con un resumen liviano de sus
 * presupuestos, y filtra en el navegador. Cuando se aplique la vista
 * `v_orders_unified` (plan, Etapa 5), solo cambia esta función.
 */
const PAGE = 1000

const SELECT = `*, budgets(id, relance_count, created_at, updated_at, client:budget_data->clientInfo, ${BUDGET_SUMMARY_SELECT})`

export async function fetchUnifiedRows(): Promise<UnifiedRow[]> {
    const rows: UnifiedRow[] = []
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
            .from('catering_orders')
            .select(SELECT)
            .order('created_at', { ascending: false })
            .range(from, from + PAGE - 1)
        if (error) throw error
        for (const raw of data || []) {
            rows.push(buildUnifiedRow(mapRowToOrder(raw), (raw as { budgets?: UnifiedBudget[] }).budgets))
        }
        if (!data || data.length < PAGE) break
    }
    return rows
}
