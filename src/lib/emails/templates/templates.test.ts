import { describe, expect, it } from 'vitest'
import { PRESET_TEMPLATES, RELANCE_TEMPLATE_ID, findPreset, isPresetId, relanceTemplate } from './presets'
import { applyTemplate, variablesFromOrder, variablesFromOrderRow, TEMPLATE_VARIABLES } from './variables'
import { templateIdForLog } from './resolveTemplate'
import { processEmailTemplate } from '../service'

describe('plantillas predefinidas', () => {
    it('son las 5 de antes, con ids únicos y estables', () => {
        expect(PRESET_TEMPLATES.map((t) => t.id)).toEqual([
            'preset:rappel-paiement',
            'preset:devis-approuve',
            'preset:devis-rejete',
            'preset:devis-mis-a-jour',
            'preset:relance-devis',
        ])
        expect(PRESET_TEMPLATES.every((t) => t.isPreset)).toBe(true)
    })

    it('la de relance es "Relance devis", tipo reminder, con el texto de siempre', () => {
        const t = relanceTemplate()
        expect(t.id).toBe(RELANCE_TEMPLATE_ID)
        expect(t.name).toBe('Relance devis')
        expect(t.type).toBe('reminder')
        expect(t.subject).toBe("Relance - Votre devis Fuegos d'Azur")
        expect(t.content).toContain('Je me permets de revenir vers vous')
    })

    it('reconoce ids predefinidos', () => {
        expect(isPresetId('preset:devis-approuve')).toBe(true)
        expect(isPresetId('3f2a…')).toBe(false)
        expect(findPreset('preset:no-existe')).toBeUndefined()
    })
})

describe('variables', () => {
    const row = {
        name: 'Marie Dubois',
        email: 'marie@example.com',
        phone: '+33 6 00 00 00 00',
        event_date: '2027-06-19',
        event_type: 'anniversaire',
        guest_count: 45,
        address: 'Nice',
    }

    it('reemplaza las 7 variables (antes el servidor dejaba {phone} y {address} sin reemplazar)', () => {
        const text = '{name} · {email} · {phone} · {eventDate} · {eventType} · {guestCount} · {address}'
        expect(applyTemplate(text, variablesFromOrderRow(row))).toBe(
            'Marie Dubois · marie@example.com · +33 6 00 00 00 00 · 19/06/2027 · anniversaire · 45 · Nice'
        )
        expect(TEMPLATE_VARIABLES).toHaveLength(7)
    })

    it('la fecha no se corre un día en husos al oeste de UTC', () => {
        expect(variablesFromOrderRow({ event_date: '2027-06-19' }).eventDate).toBe('19/06/2027')
    })

    it('valores por defecto si faltan datos', () => {
        const v = variablesFromOrderRow({})
        expect(v.name).toBe('Client')
        expect(v.eventDate).toBe('Date à définir')
        expect(v.guestCount).toBe('0')
    })

    it('la pantalla y el servidor dan el mismo resultado', () => {
        const order = {
            contact: {
                name: row.name,
                email: row.email,
                phone: row.phone,
                eventDate: row.event_date,
                eventType: row.event_type,
                guestCount: row.guest_count,
                address: row.address,
            },
        }
        const text = 'Bonjour {name}, rendez-vous le {eventDate} à {address}.'
        expect(applyTemplate(text, variablesFromOrder(order))).toBe(
            processEmailTemplate(text, variablesFromOrderRow(row))
        )
    })

    it('reemplaza todas las apariciones y deja tal cual las variables desconocidas', () => {
        expect(applyTemplate('{name} y {name} — {otra}', { name: 'Ana' })).toBe('Ana y Ana — {otra}')
    })
})

describe('templateIdForLog', () => {
    it('solo deja pasar uuid (email_logs.template_id tiene FK a email_templates)', () => {
        expect(templateIdForLog('preset:relance-devis')).toBeNull()
        expect(templateIdForLog('5')).toBeNull()
        expect(templateIdForLog(undefined)).toBeNull()
        expect(templateIdForLog('7c9e6679-7425-40de-944b-e07fc1f90ae7')).toBe('7c9e6679-7425-40de-944b-e07fc1f90ae7')
    })
})
