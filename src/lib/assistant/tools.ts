import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
    AgentError,
    agregarNota,
    buscarCliente,
    eventosEntreFechas,
    eventosSinCarpeta,
    guardarLinkCarpeta,
    proponerCambio,
    verEvento,
    type Actor,
} from '@/lib/agentApi/functions'
import { PROPOSAL_FIELDS } from '@/lib/agentApi/validation'

/**
 * Herramientas del Asistente del panel. Son las mismas funciones que usa el
 * conector de Claude (src/lib/agentApi/functions.ts), con los mismos límites.
 * Las de lectura se ejecutan directo; las de escritura esperan a que la
 * persona apriete Confirmar en el chat.
 */

const orderId = {
    type: 'string',
    description: 'Id del evento (lo devuelven buscar_cliente, eventos_de_la_semana y eventos_sin_carpeta).',
} as const

export const ASSISTANT_TOOLS: Anthropic.Tool[] = [
    {
        name: 'consultar_datos',
        description:
            'Corre una consulta SQL de solo lectura (PostgreSQL, un solo SELECT) sobre las vistas del sistema: eventos, presupuestos, cobros, devis_externos, productos, mails_enviados, mise_en_place y propuestas_cambio. ' +
            'Usala para conteos, totales, rankings, comparaciones y cualquier pregunta sobre muchos eventos o sobre un período. Devuelve hasta 200 filas.',
        input_schema: {
            type: 'object',
            properties: {
                consulta: { type: 'string', description: 'Un solo SELECT (o WITH ... SELECT), sin punto y coma.' },
                para_que: { type: 'string', description: 'En pocas palabras, qué querés averiguar (se muestra mientras corre).' },
            },
            required: ['consulta'],
        },
    },
    {
        name: 'buscar_cliente',
        description: 'Busca eventos por nombre o mail del cliente. Devuelve hasta 10, del más reciente al más viejo.',
        input_schema: {
            type: 'object',
            properties: { texto: { type: 'string', description: 'Parte del nombre o del mail del cliente.' } },
            required: ['texto'],
        },
    },
    {
        name: 'ver_evento',
        description:
            'Datos completos de un evento: cliente, fecha, invitados, lugar, menú del presupuesto, total, cobros, notas y propuestas pendientes.',
        input_schema: { type: 'object', properties: { orderId }, required: ['orderId'] },
    },
    {
        name: 'eventos_de_la_semana',
        description: 'Eventos (no rechazados) entre dos fechas, inclusive. Rango máximo de dos meses.',
        input_schema: {
            type: 'object',
            properties: {
                desde: { type: 'string', description: 'Fecha inicial, AAAA-MM-DD.' },
                hasta: { type: 'string', description: 'Fecha final, AAAA-MM-DD.' },
            },
            required: ['desde', 'hasta'],
        },
    },
    {
        name: 'eventos_sin_carpeta',
        description: 'Eventos aceptados, de hoy en adelante, que todavía no tienen carpeta de Drive guardada.',
        input_schema: { type: 'object', properties: {} },
    },
    {
        name: 'agregar_nota',
        description:
            'Agrega una nota interna al evento (por ejemplo "llegar a las 17 h"). Solo agrega: no edita ni borra notas. La persona la confirma antes de guardarse.',
        input_schema: {
            type: 'object',
            properties: {
                orderId,
                texto: { type: 'string', description: 'Texto de la nota, en español.' },
                origen: { type: 'string', description: 'De dónde sale, si viene de un mail: fecha y asunto.' },
            },
            required: ['orderId', 'texto'],
        },
    },
    {
        name: 'guardar_link_carpeta',
        description:
            'Guarda el link de la carpeta de Google Drive del evento. Solo si el evento todavía no tiene una. La persona lo confirma antes de guardarse.',
        input_schema: {
            type: 'object',
            properties: {
                orderId,
                url: { type: 'string', description: 'Link a la carpeta: https://drive.google.com/drive/folders/...' },
            },
            required: ['orderId', 'url'],
        },
    },
    {
        name: 'proponer_cambio',
        description:
            'Propone cambiar un dato del evento. NO aplica el cambio: queda pendiente hasta que una persona lo acepte en Gestión. ' +
            `Campos permitidos: ${Object.entries(PROPOSAL_FIELDS)
                .map(([k, v]) => `${k} (${v.label})`)
                .join(', ')}.`,
        input_schema: {
            type: 'object',
            properties: {
                orderId,
                campo: { type: 'string', enum: Object.keys(PROPOSAL_FIELDS) },
                valor: { type: 'string', description: 'Valor nuevo. Fecha AAAA-MM-DD, hora HH:MM, invitados como número.' },
                cita: { type: 'string', description: 'Frase que justifica el cambio (de un mail o de lo que dijo la persona).' },
            },
            required: ['orderId', 'campo', 'valor'],
        },
    },
]

export const WRITE_TOOLS = new Set(['agregar_nota', 'guardar_link_carpeta', 'proponer_cambio'])

