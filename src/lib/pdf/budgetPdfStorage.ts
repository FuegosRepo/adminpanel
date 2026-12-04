import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmailAttachment } from "@/lib/emails/types";

const PUBLIC_PREFIX = "/storage/v1/object/public/budgets/";

/**
 * Ruta dentro del bucket "budgets" a partir de la URL pública guardada en
 * budgets.pdf_url (que puede traer "?t=…" para romper la caché).
 */
export function budgetPdfPath(pdfUrl: string | null | undefined): string | null {
	if (!pdfUrl) return null;
	const path = pdfUrl.split(PUBLIC_PREFIX)[1]?.split("?")[0];
	return path ? decodeURIComponent(path) : null;
}

/**
 * Descarga el PDF del devis y lo devuelve listo para adjuntar a un mail.
 * Mismo criterio que approve-and-send-budget. Si algo falla devuelve null:
 * el mail sale igual, sin adjunto.
 */
export async function budgetPdfAttachment(
	supabase: SupabaseClient,
	pdfUrl: string | null | undefined,
): Promise<EmailAttachment | null> {
	const path = budgetPdfPath(pdfUrl);
	if (!path) return null;

	try {
		const { data, error } = await supabase.storage.from("budgets").download(path);
		if (error || !data) {
			console.warn("No se pudo descargar el PDF del devis:", path, error);
			return null;
		}
		const buffer = Buffer.from(await data.arrayBuffer());
		return {
			filename: path.split("/").pop() || "devis.pdf",
			content: buffer.toString("base64"),
			type: "application/pdf",
		};
	} catch (error) {
		console.error("Error descargando el PDF del devis:", error);
		return null;
	}
}
