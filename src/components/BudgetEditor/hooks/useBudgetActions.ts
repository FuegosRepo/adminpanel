import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { BudgetModalsState } from "./useBudgetModals";

interface UseBudgetActionsParams {
	editedData: any;
	setEditedData: (data: any) => void;
	updateField: (field: string, value: any) => void;
	hasUnsavedChanges: boolean;
	budget: any;
	saving: boolean;
	saveBudget: (data: any) => Promise<any>;
	deleteBudgetApi: () => Promise<{ success: boolean; error?: unknown }>;
	approveAndSend: (email: string, name: string) => Promise<any>;
	generatePDF: (data: any) => Promise<any>;
	markAsSent: () => Promise<any>;
	onBudgetDeleted?: () => void;
	openModal: (name: keyof BudgetModalsState) => void;
	closeModal: (name: keyof BudgetModalsState) => void;
	promptDeleteSection: (section: string) => void;
	closeDeleteSection: () => void;
	sectionToDelete: string | null;
}

export function useBudgetActions({
	editedData,
	setEditedData,
	updateField,
	hasUnsavedChanges,
	budget,
	saveBudget,
	deleteBudgetApi,
	approveAndSend,
	generatePDF,
	markAsSent,
	onBudgetDeleted,
	openModal,
	closeModal,
	promptDeleteSection,
	closeDeleteSection,
	sectionToDelete,
}: UseBudgetActionsParams) {
	const queryClient = useQueryClient();
	const [pdfPreview, setPdfPreview] = useState<{
		blobUrl: string;
		filename: string;
	} | null>(null);

	const handleSave = async () => {
		const result = await saveBudget(editedData);
		if (result?.success) {
			if (result.data) {
				setEditedData(result.data);
			}
			toast.success("✅ Presupuesto guardado y pedido sincronizado");
		} else {
			toast.error("❌ Error al guardar y sincronizar el pedido");
		}
	};

	const handleApproveAndSend = async () => {
		if (hasUnsavedChanges) {
			toast.error(
				"⚠️ Tienes cambios sin guardar. Por favor guarda el presupuesto antes de aprobar.",
			);
			return;
		}
		if (!budget?.pdf_url) {
			toast.error("⚠️ Por favor genera el PDF antes de aprobar y enviar");
			return;
		}
		openModal("confirmApprove");
	};

	const confirmApproveAndSend = async () => {
		const result = await approveAndSend(
			editedData.clientInfo.email,
			editedData.clientInfo.name,
		);
		if (result.success) {
			if (result.result.note) {
				const message = result.result.warning
					? `⚠️ ${result.result.note}`
					: `⚠️ ${result.result.note}\n\nPDF: ${result.result.pdfUrl}`;
				toast.success("Presupuesto aprobado exitosamente", {
					description: message,
				});
			} else {
				toast.success("✅ Presupuesto aprobado y enviado al cliente por email");
			}
		} else {
			toast.error(`❌ Error al aprobar presupuesto: ${result.error}`);
		}
		closeModal("confirmApprove");
	};

	const handleDeleteBudget = async () => {
		openModal("deleteBudget");
	};

	const confirmDeleteBudget = async () => {
		const result = await deleteBudgetApi();
		if (result.success) {
			toast.success("✅ Presupuesto eliminado correctamente");
			if (onBudgetDeleted) {
				onBudgetDeleted();
			} else {
				queryClient.invalidateQueries({ queryKey: ["budgets"] });
				queryClient.invalidateQueries({ queryKey: ["orders"] });
			}
		} else {
			toast.error("❌ Error al eliminar el presupuesto");
		}
		closeModal("deleteBudget");
	};

	const handleGeneratePDF = async () => {
		if (hasUnsavedChanges) {
			toast.error(
				"⚠️ Tienes cambios sin guardar. Por favor guarda antes de generar el PDF.",
			);
			return;
		}

		const loadingToast = toast.loading("Generando PDF... ⏳");
		const result = await generatePDF(editedData);
		toast.dismiss(loadingToast);

		if (result.success) {
			if (result.pdfBlob) {
				const blobUrl = URL.createObjectURL(result.pdfBlob);
				const filename =
					result.pdfFilename ||
					`Devis_${editedData.clientInfo.name.replace(/\s+/g, "_")}.pdf`;
				setPdfPreview({ blobUrl, filename });
			} else if ("pdfUrl" in result && result.pdfUrl) {
				window.open(result.pdfUrl as string, "_blank");
			}
			toast.success("PDF generado ✅");
		} else {
			toast.error(`Error al generar PDF: ${result.error}`);
		}
	};

	/**
	 * Vista previa del PDF con lo que está en pantalla (aunque no esté
	 * guardado). A diferencia de "Generar PDF", no sube nada a Storage ni
	 * cambia el pdf_url del presupuesto: el archivo vive solo en el navegador.
	 */
	const [previewing, setPreviewing] = useState(false);
	const handlePreviewPDF = async () => {
		setPreviewing(true);
		try {
			const { generatePdfBlob } = await import("@/lib/pdf/pdfClientService");
			const { blob, filename } = await generatePdfBlob(editedData);
			if (pdfPreview?.blobUrl) URL.revokeObjectURL(pdfPreview.blobUrl);
			setPdfPreview({
				blobUrl: URL.createObjectURL(blob),
				filename: `VISTA PREVIA (no guardada) — ${filename}`,
			});
		} catch (error) {
			console.error("Error armando la vista previa del PDF:", error);
			toast.error(
				`No se pudo armar la vista previa: ${error instanceof Error ? error.message : String(error)}`,
			);
		} finally {
			setPreviewing(false);
		}
	};

	const closePdfPreview = () => {
		if (pdfPreview?.blobUrl) {
			URL.revokeObjectURL(pdfPreview.blobUrl);
		}
		setPdfPreview(null);
	};

	const handleMarkAsSent = async () => {
		if (hasUnsavedChanges) {
			toast.error(
				"⚠️ Tienes cambios sin guardar. Por favor guarda el presupuesto antes de marcar como enviado.",
			);
			return;
		}
		if (!budget?.pdf_url) {
			toast.error("⚠️ Por favor genera el PDF antes de marcar como enviado");
			return;
		}
		openModal("confirmSent");
	};

	const confirmMarkAsSent = async () => {
		const result = await markAsSent();
		if (result.success) {
			toast.success("✅ Presupuesto marcado como enviado correctamente");
		} else {
			toast.error(`❌ Error al marcar como enviado: ${result.error}`);
		}
		closeModal("confirmSent");
	};

	const addSection = (sectionName: string, initialData: any) => {
		updateField(sectionName, initialData);
	};

	const removeSection = (sectionName: string) => {
		promptDeleteSection(sectionName);
	};

	const confirmRemoveSection = () => {
		if (sectionToDelete) {
			const newData = { ...editedData };
			delete newData[sectionToDelete];
			setEditedData(newData);
		}
		closeDeleteSection();
	};

	return {
		pdfPreview,
		handleSave,
		handleApproveAndSend,
		confirmApproveAndSend,
		handleDeleteBudget,
		confirmDeleteBudget,
		handleGeneratePDF,
		handlePreviewPDF,
		previewing,
		closePdfPreview,
		handleMarkAsSent,
		confirmMarkAsSent,
		addSection,
		removeSection,
		confirmRemoveSection,
	};
}
