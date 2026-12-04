/**
 * Qué presupuesto manda para cobrar un pedido, y su total TTC.
 *
 * Un pedido puede tener varios presupuestos (versiones). Se usa el aprobado
 * de versión más alta; si no hay ninguno aprobado, el de versión más alta.
 *
 * Sin dependencias de servidor: lo usan la pantalla de cobros (navegador) y
 * las rutas de cobro (servidor), para que los dos calculen igual.
 */

export interface BudgetSummaryRow {
	status?: string | null;
	version?: number | null;
	pdf_url?: string | null;
	/** `budget_data->totals`, pedido así en el select para no traer el JSON entero. */
	totals?: { totalTTC?: number | string | null } | null;
}

export interface BudgetSummary {
	totalTTC: number | null;
	pdfUrl: string | null;
}

/** Columnas a pedir para armar el resumen (embebido en catering_orders o directo en budgets). */
export const BUDGET_SUMMARY_SELECT = "status, version, pdf_url, totals:budget_data->totals";

function isApproved(status: string | null | undefined): boolean {
	return (status || "").toLowerCase() === "approved";
}

export function pickBudget<T extends BudgetSummaryRow>(budgets: T[] | null | undefined): T | null {
	if (!budgets || budgets.length === 0) return null;
	const byVersionDesc = [...budgets].sort((a, b) => (b.version ?? 0) - (a.version ?? 0));
	return byVersionDesc.find((b) => isApproved(b.status)) ?? byVersionDesc[0];
}

export function summarizeBudgets(budgets: BudgetSummaryRow[] | null | undefined): BudgetSummary {
	const budget = pickBudget(budgets);
	if (!budget) return { totalTTC: null, pdfUrl: null };

	const raw = budget.totals?.totalTTC;
	const total = typeof raw === "string" ? Number(raw) : raw;
	return {
		totalTTC: typeof total === "number" && Number.isFinite(total) && total > 0 ? total : null,
		pdfUrl: budget.pdf_url || null,
	};
}

/**
 * Total a cobrar: el del presupuesto que manda; si no hay, el que ya tenía
 * guardado el pedido; si tampoco, el estimado del formulario.
 */
export function resolveOrderTotal(params: {
	budgetTotalTTC?: number | null;
	paymentTotal?: number | null;
	estimatedPrice?: number | null;
}): number {
	return params.budgetTotalTTC || params.paymentTotal || params.estimatedPrice || 0;
}
