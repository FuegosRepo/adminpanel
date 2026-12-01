import { describe, expect, it } from "vitest";
import {
	eur,
	pct,
	isMariage,
	eventTypeLabel,
	devisTitle,
	runningHeader,
	visibleMaterialItems,
	dessertLabel,
	estimateFirstPageHeight,
	firstPageFits,
} from "./devisFormat";
import { pickDevisDesign } from "./selectDocument";
import type { BudgetData } from "../types/budget";

const NB = " ";

const client = (over: Partial<BudgetData["clientInfo"]> = {}): BudgetData["clientInfo"] => ({
	name: "Jean Dupont",
	email: "jean@example.com",
	phone: "+33 6 00 00 00 00",
	eventDate: "2027-05-28",
	eventType: "anniversaire",
	guestCount: 40,
	address: "Nice",
	menuType: "dejeuner",
	...over,
});

describe("eur", () => {
	it("formatea en francés con separador de miles", () => {
		expect(eur(2548.89)).toBe(`2${NB}548,89${NB}€`);
		expect(eur(1234567.5)).toBe(`1${NB}234${NB}567,50${NB}€`);
		expect(eur(60)).toBe(`60,00${NB}€`);
	});

	it("tolera valores vacíos o inválidos", () => {
		expect(eur(undefined)).toBe(`0,00${NB}€`);
		expect(eur(null)).toBe(`0,00${NB}€`);
		expect(eur(Number.NaN)).toBe(`0,00${NB}€`);
	});

	it("muestra el signo negativo", () => {
		expect(eur(-221.1)).toBe(`-221,10${NB}€`);
	});
});

describe("pct", () => {
	it("usa espacio no separable", () => {
		expect(pct(10)).toBe(`10${NB}%`);
	});
});

describe("isMariage", () => {
	it.each([
		"mariage",
		"Mariage",
		"MARIAGE",
		" mariage ",
		"Mariage civil",
		"casamiento",
		"Boda",
		"wedding",
	])("reconoce %s como casamiento", (value) => {
		expect(isMariage(value)).toBe(true);
	});

	it.each(["anniversaire", "Corporatif", "Baptême", "Fête Privée", "autre", "", null, undefined])(
		"no confunde %s con casamiento",
		(value) => {
			expect(isMariage(value)).toBe(false);
		},
	);
});

describe("pickDevisDesign", () => {
	it("casamientos siguen con el devis actual", () => {
		expect(pickDevisDesign({ clientInfo: client({ eventType: "mariage" }) } as BudgetData)).toBe(
			"mariage",
		);
	});

	it("el resto usa el diseño nuevo", () => {
		expect(pickDevisDesign({ clientInfo: client() } as BudgetData)).toBe("standard");
	});

	it("sin tipo de evento usa el diseño nuevo", () => {
		expect(pickDevisDesign({ clientInfo: client({ eventType: "" }) } as BudgetData)).toBe(
			"standard",
		);
	});
});

describe("eventTypeLabel", () => {
	it("traduce los valores del formulario", () => {
		expect(eventTypeLabel("bapteme")).toBe("Baptême");
		expect(eventTypeLabel("Fête Privée")).toBe("Fête privée");
		expect(eventTypeLabel("corporatif")).toBe("Corporatif");
	});

	it("deja tal cual un valor desconocido, con mayúscula inicial", () => {
		expect(eventTypeLabel("séminaire")).toBe("Séminaire");
	});
});

describe("títulos", () => {
	it("arma el título con tipo y nombre", () => {
		expect(devisTitle(client())).toBe("DEVIS · ANNIVERSAIRE – JEAN DUPONT");
	});

	it("omite el tipo cuando es Autre o falta", () => {
		expect(devisTitle(client({ eventType: "autre" }))).toBe("DEVIS – JEAN DUPONT");
		expect(devisTitle(client({ eventType: "" }))).toBe("DEVIS – JEAN DUPONT");
	});

	it("mantiene los acentos en mayúsculas", () => {
		expect(devisTitle(client({ name: "Salomé Bottois", eventType: "bapteme" }))).toBe(
			"DEVIS · BAPTÊME – SALOMÉ BOTTOIS",
		);
	});

	it("encabezado de páginas siguientes", () => {
		expect(runningHeader(client(), "28/05/2027")).toBe("ANNIVERSAIRE – JEAN DUPONT · 28/05/2027");
	});
});

describe("visibleMaterialItems", () => {
	it("saca los mozos cargados como material", () => {
		const items = [{ name: "Verres-vin" }, { name: "Serveur" }, { name: "Mozos extra" }];
		expect(visibleMaterialItems(items).map((i) => i.name)).toEqual(["Verres-vin"]);
	});
});

describe("dessertLabel", () => {
	const id = (t: string) => t;

	it("usa la descripción larga del postre", () => {
		expect(dessertLabel({ name: "fruits-grilles", description: "Fruits grillés…" }, id)).toBe(
			"Fruits grillés…",
		);
	});

	it("usa el nombre si es la torta del cliente", () => {
		expect(
			dessertLabel({ name: "Pièce montée", description: "Vous avez prévu votre gâteau" }, id),
		).toBe("Pièce montée");
	});
});

describe("estimateFirstPageHeight / firstPageFits", () => {
	const items = (n: number, text = "Ítem corto") => Array.from({ length: n }, () => text);

	it("un menú corto entra en la página 1", () => {
		const content = {
			sections: [
				{ items: items(3) },
				{ items: items(3), subcategories: 1 },
				{ items: items(5) },
				{ items: items(1) },
			],
		};
		// Medido en el PDF real: el postre termina cerca de los 643 pt.
		expect(estimateFirstPageHeight(content)).toBeGreaterThan(600);
		expect(estimateFirstPageHeight(content)).toBeLessThan(680);
		expect(firstPageFits(content)).toBe(true);
	});

	it("un menú largo con material no entra", () => {
		expect(
			firstPageFits({
				sections: [
					{ items: items(5) },
					{ items: items(8), subcategories: 2 },
					{ items: items(5) },
					{ items: items(1) },
					{ items: items(1) },
					{ items: items(6) },
				],
			}),
		).toBe(false);
	});

	it("cuenta las líneas de los ítems largos", () => {
		const corto = estimateFirstPageHeight({ sections: [{ items: ["x"] }] });
		const largo = estimateFirstPageHeight({ sections: [{ items: ["x".repeat(200)] }] });
		expect(largo - corto).toBe(2 * 15);
	});

	it("ignora secciones vacías", () => {
		expect(estimateFirstPageHeight({ sections: [{ items: [] }] })).toBe(365);
	});
});
