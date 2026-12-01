import type { ReactNode } from "react";
import {
	Document,
	Page,
	Text,
	View,
	Image,
	StyleSheet,
	Svg,
	Path,
} from "@react-pdf/renderer";
import type { BudgetData } from "../types/budget";
import { groupMeatsByCategory, MEAT_CATEGORIES } from "../meatMapping";
import { getEntreeDisplayName } from "../entreeMapping";
import { cleanText, formatText, formatDate } from "./pdfText";
import {
	eur,
	pct,
	devisTitle,
	runningHeader,
	eventTypeLabel,
	visibleMaterialItems,
	dessertLabel,
	firstPageFits,
} from "./devisFormat";
import { DEVIS_COLORS as C, DEVIS_FONTS as F } from "./devisTheme";

/**
 * Devis con el diseño nuevo (carta gráfica de noviembre 2026), para todos
 * los eventos menos casamientos. Los casamientos siguen con
 * BudgetPdfDocument. El selector está en selectDocument.tsx.
 *
 * Las fuentes se registran antes con registerDevisFonts().
 */

export interface DevisAssets {
	/** Ícono oficial (llama y olas), PNG con fondo transparente. */
	logo: string;
}

const MARGIN_X = 48; // 64 px del modelo
const PAGE_TOP = 62; // deja lugar al encabezado fijo de las páginas 2+
const PAGE_BOTTOM = 58; // deja lugar al pie fijo
// Alto fijo del encabezado de las páginas 2+. Tiene que ser explícito: react-pdf
// calcula el alto en la página 1 (donde el encabezado está vacío) y en las
// siguientes recorta el texto que no entra.
const RUNNING_HEIGHT = 30;
const LH = 1.35;

const ACCOMPAGNEMENTS = [
	"Pommes de terre « rusticas » en persillade",
	"Salade verte, fruits de saison, feta, graines et vinaigrette",
	"Légumes grillés",
	"Pains divers",
	"Sauce chimichurri traditionnelle",
];

const CONDITIONS = [
	"Aucun aliment ne pourra être laissé à disposition après la prestation, Fuegos d’Azur SAS ne pouvant garantir les conditions de conservation des produits après le service.",
	"Aucun aliment fourni par le client ou par un tiers ne pourra être cuisiné ou manipulé sur nos braseros, Fuegos d’Azur SAS ne pouvant garantir la provenance ni les conditions de conservation des produits avant leur consommation.",
	"La prestation comprend une durée totale de 4 h 30 : 1 h d’installation, 2 h 30 de service, 1 h de démontage et remise en ordre.",
];

const CLOSING =
	"Merci de votre confiance, nous serons ravis de faire vivre à vos invités une expérience chaleureuse autour du feu.";

