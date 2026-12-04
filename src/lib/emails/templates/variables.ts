/**
 * Variables de las plantillas de email: una sola definición para el envío
 * (servidor) y para las vistas previas (pantalla).
 *
 * Antes la pantalla reemplazaba 7 variables y el servidor solo 4: un {phone}
 * o {address} en una plantilla salía tal cual en el mail.
 */

export const TEMPLATE_VARIABLES = [
    { key: 'name', label: 'Nombre del cliente', sample: 'Marie Dubois' },
    { key: 'eventDate', label: 'Fecha del evento', sample: '14/06/2027' },
    { key: 'eventType', label: 'Tipo de evento', sample: 'Anniversaire' },
    { key: 'guestCount', label: 'Cantidad de invitados', sample: '45' },
    { key: 'email', label: 'Email del cliente', sample: 'marie.dubois@example.com' },
    { key: 'phone', label: 'Teléfono del cliente', sample: '+33 6 12 34 56 78' },
    { key: 'address', label: 'Lugar del evento', sample: 'Nice' },
] as const

export type TemplateVariableKey = (typeof TEMPLATE_VARIABLES)[number]['key']
export type TemplateVariables = Record<TemplateVariableKey, string>

/** "2027-06-14" → "14/06/2027" sin pasar por Date (evita el corrimiento de huso). */
function formatEventDate(raw: string | null | undefined): string {
    if (!raw) return 'Date à définir'
    const plain = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
    if (plain) return `${plain[3]}/${plain[2]}/${plain[1]}`
    const d = new Date(raw)
    return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString('fr-FR')
}

/** Datos del pedido, tal como vienen de catering_orders (snake_case). */
export interface OrderRowForTemplate {
    name?: string | null
    email?: string | null
    phone?: string | null
    event_date?: string | null
    event_type?: string | null
    guest_count?: number | null
    address?: string | null
}

export function variablesFromOrderRow(order: OrderRowForTemplate): TemplateVariables {
    return {
        name: order.name || 'Client',
        eventDate: formatEventDate(order.event_date),
        eventType: order.event_type || 'Événement',
        guestCount: String(order.guest_count ?? 0),
        email: order.email || '',
        phone: order.phone || '',
        address: order.address || '',
    }
}

/** Lo mismo desde un pedido ya mapeado para la pantalla (CateringOrder). */
export function variablesFromOrder(order: {
    contact: { name?: string; email?: string; phone?: string; eventDate?: string; eventType?: string; guestCount?: number; address?: string }
}): TemplateVariables {
    const c = order.contact
    return variablesFromOrderRow({
        name: c.name,
        email: c.email,
        phone: c.phone,
        event_date: c.eventDate,
        event_type: c.eventType,
        guest_count: c.guestCount,
        address: c.address,
    })
}

export const SAMPLE_VARIABLES: TemplateVariables = Object.fromEntries(
    TEMPLATE_VARIABLES.map((v) => [v.key, v.sample])
) as TemplateVariables

/** Reemplaza {variable} por su valor. Las que no existen quedan tal cual. */
export function applyTemplate(text: string, variables: Partial<Record<string, string | number>>): string {
    let result = text
    for (const [key, value] of Object.entries(variables)) {
        if (value === undefined || value === null) continue
        // split/join en vez de replaceAll: el target de TypeScript es es2020.
        result = result.split(`{${key}}`).join(String(value))
    }
    return result
}
