/**
 * Utilidades de texto compartidas por los dos documentos del devis
 * (BudgetPdfDocument para casamientos y DevisStandardDocument para el resto).
 * Movidas sin cambios desde BudgetPdfDocument.tsx.
 */

export function cleanText(text: string): string {
	if (!text) return "";
	return text
		.replace(/[\u{1F300}-\u{1F9FF}]/gu, "")
		.replace(/[\u{2600}-\u{26FF}]/gu, "")
		.replace(/[\u{2700}-\u{27BF}]/gu, "")
		.replace(/[\u{1F600}-\u{1F64F}]/gu, "")
		.replace(/[\u{1F680}-\u{1F6FF}]/gu, "")
		.trim();
}

export function formatText(text: string): string {
	if (!text) return "";

	// Limpiar emojis primero
	let formatted = cleanText(text);

	// Mejorar casos específicos comunes primero (antes de procesar guiones)
	const replacements: { [key: string]: string } = {
		"verres-eau": "Verres d'eau",
		"verres-vin": "Verres de vin",
		"verres-champagne": "Verres de champagne",
		"mange-debout": "Mange-debout",
		"assiettes-plates": "Assiettes plates",
		"assiettes-creuses": "Assiettes creuses",
		choripan:
			"Choripan (Chorizo argentin grillé au brasero, accompagné d'un sauce maison et pain artisanal)",
		"fruits-grilles":
			"Fruits de saison grillés au brasero et flambés au cognac, accompagnés de glace vanille artisanale, noix concassées et spéculoos émiettés",
		"fruits-grille":
			"Fruits de saison grillés au brasero et flambés au cognac, accompagnés de glace vanille artisanale, noix concassées et spéculoos émiettés",
		"fruits grillés":
			"Fruits de saison grillés au brasero et flambés au cognac, accompagnés de glace vanille artisanale, noix concassées et spéculoos émiettés",
		"fruits grilles":
			"Fruits de saison grillés au brasero et flambés au cognac, accompagnés de glace vanille artisanale, noix concassées et spéculoos émiettés",
		"fruits grille":
			"Fruits de saison grillés au brasero et flambés au cognac, accompagnés de glace vanille artisanale, noix concassées et spéculoos émiettés",
		"fruits grillé":
			"Fruits de saison grillés au brasero et flambés au cognac, accompagnés de glace vanille artisanale, noix concassées et spéculoos émiettés",
		miniburger:
			"Miniburger maison au brasero (sauce chimimayo, cornichon, pain brioché)",
		burger:
			"Miniburger maison au brasero (sauce chimimayo, cornichon, pain brioché)",
		empanadas: '"Empanadas" spécialité d\'argentine',
		panqueques:
			"Panqueques argentins traditionnels avec dulce de leche fondu au brasero, glace vanille et fruits de saison fresco",
		// Issue #3: Specific naming fixes
		"brochettes de jambon ibérique": "Brochettes de jambon ibérique",
		"brochettes de jamón ibérico": "Brochettes de jambon ibérique",
		"secreto iberico": "Secreto de porc Ibérique",
		"secreto ibérico": "Secreto de porc Ibérique",
	};

	// Aplicar reemplazos específicos (case insensitive)
	const lowerText = formatted.toLowerCase();
	for (const [key, value] of Object.entries(replacements)) {
		if (lowerText.includes(key.toLowerCase())) {
			formatted = formatted.replace(
				new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
				value,
			);
			// Si se aplicó un reemplazo, retornar directamente
			if (formatted.toLowerCase() !== lowerText) {
				return formatted;
			}
		}
	}

	// Si no hay reemplazo específico, capitalizar palabras separadas por guiones, manteniendo el guion
	formatted = formatted
		.split(/([-_])/) // Dividir manteniendo los separadores
		.map((part) => {
			// Si es un separador, mantenerlo
			if (part === "-" || part === "_") {
				return part;
			}
			// Capitalizar primera letra de cada palabra
			if (part.length > 0) {
				return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
			}
			return part;
		})
		.join("");

	// Capitalizar primera letra de la frase completa
	if (formatted.length > 0) {
		formatted = formatted.charAt(0).toUpperCase() + formatted.slice(1);
	}

	return formatted;
}

export function formatDate(dateStr: string | undefined): string {
	if (!dateStr) return "Date non définie";
	try {
		const datePart = dateStr.split("T")[0];
		const [year, month, day] = datePart.split("-").map(Number);
		if (year && month && day && !isNaN(year) && !isNaN(month) && !isNaN(day)) {
			return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
		}
	} catch (e) {
		console.error("Error formatting date:", e);
	}
	return "Date non définie";
}
