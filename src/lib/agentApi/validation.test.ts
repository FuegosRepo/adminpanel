import { describe, expect, it } from 'vitest'
import {
    buildAgentNote,
    existingNotes,
    isDriveFolderUrl,
    isProposalField,
    normalizeProposedValue,
    MAX_NOTE_LENGTH,
} from './validation'

describe('campos que se pueden proponer', () => {
    it('solo invitados, fecha, hora, lugar y teléfono', () => {
        for (const f of ['guest_count', 'event_date', 'event_time', 'address', 'phone']) expect(isProposalField(f)).toBe(true)
        for (const f of ['estimated_price', 'status', 'payment', 'email', 'name', 'internal_note', '__proto__']) {
            expect(isProposalField(f)).toBe(false)
        }
    })
})

describe('normalizeProposedValue', () => {
    it('invitados: entero entre 1 y 5000', () => {
        expect(normalizeProposedValue('guest_count', ' 140 ')).toEqual({ ok: true, value: 140 })
        expect(normalizeProposedValue('guest_count', '140,5').ok).toBe(false)
        expect(normalizeProposedValue('guest_count', '0').ok).toBe(false)
        expect(normalizeProposedValue('guest_count', '99999').ok).toBe(false)
        expect(normalizeProposedValue('guest_count', 'ciento cuarenta').ok).toBe(false)
    })

    it('fecha: AAAA-MM-DD y que exista', () => {
        expect(normalizeProposedValue('event_date', '2027-06-19')).toEqual({ ok: true, value: '2027-06-19' })
        expect(normalizeProposedValue('event_date', '19/06/2027').ok).toBe(false)
        expect(normalizeProposedValue('event_date', '2027-02-30').ok).toBe(false)
    })

    it('hora: HH:MM o HHhMM', () => {
        expect(normalizeProposedValue('event_time', '17:30')).toEqual({ ok: true, value: '17:30' })
        expect(normalizeProposedValue('event_time', '17h30')).toEqual({ ok: true, value: '17:30' })
        expect(normalizeProposedValue('event_time', '25:00').ok).toBe(false)
    })

    it('texto libre con límite', () => {
        expect(normalizeProposedValue('address', '79 chemin de St Christophe, Grasse').ok).toBe(true)
        expect(normalizeProposedValue('address', 'x'.repeat(301)).ok).toBe(false)
        expect(normalizeProposedValue('phone', '   ').ok).toBe(false)
    })
})

describe('isDriveFolderUrl', () => {
    it('acepta carpetas de Google Drive', () => {
        expect(isDriveFolderUrl('https://drive.google.com/drive/folders/1AbC-dEf_123')).toBe(true)
        expect(isDriveFolderUrl('https://drive.google.com/drive/u/0/folders/1AbC')).toBe(true)
    })

    it('rechaza cualquier otra cosa', () => {
        expect(isDriveFolderUrl('http://drive.google.com/drive/folders/1AbC')).toBe(false)
        expect(isDriveFolderUrl('https://drive.google.com.evil.com/drive/folders/1AbC')).toBe(false)
        expect(isDriveFolderUrl('https://drive.google.com/file/d/1AbC/view')).toBe(false)
        expect(isDriveFolderUrl('javascript:alert(1)')).toBe(false)
        expect(isDriveFolderUrl('no es un link')).toBe(false)
    })
})

describe('notas del conector', () => {
    it('se marcan como de Claude, con su origen', () => {
        const note = buildAgentNote('  Llegar a las 17 h  ', 'Mail del 12/08 — Re: Anniversaire', new Date('2026-12-05T10:00:00Z'))
        expect(note).toEqual({
            text: 'Llegar a las 17 h',
            createdAt: '2026-12-05T10:00:00.000Z',
            source: 'claude',
            sourceRef: 'Mail del 12/08 — Re: Anniversaire',
        })
    })

    it('recorta textos largos', () => {
        expect(buildAgentNote('x'.repeat(5000), undefined).text).toHaveLength(MAX_NOTE_LENGTH)
    })

    it('lee las notas existentes en todos los formatos viejos', () => {
        expect(existingNotes(null)).toEqual([])
        expect(existingNotes([{ text: 'a', createdAt: '1' }])).toEqual([{ text: 'a', createdAt: '1' }])
        expect(existingNotes({ text: 'vieja', updatedAt: '2' })).toEqual([{ text: 'vieja', createdAt: '2' }])
        expect(existingNotes('texto plano')[0].text).toBe('texto plano')
        expect(existingNotes('[{"text":"json","createdAt":"3"}]')).toEqual([{ text: 'json', createdAt: '3' }])
    })
})
