import { supabase } from '@/lib/supabaseClient'

/**
 * Ajustes del panel compartidos entre dispositivos (prompts de los
 * asistentes, equipo, asignaciones), en la tabla `admin_settings`
 * (migración database/2026-12-04_admin_settings.sql).
 *
 * Antes vivían solo en el localStorage del navegador de quien los editaba:
 * si cambiaba de compu o se borraba la caché, se perdían.
 *
 * Orden de lectura: base → navegador → valor por defecto.
 * - Si la base no tiene el ajuste pero el navegador sí, se sube una vez.
 * - Si la tabla todavía no existe (migración sin aplicar), todo sigue
 *   funcionando como antes, solo con el navegador.
 * - Al guardar se escribe en los dos lados: el navegador queda como respaldo.
 *
 * Las claves conservan el sufijo de versión que ya usaba localStorage: al
 * cambiar un prompt por defecto de forma importante se sube el sufijo y la
 * copia vieja queda huérfana, igual que antes.
 */

const TABLE = 'admin_settings'
let tableMissing = false

export type SaveResult = 'db' | 'local' | 'none'

function isMissingTable(error: { code?: string; message?: string }): boolean {
    const message = error.message || ''
    return (
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        (message.includes(TABLE) && /does not exist|schema cache|not find/i.test(message))
    )
}

function isPresent(value: unknown): boolean {
    if (value === undefined || value === null) return false
    if (typeof value === 'string') return value.trim().length > 0
    return true
}

// --- navegador -------------------------------------------------------------

function readLocal<T>(key: string): T | undefined {
    try {
        const raw = window.localStorage.getItem(key)
        if (raw === null) return undefined
        try {
            return JSON.parse(raw) as T
        } catch {
            // Los prompts se guardaban como texto plano, no como JSON.
            return raw as unknown as T
        }
    } catch {
        return undefined
    }
}

function writeLocal(key: string, value: unknown): boolean {
    try {
        window.localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
        return true
    } catch {
        return false
    }
}

// --- base --------------------------------------------------------------------

async function readDb<T>(key: string): Promise<T | undefined> {
    if (tableMissing) return undefined
    const { data, error } = await supabase.from(TABLE).select('value').eq('key', key).maybeSingle()
    if (error) {
        if (isMissingTable(error)) tableMissing = true
        else console.warn(`No se pudo leer el ajuste ${key}:`, error.message)
        return undefined
    }
    return data ? (data.value as T) : undefined
}

async function writeDb(key: string, value: unknown): Promise<boolean> {
    if (tableMissing) return false
    const {
        data: { user },
    } = await supabase.auth.getUser()
    const { error } = await supabase.from(TABLE).upsert({
        key,
        value,
        updated_at: new Date().toISOString(),
        updated_by: user?.id ?? null,
    })
    if (error) {
        if (isMissingTable(error)) tableMissing = true
        else console.warn(`No se pudo guardar el ajuste ${key}:`, error.message)
        return false
    }
    return true
}

// --- API -----------------------------------------------------------------------

export async function loadSetting<T>(key: string, fallback: T): Promise<T> {
    const fromDb = await readDb<T>(key)
    if (isPresent(fromDb)) {
        writeLocal(key, fromDb)
        return fromDb as T
    }

    const fromLocal = readLocal<T>(key)
    if (isPresent(fromLocal)) {
        // Primera vez con la tabla disponible: sube lo que había en este navegador.
        void writeDb(key, fromLocal)
        return fromLocal as T
    }

    return fallback
}

export async function saveSetting(key: string, value: unknown): Promise<SaveResult> {
    const local = writeLocal(key, value)
    const db = await writeDb(key, value)
    return db ? 'db' : local ? 'local' : 'none'
}

/** El peor resultado de varios guardados (para avisar una sola vez). */
export function worstResult(results: SaveResult[]): SaveResult {
    if (results.includes('none')) return 'none'
    if (results.includes('local')) return 'local'
    return 'db'
}

/** Texto del aviso al guardar, según dónde quedó. */
export function saveMessage(result: SaveResult, what: string): { ok: boolean; text: string } {
    if (result === 'db') return { ok: true, text: `${what} guardado. Vale para todos los dispositivos.` }
    if (result === 'local')
        return {
            ok: true,
            text: `${what} guardado solo en este navegador: el guardado compartido todavía no está activado.`,
        }
    return { ok: false, text: `No se pudo guardar ${what.toLowerCase()}.` }
}