const s = StyleSheet.create({
	page: {
		backgroundColor: C.fondo,
		color: C.texto,
		fontFamily: F.texto,
		fontSize: 10,
		// Sin lineHeight acá: react-pdf lo hereda en los elementos fijos (encabezado
		// y pie) y deja de dibujarlos. Se define en cada estilo de texto (LH).
		paddingTop: PAGE_TOP,
		paddingBottom: PAGE_BOTTOM,
		paddingHorizontal: MARGIN_X,
	},

	// Encabezado fijo de las páginas 2+
	running: {
		position: "absolute",
		top: 20,
		left: MARGIN_X,
		right: MARGIN_X,
		height: RUNNING_HEIGHT,
	},
	runningInner: {
		height: RUNNING_HEIGHT,
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "flex-end",
		paddingBottom: 6,
		borderBottomWidth: 0.75,
		borderBottomColor: C.linea,
	},
	runningBrand: { flexDirection: "row", alignItems: "flex-end" },
	runningScript: { fontFamily: F.script, fontSize: 22, lineHeight: 1 },
	runningAzur: { fontSize: 7, marginLeft: 2, marginBottom: 3 },
	runningText: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 8,
		color: C.azul,
		letterSpacing: 0.6,
		marginBottom: 2,
	},

	// Pie fijo
	footer: {
		position: "absolute",
		bottom: 22,
		left: MARGIN_X,
		right: MARGIN_X,
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
	},
	footerText: { fontSize: 7.5, color: C.gris, width: 90 },
	footerRight: { fontSize: 7.5, color: C.gris, width: 90, textAlign: "right" },

	// Portada (página 1)
	cover: { alignItems: "center", marginTop: -30 },
	logo: { width: 36, height: 35, objectFit: "contain" },
	brandRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 2 },
	brandScript: { fontFamily: F.script, fontSize: 46, lineHeight: 1 },
	brandAzur: { fontSize: 9, marginLeft: 3, marginBottom: 7 },
	tagline: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 7.5,
		color: C.naranjaTexto,
		letterSpacing: 1.6,
		marginTop: 11, // deja pasar la cola de la "g" de Fuegos
	},
	title: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 18,
		color: C.azul,
		textAlign: "center",
		marginTop: 14,
		lineHeight: 1.2,
	},
	titleRule: {
		width: 48,
		height: 1.5,
		backgroundColor: C.naranja,
		marginTop: 6,
	},

	// Recuadro de datos del cliente
	clientBox: {
		backgroundColor: C.recuadro,
		borderRadius: 10.5,
		paddingVertical: 12,
		paddingHorizontal: 18,
		marginTop: 16,
		flexDirection: "row",
	},
	clientCol: { width: "50%", paddingRight: 8 },
	clientRow: { flexDirection: "row", marginBottom: 4 },
	clientLabel: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 8.5,
		color: C.naranjaTexto,
		width: 62,
		paddingTop: 1,
	},
	clientValue: { flex: 1, fontSize: 9.5, lineHeight: LH },

	// Títulos manuscritos
	scriptTitle: {
		fontFamily: F.script,
		fontSize: 38,
		textAlign: "center",
		lineHeight: 1,
		marginTop: 16,
		marginBottom: 8,
	},

	// Secciones del menú
	sectionHead: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 8,
		marginBottom: 4,
	},
	sectionTitle: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 10,
		color: C.naranjaTexto,
		letterSpacing: 1,
	},
	sectionLine: {
		flex: 1,
		height: 0.75,
		backgroundColor: C.linea,
		marginLeft: 8,
	},
	subcategory: {
		fontStyle: "italic",
		fontSize: 8.5,
		color: C.gris,
		marginBottom: 2,
	},
	item: { flexDirection: "row", marginBottom: 2.5 },
	dot: {
		width: 4.5,
		height: 4.5,
		borderRadius: 2.25,
		backgroundColor: C.naranja,
		marginTop: 4.5,
		marginRight: 7,
		marginLeft: 2,
	},
	itemText: { flex: 1, fontSize: 9.5, lineHeight: LH },

	// Recuadros de montos
	box: {
		backgroundColor: C.recuadro,
		borderRadius: 10.5,
		paddingVertical: 11,
		paddingHorizontal: 16,
		marginBottom: 11,
	},
	boxTitle: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 10,
		color: C.naranjaTexto,
		letterSpacing: 1,
		marginBottom: 6,
	},
	row: {
		flexDirection: "row",
		justifyContent: "space-between",
		marginBottom: 2.5,
	},
	rowLabel: { fontSize: 9.5, lineHeight: LH, flex: 1, paddingRight: 12 },
	rowValue: { fontSize: 9.5, textAlign: "right" },
	totalRow: {
		flexDirection: "row",
		justifyContent: "space-between",
		borderTopWidth: 0.75,
		borderTopColor: C.linea,
		marginTop: 5,
		paddingTop: 6,
	},
	totalLabel: { fontSize: 9.5, fontWeight: 700, color: C.azul },
	totalValue: { fontSize: 9.5, fontWeight: 700, color: C.azul },
	itemSeparator: {
		height: 0.75,
		backgroundColor: C.linea,
		marginVertical: 5,
	},
	boxNote: { fontSize: 8.5, lineHeight: LH, color: C.gris, marginTop: 6 },

	// Montant général
	grandBox: {
		borderWidth: 1.5,
		borderColor: C.azul,
		borderRadius: 10.5,
		paddingVertical: 12,
		paddingHorizontal: 18,
		marginBottom: 14,
	},
	grandTitle: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 11,
		color: C.azul,
		letterSpacing: 1,
		marginBottom: 6,
	},
	grandTotalRow: {
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
		borderTopWidth: 0.75,
		borderTopColor: C.linea,
		marginTop: 6,
		paddingTop: 8,
	},
	grandTotalLabel: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 12.5,
		color: C.azul,
		letterSpacing: 0.6,
	},
	grandTotalValue: { fontWeight: 700, fontSize: 18, color: C.azul },

	// Notas importantes
	notesText: { fontSize: 9.5, lineHeight: LH },

	// Condiciones y firma
	termsRow: { flexDirection: "row", justifyContent: "space-between" },
	termsBox: {
		width: "58%",
		backgroundColor: C.recuadro,
		borderRadius: 10.5,
		paddingVertical: 11,
		paddingHorizontal: 14,
	},
	termsTitle: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 8.5,
		color: C.naranjaTexto,
		letterSpacing: 1,
		marginBottom: 5,
	},
	termsText: { fontSize: 7.5, lineHeight: 1.4, marginBottom: 4 },
	signatureCol: { width: "38%" },
	signatureBox: {
		flex: 1,
		minHeight: 100,
		borderWidth: 0.75,
		borderColor: C.texto,
		borderRadius: 10.5,
	},
	signatureLabel: {
		fontFamily: F.titulo,
		fontWeight: 600,
		fontSize: 8,
		textAlign: "center",
		marginTop: 5,
	},
	closing: {
		fontStyle: "italic",
		fontSize: 9.5,
		lineHeight: LH,
		color: C.gris,
		textAlign: "center",
		marginTop: 12,
		paddingHorizontal: 12,
	},
});

