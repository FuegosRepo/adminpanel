import { describe, expect, it } from "vitest";
import { pickBudget, summarizeBudgets, resolveOrderTotal } from "./budgetTotal";
import { computePaymentState, resolveAmount } from "./sync";
import { buildRowModel } from "@/components/Payments/utils";
import type { CateringOrder, PaymentInfo } from "@/types";

describe("pickBudget / summarizeBudgets", () => {
	it("usa el aprobado de versión más alta aunque haya una versión posterior sin aprobar", () => {
		const budgets = [
			{ status: "approved", version: 1, totals: { totalTTC: 1000 } },
			{ status: "approved", version: 2, totals: { totalTTC: 1200 } },
			{ status: "draft", version: 3, totals: { totalTTC: 1500 } },
		];
		expect(pickBudget(budgets)?.version).toBe(2);
		expect(summarizeBudgets(budgets).totalTTC).toBe(1200);
	});

	it("sin aprobados, usa la versión más alta", () => {
		const budgets = [
			{ status: "sent", version: 1, totals: { totalTTC: 1000 } },
			{ status: "pending_review", version: 2, totals: { totalTTC: 1100 } },
		];
		expect(summarizeBudgets(budgets).totalTTC).toBe(1100);
	});

	it("reconoce APPROVED en mayúsculas", () => {
		const budgets = [
			{ status: "APPROVED", version: 1, totals: { totalTTC: 900 } },
			{ status: "draft", version: 2, totals: { totalTTC: 950 } },
		];
		expect(summarizeBudgets(budgets).totalTTC).toBe(900);
	});

	it("total vacío, cero o inválido no cuenta", () => {
		expect(summarizeBudgets([{ status: "approved", version: 1, totals: { totalTTC: 0 } }]).totalTTC).toBeNull();
		expect(summarizeBudgets([{ status: "approved", version: 1, totals: null }]).totalTTC).toBeNull();
		expect(summarizeBudgets([]).totalTTC).toBeNull();
		expect(summarizeBudgets(undefined).totalTTC).toBeNull();
	});

	it("acepta el total como texto", () => {
		expect(summarizeBudgets([{ status: "approved", version: 1, totals: { totalTTC: "2548.89" } }]).totalTTC).toBe(
			2548.89,
		);
	});

	it("devuelve el link del PDF del presupuesto elegido", () => {
		const s = summarizeBudgets([{ status: "approved", version: 1, pdf_url: "https://x/devis.pdf" }]);
		expect(s.pdfUrl).toBe("https://x/devis.pdf");
	});
});

describe("resolveOrderTotal", () => {
	it("prioriza presupuesto, después total guardado, después estimado", () => {
		expect(resolveOrderTotal({ budgetTotalTTC: 1200, paymentTotal: 1000, estimatedPrice: 800 })).toBe(1200);
		expect(resolveOrderTotal({ paymentTotal: 1000, estimatedPrice: 800 })).toBe(1000);
		expect(resolveOrderTotal({ estimatedPrice: 800 })).toBe(800);
		expect(resolveOrderTotal({})).toBe(0);
	});
});

const payment = (amounts: number[], totalAmount = 1000): PaymentInfo => ({
	totalAmount,
	paidAmount: amounts.reduce((a, b) => a + b, 0),
	pendingAmount: 0,
	paymentStatus: "partial",
	paymentHistory: amounts.map((amount, i) => ({ id: String(i), amount, date: "2026-12-01", method: "transfer" })),
});

describe("computePaymentState", () => {
	it("el total sale del presupuesto aprobado, no del estimado", () => {
		const state = computePaymentState(
			{ id: "o1", payment: null, estimated_price: 800 },
			{ totalTTC: 1200, pdfUrl: null },
		);
		expect(state).toEqual({ total: 1200, paid: 0, pending: 1200 });
	});

	it("si el presupuesto cambió después del primer cobro, el pendiente usa el total nuevo", () => {
		const state = computePaymentState(
			{ id: "o1", payment: payment([300], 1000), estimated_price: 800 },
			{ totalTTC: 1200, pdfUrl: null },
		);
		expect(state).toEqual({ total: 1200, paid: 300, pending: 900 });
	});

	it("lo cobrado es la suma del historial", () => {
		const p = { ...payment([300, 200], 1000), paidAmount: 999 };
		expect(computePaymentState({ id: "o1", payment: p, estimated_price: null }).paid).toBe(500);
	});
});

describe("resolveAmount", () => {
	const state = { total: 1000, paid: 0, pending: 1000 };

	it("adelanto por defecto: 30% del total", () => {
		expect(resolveAmount("deposit", state)).toBe(300);
	});

	it("respeta el monto ajustado en el diálogo", () => {
		expect(resolveAmount("deposit", state, 400)).toBe(400);
		expect(resolveAmount("balance", { total: 1000, paid: 300, pending: 700 }, 350)).toBe(350);
	});

	it("saldo por defecto: todo lo pendiente", () => {
		expect(resolveAmount("balance", { total: 1000, paid: 300, pending: 700 })).toBe(700);
	});

	it("rechaza montos por encima de lo pendiente", () => {
		expect(resolveAmount("deposit", { total: 1000, paid: 900, pending: 100 }, 300)).toBeNull();
		expect(resolveAmount("custom", state, 1500)).toBeNull();
	});

	it("rechaza un cobro libre sin monto", () => {
		expect(resolveAmount("custom", state)).toBeNull();
		expect(resolveAmount("custom", state, -5)).toBeNull();
	});
});

const order = (over: Partial<CateringOrder> = {}): CateringOrder =>
	({
		id: "abc123",
		contact: { name: "Cliente", email: "c@example.com", phone: "", eventDate: "2027-05-28", eventType: "anniversaire", address: "", guestCount: 30 },
		menu: { type: "diner" },
		entrees: [],
		viandes: [],
		dessert: null,
		extras: { wines: false, equipment: [], decoration: false, specialRequest: "" },
		status: "approved",
		createdAt: "2026-11-01",
		updatedAt: "2026-11-01",
		...over,
	}) as CateringOrder;

describe("buildRowModel (pantalla de cobros)", () => {
	it("un pedido sin cobros no muestra nada cobrado (antes se simulaban adelantos pagados)", () => {
		for (const id of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
			const row = buildRowModel(order({ id, estimatedPrice: 1000 }));
			expect(row.paid).toBe(0);
			expect(row.hasDepositPaid).toBe(false);
			expect(row.stripeLinks).toEqual([]);
			expect(row.state).toBe("pending");
		}
	});

	it("usa el total del presupuesto aprobado", () => {
		const row = buildRowModel(order({ estimatedPrice: 800, budgetTotalTTC: 1200 }));
		expect(row.total).toBe(1200);
		expect(row.pending).toBe(1200);
	});

	it("lo cobrado sale solo del historial guardado", () => {
		const row = buildRowModel(order({ budgetTotalTTC: 1000, payment: payment([300]) }));
		expect(row.paid).toBe(300);
		expect(row.pending).toBe(700);
		expect(row.state).toBe("partial");
		expect(row.hasDepositPaid).toBe(true);
	});

	it("un link enviado en esta sesión no cuenta como cobrado", () => {
		const row = buildRowModel(order({ budgetTotalTTC: 1000 }), [
			{ id: "l1", purpose: "deposit", amount: 300, status: "pending", createdAt: "2026-12-01" },
		]);
		expect(row.paid).toBe(0);
		expect(row.hasPendingLink).toBe(true);
	});
});
