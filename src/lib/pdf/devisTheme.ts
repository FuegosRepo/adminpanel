import { Font } from "@react-pdf/renderer";

/**
 * Carta gráfica del devis nuevo (línea "Mariages" de Fuegos d'Azur, adaptada
 * para el resto de los eventos). Valores tomados del documento que mandó el
 * cliente el 2026-11-23; los colores fueron "identificados a ojo" y están
 * pendientes de confirmación.
 *
 * Medidas: el modelo está en px a 96 dpi; react-pdf usa puntos (1 px = 0,75 pt).
 */
export const DEVIS_COLORS = {
	fondo: "#FAF7E4",
	recuadro: "#F2ECCF",
	texto: "#1F1B16",
	azul: "#2A6FAE",
	naranja: "#D9822B", // solo decoración: llama, viñetas, filetes
	naranjaTexto: "#A8561A", // títulos de sección y etiquetas
	linea: "#E2D7AE",
	gris: "#5C5346",
} as const;

export const DEVIS_FONTS = {
	script: "Allura",
	titulo: "Fredoka",
	texto: "Bitter",
} as const;

let registeredBase: string | null = null;

/**
 * Registra las fuentes desde archivos del propio proyecto (public/fonts),
 * no desde Google: si la descarga falla en el momento de generar, el PDF
 * falla. `baseUrl` es el origen del sitio en el navegador o una ruta de
 * carpeta en Node (tests).
 */
export function registerDevisFonts(baseUrl: string): void {
	const base = baseUrl.replace(/[\\/]+$/, "");
	if (registeredBase === base) return;

	Font.register({
		family: DEVIS_FONTS.texto,
		fonts: [
			{ src: `${base}/Bitter-Regular.ttf`, fontWeight: 400 },
			{ src: `${base}/Bitter-Bold.ttf`, fontWeight: 700 },
			{ src: `${base}/Bitter-Italic.ttf`, fontWeight: 400, fontStyle: "italic" },
		],
	});
	Font.register({
		family: DEVIS_FONTS.titulo,
		src: `${base}/Fredoka-SemiBold.ttf`,
		fontWeight: 600,
	});
	Font.register({
		family: DEVIS_FONTS.script,
		src: `${base}/Allura-Regular.ttf`,
	});

	registeredBase = base;
}
