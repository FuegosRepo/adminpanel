// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { renderBudgetDocument } from "./selectDocument";
import type { BudgetData, BudgetMenuItem } from "../types/budget";

/**
 * Genera el devis nuevo con tres presupuestos de ejemplo (chico, completo y
 * con menú largo). Verifica que se generen sin errores.
 *
 * Para mirar el resultado: PDF_PREVIEW_DIR=<carpeta> npx vitest run DevisStandardDocument
 * deja los tres PDF en esa carpeta.
 */

// Ruta relativa a propósito: react-pdf toma "C:\..." como si fuera una URL
// (esquema "c:") y no carga la imagen. En el navegador se usa el origen del sitio.
const PUBLIC_DIR = path.relative(process.cwd(), path.resolve(__dirname, "../../../public"));
const PREVIEW_DIR = process.env.PDF_PREVIEW_DIR;

const item = (name: string, extra: Partial<BudgetMenuItem> = {}): BudgetMenuItem => ({
	name,
	quantity: 1,
	pricePerUnit: 0,
	total: 0,
	...extra,
});

const base = (over: Partial<BudgetData>): BudgetData => ({
	clientInfo: {
		name: "Jean Dupont",
		email: "jean.dupont@example.com",
		phone: "+33 6 12 34 56 78",
		eventDate: "2027-05-28",
		eventType: "anniversaire",
		guestCount: 33,
		address: "Grasse (06130) – 79 chemin de St Christophe",
		menuType: "dejeuner",
	},
	menu: {
		pricePerPerson: 67,
		totalPersons: 33,
		entrees: [
			item("Brochettes de jambon ibérique"),
			item("Miniburger maison au brasero"),
			item("Empanadas"),
		],
		viandes: [
			item("Entrecôte / Ojo de bife / Ribeye (FRA)"),
			item("Magret de Canard"),
			item("Vacio / Bavette d'aloyau"),
		],
		dessert: item("fruits-grilles", {
			description:
				"Fruits grillés, flambés au cognac et au sucre roux, glace vanille et mesclun de noix & spéculoos",
		}),
		totalHT: 2211,
		tva: 221.1,
		tvaPct: 10,
		totalTTC: 2432.1,
	},
	deplacement: {
		distance: 300,
		pricePerKm: 1,
		totalHT: 300,
		tva: 60,
		tvaPct: 20,
		totalTTC: 360,
	},
	totals: { totalHT: 2511, totalTVA: 281.1, totalTTC: 2792.1 },
	generatedAt: "2026-12-01T00:00:00.000Z",
	validUntil: "2027-01-01T00:00:00.000Z",
	...over,
});

const SMALL = base({});

const FULL = base({
	clientInfo: {
		...SMALL.clientInfo,
		name: "Salomé Bottois",
		eventType: "corporatif",
		guestCount: 120,
		menuType: "diner",
	},
	menu: {
		...SMALL.menu,
		totalPersons: 120,
		viandes: [
			item("Picanha"),
			item("Côte de bœuf ou Tomahawk"),
			item("Vacio / Bavette d'aloyau"),
			item("Choripan"),
		],
		totalHT: 8040,
		discount: { percentage: 10, amount: 804, reason: "Fidélité" },
		totalHTApresRemise: 7236,
		tva: 723.6,
		totalTTC: 7959.6,
	},
	material: {
		items: [
			item("verres-vin", { quantity: 120, total: 96 }),
			item("assiettes-plates", { quantity: 120, total: 84 }),
			item("mange-debout", { quantity: 8, total: 120 }),
			item("Serveur", { quantity: 3, total: 300 }),
		],
		insurancePct: 6,
		insuranceAmount: 18,
		totalHT: 418,
		tva: 83.6,
		tvaPct: 20,
		totalTTC: 501.6,
	},
	deliveryReprise: {
		deliveryCost: 60,
		pickupCost: 60,
		totalHT: 120,
		tva: 24,
		tvaPct: 20,
		totalTTC: 144,
	},
	boissonsSoft: {
		pricePerPerson: 4.5,
		totalPersons: 120,
		totalHT: 540,
		tva: 54,
		tvaPct: 10,
		totalTTC: 594,
	},
	extras: {
		items: [
			{ description: "Animation DJ", priceHT: 600, tvaPct: 20, tva: 120, priceTTC: 720 },
			{ description: "Décoration florale", priceHT: 250, tvaPct: 20, tva: 50, priceTTC: 300 },
		],
		totalHT: 850,
		totalTVA: 170,
		totalTTC: 1020,
		notes: "DJ de 20 h à 1 h.",
	},
	service: {
		mozos: 4,
		hours: 6,
		pricePerHour: 35,
		totalHT: 840,
		tva: 168,
		tvaPct: 20,
		totalTTC: 1008,
	},
	totals: { totalHT: 10284, totalTVA: 1258.8, totalTTC: 11542.8 },
	adminNotes: "Accès au jardin par le portail arrière. Prévoir des rallonges électriques.",
});

const LONG = base({
	clientInfo: { ...SMALL.clientInfo, name: "Famille Martin-Lefèvre", eventType: "bapteme" },
	menu: {
		...SMALL.menu,
		entrees: [
			item("Brochettes de jambon ibérique"),
			item("Miniburger maison au brasero"),
			item("Empanadas"),
			item("Choripan"),
			item("Secreto de porc Ibérique"),
		],
		viandes: [
			item("Entrecôte / Ojo de bife / Ribeye (ARG)"),
			item("Picanha"),
			item("Côte de bœuf ou Tomahawk"),
			item("Faux filet / Bife de chorizo"),
			item("Saumon"),
			item("Vacio / Bavette d'aloyau"),
			item("Entrecôte / Ojo de bife / Ribeye (FRA)"),
			item("Magret de Canard"),
		],
	},
	material: FULL.material,
	deliveryReprise: FULL.deliveryReprise,
	boissonsSoft: FULL.boissonsSoft,
	service: FULL.service,
});

const cases: Array<[string, BudgetData]> = [
	["chico", SMALL],
	["completo", FULL],
	["menu-largo", LONG],
];

describe("DevisStandardDocument", () => {
	it.each(cases)("genera el devis %s", async (name, budget) => {
		const doc = renderBudgetDocument(budget, { assetBaseUrl: PUBLIC_DIR });
		const buffer = await renderToBuffer(doc);

		expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
		expect(buffer.length).toBeGreaterThan(10_000);

		if (PREVIEW_DIR) {
			fs.mkdirSync(PREVIEW_DIR, { recursive: true });
			fs.writeFileSync(path.join(PREVIEW_DIR, `devis-${name}.pdf`), buffer);
		}
	}, 30_000);
});
