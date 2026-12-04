/**
 * Reglas del conector de Claude que no dependen de la base: qué se puede
 * proponer, cómo se valida y cómo se arma una nota. Sin dependencias de
 * servidor, para poder testearlas y reusarlas en el panel.
 */

/** Campos del pedido que Claude puede proponer cambiar. Cualquier otro se rechaza. */
export const PROPOSAL_FIELDS = {
    guest_count: { label: 'Invitados', column: 'guest_count' },
    event_date: { label: 'Fecha del evento', column: 'event_date' },
    event_time: { label: 'Hora', column: 'event_time' },
    address: { label: 'Lugar', column: 'address' },
    phone: { label: 'Teléfono', column: 'phone' },
} as const

export type ProposalField = keyof typeof PROPOSAL_FIELDS

export function isProposalField(value: string): value is ProposalField {
    return Object.prototype.hasOwnProperty.call(PROPOSAL_FIELDS, value)
}

/**
 * Normaliza y valida el valor propuesto. Devuelve el valor listo para guardar
 * en la columna, o un error legible para Claude.
 */
export function normalizeProposedValue(
    field: ProposalField,
    raw: string
): { ok: true; value: string | number } | { ok: false; error: string } {
    const value = raw.trim()
    if (!value) return { ok: false, error: 'El valor propuesto está vacío.' }

    switch (field) {
        case 'guest_count': {
            if (!/^\d{1,5}$/.test(value)) return { ok: false, error: 'La cantidad de invitados tiene que ser un número entero.' }
            const n = Number(value)
            if (n < 1 || n > 5000) return { ok: false, error: 'La cantidad de invitados tiene que estar entre 1 y 5000.' }
            return { ok: true, value: n }
        }
        case 'event_date': {
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
            if (!m) return { ok: false, error: 'La fecha tiene que tener el formato AAAA-MM-DD.' }
            const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
            if (d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) {
                return { ok: false, error: 'Esa fecha no existe.' }
            }
            return { ok: true, value }
        }
        case 'event_time': {
            if (!/^([01]\d|2[0-3])[:h][0-5]\d$/.test(value)) return { ok: false, error: 'La hora tiene que tener el formato HH:MM.' }
            return { ok: true, value: value.replace('h', ':') }
        }
        case 'address':
        case 'phone': {
            if (value.length > 300) return { ok: false, error: 'El valor es demasiado largo.' }
            return { ok: true, value }
        }
    }
}

/** Solo carpetas de Google Drive (https). */
export function isDriveFolderUrl(url: string): boolean {
    try {
        const u = new URL(url.trim())
        return u.protocol === 'https:' && u.hostname === 'drive.google.com' && /\/folders\/[\w-]+/.test(u.pathname)
    } catch {
        return false
    }
}

export const MAX_NOTE_LENGTH = 2000

/** Nota tal como se guarda en catering_orders.internal_note. */
export interface StoredNote {
    text: string
    createdAt: string
    /** "claude" cuando la cargó el conector; ausente en las escritas en el panel. */
    source?: 'claude'
    /** De dónde salió: por ejemplo "Mail del 12/08 — Re: Mariage juin". */
    sourceRef?: string
}

export function buildAgentNote(text: string, sourceRef: string | undefined, now: Date = new Date()): StoredNote {
    const clean = text.trim().slice(0, MAX_NOTE_LENGTH)
    const note: StoredNote = { text: clean, createdAt: now.toISOString(), source: 'claude' }
    const ref = sourceRef?.trim().slice(0, 300)
    if (ref) note.sourceRef = ref
    return note
}

/** Las notas existentes en cualquiera de los formatos viejos, como arreglo. */
export function existingNotes(raw: unknown): StoredNote[] {
    if (!raw) return []
    let data = raw
    if (typeof data === 'string') {
        try {
            data = JSON.parse(data)
        } catch {
            return [{ text: String(raw), createdAt: new Date().toISOString() }]
        }
    }
    if (Array.isArray(data)) return data as StoredNote[]
    if (typeof data === 'object' && data !== null) {
        const obj = data as { text?: string; createdAt?: string; updatedAt?: string }
        return [{ text: obj.text || '', createdAt: obj.createdAt || obj.updatedAt || new Date().toISOString() }]
    }
    return []
}
