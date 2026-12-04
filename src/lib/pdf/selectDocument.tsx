import type { ReactElement } from "react";
import type { DocumentProps } from "@react-pdf/renderer";
import type { BudgetData } from "../types/budget";
import { BudgetPdfDocument } from "./BudgetPdfDocument";
import { DevisStandardDocument } from "./DevisStandardDocument";
import { registerDevisFonts } from "./devisTheme";
import { isMariage } from "./devisFormat";

export type DevisDesign = "mariage" | "standard";

/**
 * Casamientos → devis actual (lo maneja Agustín).
 * Todo lo demás → diseño nuevo.
 */
export function pickDevisDesign(budgetData: BudgetData): DevisDesign {
	return isMariage(budgetData.clientInfo?.eventType) ? "mariage" : "standard";
}

export interface RenderOptions {
	/**
	 * Dónde están los archivos estáticos (`/fonts`, `/pdf`).
	 * En el navegador: `window.location.origin`. En tests: la carpeta `public`.
	 */
	assetBaseUrl: string;
}

export function renderBudgetDocument(
	budgetData: BudgetData,
	{ assetBaseUrl }: RenderOptions,
): ReactElement<DocumentProps> {
	if (pickDevisDesign(budgetData) === "mariage") {
		return <BudgetPdfDocument budgetData={budgetData} />;
	}

	const base = assetBaseUrl.replace(/[\\/]+$/, "");
	registerDevisFonts(`${base}/fonts`);
	return (
		<DevisStandardDocument
			budgetData={budgetData}
			assets={{
				logo: `${base}/pdf/logo-icon.png`,
				waves: `${base}/pdf/waves.png`,
			}}
		/>
	);
}
