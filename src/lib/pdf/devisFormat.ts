import type { BudgetData } from "../types/budget";
import { cleanText } from "./pdfText";

/**
 * Formatos y reglas del devis nuevo (DevisStandardDocument).
 * Sin dependencias de react-pdf para poder testearlos aparte.
 */

const NBSP = " ";

/**
 * Importe en formato francés: "2 211,00 €".
 * Usa espacio no separable común (U+00A0) y no el fino (U+202F) que
 * devuelve Intl, porque no todas las fuentes traen ese glifo.
 */
export function eur(value: number | null | undefined): string {
	const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
	const sign = n < 0 ? "-" : "";
	const [int, dec] = Math.abs(n).toFixed(2).split(".");
	const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
	return `${sign}${grouped},${dec}${NBSP}€`;
}

/** "10 %" con espacio no separable, como se escribe en francés. */
export function pct(value: number | null | undefined): string {
	const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
	return `${n}${NBSP}%`;
}

function normalize(text: string): string {
	return text
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.trim();
}

/**
 * Casamientos siguen con el devis de Agustín (BudgetPdfDocument).
 * En los datos conviven "mariage" (formularios de la web) y "Mariage"
 * (editor del panel); se cubren también variantes en otros idiomas por
 * si alguien las cargó a mano.
 */
const MARIAGE_KEYWORDS = ["mariage", "casamiento", "boda", "wedding"];

export function isMariage(eventType: string | null | undefined): boolean {
	if (!eventType) return false;
	const value = normalize(eventType);
	return MARIAGE_KEYWORDS.some((keyword) => value.includes(keyword));
}

const EVENT_TYPE_LABELS: Record<string, string> = {
	mariage: "Mariage",
	anniversaire: "Anniversaire",
	bapteme: "Baptême",
	corporatif: "Corporatif",
	"fete privee": "Fête privée",
	autre: "Autre",
};

/** Etiqueta legible del tipo de evento ("bapteme" → "Baptême"). */
export function eventTypeLabel(eventType: string | null | undefined): string {
	const raw = cleanText(eventType || "");
	if (!raw) return "";
	const known = EVENT_TYPE_LABELS[normalize(raw)];
	if (known) return known;
	return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function upper(text: string): string {
	return text.toLocaleUpperCase("fr-FR");
}

/**
 * Título de la página 1: "DEVIS · ANNIVERSAIRE – JEAN DUPONT".
 * Sin tipo de evento (o "Autre") queda "DEVIS – JEAN DUPONT".
 */
export function devisTitle(clientInfo: BudgetData["clientInfo"]): string {
	const type = eventTypeLabel(clientInfo.eventType);
	const name = cleanText(clientInfo.name || "");
	const parts = ["DEVIS"];
	if (type && type !== "Autre") parts.push(` · ${upper(type)}`);
	if (name) parts.push(` – ${upper(name)}`);
	return parts.join("");
}

/** Encabezado de las páginas 2+: "ANNIVERSAIRE – JEAN DUPONT · 28/05/2027". */
export function runningHeader(
	clientInfo: BudgetData["clientInfo"],
	formattedDate: string,
): string {
	const type = eventTypeLabel(clientInfo.eventType);
	const name = cleanText(clientInfo.name || "");
	const left = [type && type !== "Autre" ? upper(type) : "", upper(name)]
		.filter(Boolean)
		.join(" – ");
	return [left, formattedDate].filter(Boolean).join(" · ");
}

/**
 * Ítems de material que se muestran al cliente. Los servicios de mozos
 * a veces quedaron cargados como material; tienen su propia sección.
 * Mismo criterio que BudgetPdfDocument.
 */
export function visibleMaterialItems<T extends { name: string }>(
	items: T[] | undefined,
): T[] {
	return (items || []).filter((item) => {
		const name = item.name.toLowerCase();
		return (
			!name.includes("serveur") &&
			!name.includes("servicio") &&
			!name.includes("mozos")
		);
	});
}

/**
 * Estimación del alto de la página 1 del devis nuevo (portada, datos del
 * cliente y menú), en puntos, para decidir si "Montants." arranca en hoja
 * nueva. react-pdf no tiene una forma confiable de "mover si no entra"
 * (minPresenceAhead no funciona en esta versión), así que se calcula.
 *
 * Medidas tomadas de los PDF generados (A4, márgenes del documento).
 */
export const FIRST_PAGE = {
	/** Portada + datos del cliente + "Menu." (con dirección en 2 líneas). */
	fixed: 365,
	/** Un título de sección del menú, con sus márgenes. */
	heading: 20,
	/** Una línea de ítem con viñeta. */
	itemLine: 15,
	/** Subtítulo de categoría de carnes. */
	subcategory: 13,
	/** Caracteres por línea de ítem (Bitter 9,5 pt en el ancho útil). */
	charsPerLine: 95,
	/**
	 * Alto disponible hasta el pie (784 pt) menos un margen de seguridad. Si
	 * la estimación queda corta, el costo es una hoja casi vacía; si queda
	 * larga, los montos simplemente siguen debajo del menú.
	 */
	limit: 760,
} as const;

export interface FirstPageContent {
	sections: Array<{ items: string[]; subcategories?: number }>;
	/** El título ocupa dos líneas cuando el nombre es largo. */
	longTitle?: boolean;
}

export function estimateFirstPageHeight({ sections, longTitle }: FirstPageContent): number {
	let height = FIRST_PAGE.fixed + (longTitle ? 22 : 0);
	for (const section of sections) {
		if (section.items.length === 0) continue;
		height += FIRST_PAGE.heading + (section.subcategories || 0) * FIRST_PAGE.subcategory;
		for (const text of section.items) {
			const lines = Math.max(1, Math.ceil(text.length / FIRST_PAGE.charsPerLine));
			height += lines * FIRST_PAGE.itemLine;
		}
	}
	return height;
}

export function firstPageFits(content: FirstPageContent): boolean {
	return estimateFirstPageHeight(content) <= FIRST_PAGE.limit;
}

/**
 * Texto del postre: si es una torta del cliente se muestra el nombre;
 * si no, la descripción larga. Misma regla que BudgetPdfDocument.
 */
export function dessertLabel(
	dessert: { name?: string; description?: string } | null | undefined,
	formatName: (name: string) => string,
): string {
	if (!dessert) return "";
	const name = (dessert.name || "").toLowerCase();
	const description = (dessert.description || "").toLowerCase();
	const isClientCake =
		name.includes("pièce montée") ||
		name.includes("gateau d'anniversaire") ||
		name.includes("gâteau d'anniversaire") ||
		description.includes("vous avez prévu") ||
		description.includes("pièce montée") ||
		description.includes("gâteau d'anniversaire");
	return isClientCake
		? formatName(dessert.name || "")
		: dessert.description || formatName(dessert.name || "");
}