// ============================================================================
// PIEZAS
// ============================================================================

function Waves({ width = 60 }: { width?: number }) {
	const wave = (y: number) =>
		`M0 ${y} Q 7.5 ${y - 2.5} 15 ${y} T 30 ${y} T 45 ${y} T 60 ${y}`;
	return (
		<Svg width={width} height={11} viewBox="0 0 60 11">
			{[3, 6, 9].map((y) => (
				<Path key={y} d={wave(y)} stroke={C.azul} strokeWidth={1} fill="none" />
			))}
		</Svg>
	);
}

function RunningHeader({ text }: { text: string }) {
	return (
		<View
			fixed
			style={s.running}
			render={({ pageNumber }) =>
				pageNumber > 1 ? (
					<View style={s.runningInner}>
						<View style={s.runningBrand}>
							<Text style={s.runningScript}>Fuegos</Text>
							<Text style={s.runningAzur}>d’Azur.</Text>
						</View>
						<Text style={s.runningText}>{text}</Text>
					</View>
				) : null
			}
		/>
	);
}

function Footer() {
	return (
		<View fixed style={s.footer}>
			<Text style={s.footerText}>Fuegos d’Azur SAS</Text>
			<Waves />
			<Text
				style={s.footerRight}
				render={({ pageNumber, totalPages }) => `Page ${pageNumber}/${totalPages}`}
			/>
		</View>
	);
}

function SectionHead({ title }: { title: string }) {
	return (
		<View style={s.sectionHead}>
			<Text style={s.sectionTitle}>{title}</Text>
			<View style={s.sectionLine} />
		</View>
	);
}

/**
 * Sección del menú. El título viaja junto con sus primeros `keepWith`
 * elementos, para que nunca quede solo al pie de una hoja.
 */
function Section({
	title,
	children,
	keepWith = 1,
}: {
	title: string;
	children: ReactNode[];
	keepWith?: number;
}) {
	const items = children.flat().filter(Boolean);
	return (
		<View>
			<View wrap={false}>
				<SectionHead title={title} />
				{items.slice(0, keepWith)}
			</View>
			{items.slice(keepWith)}
		</View>
	);
}

function Item({ children }: { children: ReactNode }) {
	return (
		<View style={s.item} wrap={false}>
			<View style={s.dot} />
			<Text style={s.itemText}>{children}</Text>
		</View>
	);
}

function ClientField({ label, value }: { label: string; value: string }) {
	return (
		<View style={s.clientRow}>
			<Text style={s.clientLabel}>{label}</Text>
			<Text style={s.clientValue}>{value || "—"}</Text>
		</View>
	);
}

