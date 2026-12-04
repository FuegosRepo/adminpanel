import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Base simulada: un Map con lo que habría en admin_settings, o un error de
 * "tabla inexistente" (migración sin aplicar).
 */
const db = {
	rows: new Map<string, unknown>(),
	missingTable: false,
	upserts: [] as Array<{ key: string; value: unknown }>,
};

const missingError = { code: "PGRST205", message: "Could not find the table 'public.admin_settings' in the schema cache" };

vi.mock("@/lib/supabaseClient", () => ({
	supabase: {
		auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
		from: () => ({
			select: () => ({
				eq: (_col: string, key: string) => ({
					maybeSingle: async () =>
						db.missingTable
							? { data: null, error: missingError }
							: { data: db.rows.has(key) ? { value: db.rows.get(key) } : null, error: null },
				}),
			}),
			upsert: async (row: { key: string; value: unknown }) => {
				if (db.missingTable) return { error: missingError };
				db.upserts.push(row);
				db.rows.set(row.key, row.value);
				return { error: null };
			},
		}),
	},
}));

// localStorage en memoria: en este entorno de tests window.localStorage no existe.
const memoryStorage = (() => {
	let store = new Map<string, string>();
	return {
		getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
		setItem: (k: string, v: string) => void store.set(k, String(v)),
		removeItem: (k: string) => void store.delete(k),
		clear: () => void (store = new Map()),
		key: (i: number) => Array.from(store.keys())[i] ?? null,
		get length() {
			return store.size;
		},
	};
})();
Object.defineProperty(window, "localStorage", { value: memoryStorage, configurable: true });

// El módulo recuerda que la tabla falta; se recarga en cada test.
async function load() {
	vi.resetModules();
	return import("./adminSettings");
}

beforeEach(() => {
	db.rows.clear();
	db.upserts = [];
	db.missingTable = false;
	window.localStorage.clear();
});

describe("loadSetting", () => {
	it("sin tabla todavía: usa lo del navegador, como antes", async () => {
		db.missingTable = true;
		window.localStorage.setItem("k.prompt", "Mi prompt editado");
		const { loadSetting } = await load();
		expect(await loadSetting("k.prompt", "por defecto")).toBe("Mi prompt editado");
	});

	it("sin tabla ni nada guardado: valor por defecto", async () => {
		db.missingTable = true;
		const { loadSetting } = await load();
		expect(await loadSetting("k.prompt", "por defecto")).toBe("por defecto");
	});

	it("tabla vacía y navegador con datos: los sube una vez", async () => {
		window.localStorage.setItem("k.staff", JSON.stringify([{ id: "1", name: "Ana" }]));
		const { loadSetting } = await load();
		expect(await loadSetting("k.staff", [])).toEqual([{ id: "1", name: "Ana" }]);
		await vi.waitFor(() => expect(db.upserts).toHaveLength(1));
		expect(db.rows.get("k.staff")).toEqual([{ id: "1", name: "Ana" }]);
	});

	it("la base manda sobre el navegador, y deja una copia local", async () => {
		db.rows.set("k.prompt", "Prompt de la base");
		window.localStorage.setItem("k.prompt", "Prompt viejo del navegador");
		const { loadSetting } = await load();
		expect(await loadSetting("k.prompt", "por defecto")).toBe("Prompt de la base");
		expect(window.localStorage.getItem("k.prompt")).toBe("Prompt de la base");
		expect(db.upserts).toHaveLength(0);
	});

	it("lee prompts viejos guardados como texto plano (no JSON)", async () => {
		db.missingTable = true;
		window.localStorage.setItem("k.prompt", "Sos un asistente de compras: {regla}");
		const { loadSetting } = await load();
		expect(await loadSetting("k.prompt", "")).toBe("Sos un asistente de compras: {regla}");
	});

	it("un texto vacío no cuenta como guardado", async () => {
		db.rows.set("k.prompt", "   ");
		const { loadSetting } = await load();
		expect(await loadSetting("k.prompt", "por defecto")).toBe("por defecto");
	});
});

describe("saveSetting", () => {
	it("guarda en la base y en el navegador", async () => {
		const { saveSetting } = await load();
		expect(await saveSetting("k.assignments", { o1: ["1"] })).toBe("db");
		expect(db.rows.get("k.assignments")).toEqual({ o1: ["1"] });
		expect(JSON.parse(window.localStorage.getItem("k.assignments")!)).toEqual({ o1: ["1"] });
	});

	it("sin tabla: queda en el navegador y lo dice", async () => {
		db.missingTable = true;
		const { saveSetting, saveMessage } = await load();
		const result = await saveSetting("k.prompt", "nuevo");
		expect(result).toBe("local");
		expect(window.localStorage.getItem("k.prompt")).toBe("nuevo");
		expect(saveMessage(result, "Prompt").text).toMatch(/solo en este navegador/);
	});

	it("los textos se guardan en el navegador sin comillas, como antes", async () => {
		const { saveSetting } = await load();
		await saveSetting("k.prompt", "texto");
		expect(window.localStorage.getItem("k.prompt")).toBe("texto");
	});
});

describe("worstResult", () => {
	it("avisa por el peor de varios guardados", async () => {
		const { worstResult } = await load();
		expect(worstResult(["db", "db"])).toBe("db");
		expect(worstResult(["db", "local"])).toBe("local");
		expect(worstResult(["local", "none"])).toBe("none");
	});
});