export function isWriteTool(name: string): boolean {
    return WRITE_TOOLS.has(name)
}

type Input = Record<string, unknown>

function str(input: Input, key: string): string {
    const v = input[key]
    return typeof v === 'string' ? v : ''
}

function optStr(input: Input, key: string): string | undefined {
    const v = input[key]
    return typeof v === 'string' && v.trim() ? v : undefined
}

/** Tope de lo que se le devuelve al modelo por consulta (~15k tokens). */
export const MAX_QUERY_RESULT_CHARS = 60_000

/** consultar_datos: SELECT sobre el esquema `asistente` vía public.asistente_consulta (solo lectura, 200 filas). */
async function consultarDatos(db: SupabaseClient, consulta: string): Promise<{ content: string; isError: boolean }> {
    const q = consulta.trim()
    if (!q) return { content: 'Falta la consulta.', isError: true }
    const { data, error } = await db.rpc('asistente_consulta', { consulta: q })
    if (error) {
        // Son errores de Postgres (columna que no existe, sintaxis, consulta muy pesada): le sirven al modelo para corregir.
        return { content: `La consulta falló: ${error.message}`, isError: true }
    }
    let text = JSON.stringify(data)
    if (text.length > MAX_QUERY_RESULT_CHARS) {
        text =
            text.slice(0, MAX_QUERY_RESULT_CHARS) +
            '… [resultado cortado por largo: pedí menos columnas o agregá con GROUP BY]'
    }
    return { content: text, isError: false }
}

/** Ejecuta una herramienta y devuelve el texto para el tool_result. */
export async function runTool(
    db: SupabaseClient,
    actor: Actor,
    name: string,
    rawInput: unknown
): Promise<{ content: string; isError: boolean }> {
    const input: Input = rawInput && typeof rawInput === 'object' ? (rawInput as Input) : {}
    try {
        let result: unknown
        switch (name) {
            case 'consultar_datos':
                return await consultarDatos(db, str(input, 'consulta'))
            case 'buscar_cliente':
                result = await buscarCliente(db, str(input, 'texto'))
                break
            case 'ver_evento':
                result = await verEvento(db, str(input, 'orderId'))
                break
            case 'eventos_de_la_semana':
                result = await eventosEntreFechas(db, str(input, 'desde'), str(input, 'hasta'))
                break
            case 'eventos_sin_carpeta':
                result = await eventosSinCarpeta(db)
                break
            case 'agregar_nota':
                result = await agregarNota(db, actor, {
                    orderId: str(input, 'orderId'),
                    texto: str(input, 'texto'),
                    origen: optStr(input, 'origen'),
                })
                break
            case 'guardar_link_carpeta':
                result = await guardarLinkCarpeta(db, actor, { orderId: str(input, 'orderId'), url: str(input, 'url') })
                break
            case 'proponer_cambio':
                result = await proponerCambio(db, actor, {
                    orderId: str(input, 'orderId'),
                    campo: str(input, 'campo'),
                    valor: str(input, 'valor'),
                    cita: optStr(input, 'cita'),
                })
                break
            default:
                return { content: `No existe la herramienta ${name}.`, isError: true }
        }
        return { content: JSON.stringify(result), isError: false }
    } catch (err) {
        if (err instanceof AgentError) return { content: err.message, isError: true }
        console.error(`[asistente] error en ${name}:`, err)
        return { content: 'Error interno al ejecutar la herramienta.', isError: true }
    }
}

/** Texto corto en español para mostrar en la tarjeta de confirmación. */
export function describeWrite(name: string, rawInput: unknown, eventName: string | null): string {
    const input: Input = rawInput && typeof rawInput === 'object' ? (rawInput as Input) : {}
    const evento = eventName ? `"${eventName}"` : 'el evento'
    switch (name) {
        case 'agregar_nota':
            return `Agregar una nota a ${evento}: «${str(input, 'texto')}»`
        case 'guardar_link_carpeta':
            return `Guardar la carpeta de Drive de ${evento}: ${str(input, 'url')}`
        case 'proponer_cambio': {
            const campo = str(input, 'campo')
            const label = (PROPOSAL_FIELDS as Record<string, { label: string }>)[campo]?.label ?? campo
            return `Proponer en ${evento}: ${label} → ${str(input, 'valor')} (queda pendiente para aceptar en Gestión)`
        }
        default:
            return name
    }
}

/** Etiqueta mientras corre una lectura ("Buscando cliente…"). */
export const TOOL_STATUS: Record<string, string> = {
    consultar_datos: 'Consultando los datos…',
    buscar_cliente: 'Buscando cliente…',
    ver_evento: 'Leyendo el evento…',
    eventos_de_la_semana: 'Consultando eventos…',
    eventos_sin_carpeta: 'Buscando eventos sin carpeta…',
    agregar_nota: 'Guardando la nota…',
    guardar_link_carpeta: 'Guardando la carpeta…',
    proponer_cambio: 'Guardando la propuesta…',
}