function Box({ title, children }: { title: string; children: ReactNode }) {
	return (
		<View style={s.box} wrap={false}>
			<Text style={s.boxTitle}>{title}</Text>
			{children}
		</View>
	);
}

function Row({ label, value }: { label: string; value?: string }) {
	return (
		<View style={s.row}>
			<Text style={s.rowLabel}>{label}</Text>
			{value ? <Text style={s.rowValue}>{value}</Text> : null}
		</View>
	);
}

function TotalRow({ label, value }: { label: string; value: string }) {
	return (
		<View style={s.totalRow}>
			<Text style={s.totalLabel}>{label}</Text>
			<Text style={s.totalValue}>{value}</Text>
		</View>
	);
}

// ============================================================================
// DOCUMENTO
// ============================================================================

interface DevisStandardDocumentProps {
	budgetData: BudgetData;
	assets: DevisAssets;
}

export function DevisStandardDocument({ budgetData, assets }: DevisStandardDocumentProps) {
	const {
		clientInfo,
		menu,
		material,
		deplacement,
		boissonsSoft,
		extras,
		service,
		deliveryReprise,
		totals,
		adminNotes,
	} = budgetData;

	const date = formatDate(clientInfo.eventDate);
	const moment = clientInfo.menuType === "dejeuner" ? "Déjeuner" : "Dîner";
	const meats = menu.viandes?.length
		? groupMeatsByCategory(menu.viandes)
		: { premium: [], classique: [] };
	const materialItems = visibleMaterialItems(material?.items);
	const materialItemsTotal = materialItems.reduce((acc, item) => acc + (item.total || 0), 0);
	const deliveryTotal = deliveryReprise
		? (deliveryReprise.deliveryCost || 0) + (deliveryReprise.pickupCost || 0)
		: 0;
	const hasDiscount = !!menu.discount && menu.discount.amount > 0;
	const showBoissons = !!boissonsSoft && boissonsSoft.totalHT > 0;

	// Textos del menú: se usan para dibujar y para estimar el alto de la página 1.
	const entreeTexts = (menu.entrees || []).map((entree) => getEntreeDisplayName(entree.name));
	const premiumTexts = meats.premium.map((meat) => meat.displayName);
	const classiqueTexts = meats.classique.map((meat) => meat.displayName);
	const dessertText = menu.dessert ? dessertLabel(menu.dessert, formatText) : "";
	const boissonsText = showBoissons
		? `Boissons soft pour ${boissonsSoft!.totalPersons} personnes`
		: "";
	const materialTexts = materialItems.map((item) => `${item.quantity} × ${formatText(item.name)}`);

	// Si portada y menú entran en una hoja, "Montants." arranca en la página 2
	// como en el modelo. Si no, siguen debajo del menú (sin dejar hojas vacías).
	const montantsOnNewPage = firstPageFits({
		longTitle: devisTitle(clientInfo).length > 38,
		sections: [
			{ items: entreeTexts },
			{
				items: [...premiumTexts, ...classiqueTexts],
				subcategories: (premiumTexts.length > 0 ? 1 : 0) + (classiqueTexts.length > 0 ? 1 : 0),
			},
			{ items: ACCOMPAGNEMENTS },
			{ items: dessertText ? [dessertText] : [] },
			{ items: boissonsText ? [boissonsText] : [] },
			{ items: materialTexts },
		],
	});

	return (
		<Document
			title={devisTitle(clientInfo)}
			author="Fuegos d’Azur SAS"
			creator="Fuegos d’Azur"
			language="fr"
		>
			<Page size="A4" style={s.page}>
				<RunningHeader text={runningHeader(clientInfo, date)} />
				<Footer />

				{/* Portada */}
				<View style={s.cover}>
					<Image src={assets.logo} style={s.logo} />
					<View style={s.brandRow}>
						<Text style={s.brandScript}>Fuegos</Text>
						<Text style={s.brandAzur}>d’Azur.</Text>
					</View>
					<Text style={s.tagline}>
						TRAITEUR · ÉVÉNEMENTIEL SUR LA CÔTE D’AZUR
					</Text>
					<Text style={s.title}>{devisTitle(clientInfo)}</Text>
					<View style={s.titleRule} />
				</View>

				{/* Datos del cliente */}
				<View style={s.clientBox} wrap={false}>
					<View style={s.clientCol}>
						<ClientField label="Nom" value={cleanText(clientInfo.name)} />
						<ClientField label="Email" value={cleanText(clientInfo.email)} />
						<ClientField label="Date" value={date} />
						<ClientField
							label="Convives"
							value={clientInfo.guestCount ? `${clientInfo.guestCount} personnes` : ""}
						/>
					</View>
					<View style={s.clientCol}>
						<ClientField label="Téléphone" value={cleanText(clientInfo.phone)} />
						<ClientField label="Événement" value={eventTypeLabel(clientInfo.eventType)} />
						<ClientField label="Moment" value={moment} />
						<ClientField label="Lieu" value={cleanText(clientInfo.address)} />
					</View>
				</View>

				{/* Menú */}
				<Text style={s.scriptTitle}>Menu.</Text>

				{entreeTexts.length > 0 && (
					<Section title="ENTRÉES">
						{entreeTexts.map((text, i) => (
							<Item key={i}>{text}</Item>
						))}
					</Section>
				)}

				{premiumTexts.length + classiqueTexts.length > 0 && (
					// keepWith 2: el subtítulo de la categoría y la primera carne
					<Section title="VIANDES" keepWith={2}>
						{[
							...(premiumTexts.length > 0
								? [
										<Text key="sub-premium" style={s.subcategory}>
											{MEAT_CATEGORIES.premium}
										</Text>,
										...premiumTexts.map((text, i) => <Item key={`p${i}`}>{text}</Item>),
									]
								: []),
							...(classiqueTexts.length > 0
								? [
										<Text key="sub-classique" style={s.subcategory}>
											{MEAT_CATEGORIES.classique}
										</Text>,
										...classiqueTexts.map((text, i) => <Item key={`c${i}`}>{text}</Item>),
									]
								: []),
						]}
					</Section>
				)}

				<Section title="ACCOMPAGNEMENTS & SAUCES">
					{ACCOMPAGNEMENTS.map((text) => (
						<Item key={text}>{text}</Item>
					))}
				</Section>

				{dessertText ? (
					<Section title="DESSERT">{[<Item key="dessert">{dessertText}</Item>]}</Section>
				) : null}

				{boissonsText ? (
					<Section title="BOISSONS">{[<Item key="boissons">{boissonsText}</Item>]}</Section>
				) : null}

				{materialTexts.length > 0 && (
					<Section title="MATÉRIEL">
						{materialTexts.map((text, i) => (
							<Item key={i}>{text}</Item>
						))}
					</Section>
				)}

				{/* Montos */}
				<View break={montantsOnNewPage}>
					{/* El título viaja con el primer recuadro: nunca queda solo al pie */}
					<View wrap={false}>
						<Text style={[s.scriptTitle, montantsOnNewPage ? { marginTop: 4 } : {}]}>
							Montants.
						</Text>

						<Box title="MENU">
							<Row label="Montant HT" value={eur(menu.totalHT)} />
							{hasDiscount && (
								<>
									<Row
										label={`Remise ${pct(menu.discount!.percentage)}${
											menu.discount!.reason ? ` – ${cleanText(menu.discount!.reason)}` : ""
										}`}
										value={`– ${eur(menu.discount!.amount)}`}
									/>
									<Row
										label="Montant HT après remise"
										value={eur(menu.totalHTApresRemise ?? menu.totalHT)}
									/>
								</>
							)}
							<Row label={`TVA (${pct(menu.tvaPct)})`} value={eur(menu.tva)} />
							<TotalRow label="Montant TTC" value={eur(menu.totalTTC)} />
						</Box>
					</View>

					{material && materialItems.length > 0 && (
						<Box title="MATÉRIEL">
							<Row label="Total matériel" value={eur(materialItemsTotal)} />
							{!!material.insuranceAmount && material.insuranceAmount > 0 && (
								<Row
									label={`Assurance perte et casse (${pct(material.insurancePct || 6)})`}
									value={eur(material.insuranceAmount)}
								/>
							)}
							{deliveryTotal > 0 && (
								<Row label="Livraison et reprise" value={eur(deliveryTotal)} />
							)}
							<Row label="Montant HT" value={eur(material.totalHT)} />
							<Row label={`TVA (${pct(material.tvaPct)})`} value={eur(material.tva)} />
							<TotalRow label="Montant TTC" value={eur(material.totalTTC)} />
						</Box>
					)}

					{deplacement && deplacement.totalHT > 0 && (
						<Box title="DÉPLACEMENT">
							<Row label="Distance" value={`${deplacement.distance} km`} />
							<Row label="Montant HT" value={eur(deplacement.totalHT)} />
							<Row label={`TVA (${pct(deplacement.tvaPct)})`} value={eur(deplacement.tva)} />
							<TotalRow label="Montant TTC" value={eur(deplacement.totalTTC)} />
						</Box>
					)}

					{showBoissons && (
						<Box title="BOISSONS SOFT">
							<Row label="Nombre de personnes" value={`${boissonsSoft!.totalPersons}`} />
							<Row label="Prix par personne" value={eur(boissonsSoft!.pricePerPerson)} />
							<Row label="Montant HT" value={eur(boissonsSoft!.totalHT)} />
							<Row
								label={`TVA (${pct(boissonsSoft!.tvaPct)})`}
								value={eur(boissonsSoft!.tva)}
							/>
							<TotalRow label="Montant TTC" value={eur(boissonsSoft!.totalTTC)} />
						</Box>
					)}

					{extras && extras.items.length > 0 && (
						<Box title="EXTRAS">
							{extras.items.map((item, i) => (
								<View key={i}>
									<Row label={cleanText(item.description)} value={eur(item.priceHT)} />
									<Row label={`TVA (${pct(item.tvaPct)})`} value={eur(item.tva)} />
									{extras.items.length === 1 ? (
										<TotalRow label="Montant TTC" value={eur(item.priceTTC)} />
									) : (
										<Row label="Total TTC" value={eur(item.priceTTC)} />
									)}
									{i < extras.items.length - 1 && <View style={s.itemSeparator} />}
								</View>
							))}
							{extras.items.length > 1 && (
								<>
									<View style={s.itemSeparator} />
									<Row label="Total extras HT" value={eur(extras.totalHT)} />
									<Row label="Total TVA" value={eur(extras.totalTVA)} />
									<TotalRow label="Montant TTC" value={eur(extras.totalTTC)} />
								</>
							)}
							{extras.notes ? (
								<Text style={s.boxNote}>{cleanText(extras.notes)}</Text>
							) : null}
						</Box>
					)}

					{service && service.totalHT > 0 && (
						<Box title="SERVICE">
							<Row label={`${service.mozos} serveur(s) × ${service.hours} heures`} />
							<Row label="Montant HT" value={eur(service.totalHT)} />
							<Row label={`TVA (${pct(service.tvaPct)})`} value={eur(service.tva)} />
							<TotalRow label="Montant TTC" value={eur(service.totalTTC)} />
						</Box>
					)}

					<View style={s.grandBox} wrap={false}>
						<Text style={s.grandTitle}>MONTANT GÉNÉRAL</Text>
						<Row label="Montant HT total" value={eur(totals.totalHT)} />
						<Row label="TVA totale" value={eur(totals.totalTVA)} />
						<View style={s.grandTotalRow}>
							<Text style={s.grandTotalLabel}>MONTANT TTC TOTAL</Text>
							<Text style={s.grandTotalValue}>{eur(totals.totalTTC)}</Text>
						</View>
					</View>

					{adminNotes ? (
						<Box title="NOTES IMPORTANTES">
							<Text style={s.notesText}>{cleanText(adminNotes)}</Text>
						</Box>
					) : null}

					{/* Condiciones, firma y cierre viajan juntos: el cierre nunca queda solo */}
					<View wrap={false}>
						<View style={s.termsRow}>
							<View style={s.termsBox}>
								<Text style={s.termsTitle}>CONDITIONS GÉNÉRALES</Text>
								{CONDITIONS.map((text) => (
									<Text key={text} style={s.termsText}>
										{text}
									</Text>
								))}
							</View>
							<View style={s.signatureCol}>
								<View style={s.signatureBox} />
								<Text style={s.signatureLabel}>Signature client</Text>
							</View>
						</View>
						<Text style={s.closing}>{CLOSING}</Text>
					</View>
				</View>
			</Page>
		</Document>
	);
}
