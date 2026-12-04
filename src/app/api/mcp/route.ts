import { createMcpHandler, withMcpAuth } from 'mcp-handler'
import { z } from 'zod'
import { authConfigFromEnv, verifyAgentToken } from '@/lib/agentApi/auth'
import { createServiceClient } from '@/lib/agentApi/serviceClient'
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
 * Conector de Claude (servidor MCP, Streamable HTTP sin estado).
 *
 * Se agrega en Claude Team como conector personalizado con la URL pública de
 * esta ruta (MCP_RESOURCE_URL). Autenticación: OAuth con WorkOS AuthKit (ver
 * lib/agentApi/auth.ts). Sin token válido de un usuario autorizado: 401.
 *
 * Las herramientas no pueden aprobar presupuestos, cambiar precios, mandar
 * mails, cobrar ni borrar. Claude lee mails escritos por terceros en la misma
 * conversación: lo que pueda pedir un mail queda limitado a notas y propuestas.
 */

export const maxDuration = 30

const READ = { readOnlyHint: true, openWorldHint: false } as const
const ADDITIVE_WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const

function ok(data: unknown) {
    return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] }
}

function fail(error: unknown) {
    const message =
        error instanceof AgentError
            ? error.message
            : 'Error interno del panel. Si se repite, avisar al administrador.'
    if (!(error instanceof AgentError)) console.error('[conector] error inesperado:', error)
    return { content: [{ type: 'text' as const, text: message }], isError: true }
}

function actorFrom(ctx: { http?: { authInfo?: { extra?: Record<string, unknown> } } }): Actor {
    const subject = ctx.http?.authInfo?.extra?.subject
    return { id: typeof subject === 'string' ? subject : 'desconocido' }
}

const orderId = z.string().describe('Id del evento (lo devuelven buscar_cliente, eventos_de_la_semana y eventos_sin_carpeta).')

const handler = createMcpHandler((server) => {
    server.registerTool(
        'buscar_cliente',
        {
            title: 'Buscar cliente',
            description: 'Busca eventos por nombre o mail del cliente. Devuelve hasta 10, del más reciente al más viejo.',
            inputSchema: z.object({ texto: z.string().describe('Parte del nombre o del mail del cliente.') }),
            annotations: READ,
        },
        async ({ texto }) => {
            try {
                return ok(await buscarCliente(createServiceClient(), texto))
            } catch (e) {
                return fail(e)
            }
        }
    )

    server.registerTool(
        'ver_evento',
        {
            title: 'Ver evento',
            description:
                'Datos completos de un evento: cliente, fecha, invitados, lugar, menú del presupuesto, total, cobros, notas y propuestas pendientes.',
            inputSchema: z.object({ orderId }),
            annotations: READ,
        },
        async ({ orderId: id }) => {
            try {
                return ok(await verEvento(createServiceClient(), id))
            } catch (e) {
                return fail(e)
            }
        }
    )

    server.registerTool(
        'eventos_de_la_semana',
        {
            title: 'Eventos entre dos fechas',
            description: 'Eventos (no rechazados) entre dos fechas, inclusive. Rango máximo de dos meses.',
            inputSchema: z.object({
                desde: z.string().describe('Fecha inicial, AAAA-MM-DD.'),
                hasta: z.string().describe('Fecha final, AAAA-MM-DD.'),
            }),
            annotations: READ,
        },
        async ({ desde, hasta }) => {
            try {
                return ok(await eventosEntreFechas(createServiceClient(), desde, hasta))
            } catch (e) {
                return fail(e)
            }
        }
    )

    server.registerTool(
        'eventos_sin_carpeta',
        {
            title: 'Eventos aceptados sin carpeta',
            description:
                'Eventos aceptados, de hoy en adelante, que todavía no tienen carpeta de Drive guardada. Para crear las carpetas con el conector de Drive y después guardar el link.',
            annotations: READ,
        },
        async () => {
            try {
                return ok(await eventosSinCarpeta(createServiceClient()))
            } catch (e) {
                return fail(e)
            }
        }
    )

    server.registerTool(
        'agregar_nota',
        {
            title: 'Agregar nota al evento',
            description:
                'Agrega una nota interna al evento (por ejemplo "llegar a las 17 h"). Solo agrega: no edita ni borra notas. Queda marcada como cargada por Claude.',
            inputSchema: z.object({
                orderId,
                texto: z.string().describe('Texto de la nota, en español.'),
                origen: z
                    .string()
                    .optional()
                    .describe('De dónde sale, si viene de un mail: fecha y asunto, ej. "Mail del 12/08 — Re: Anniversaire".'),
            }),
            annotations: ADDITIVE_WRITE,
        },
        async (args, ctx) => {
            try {
                return ok(await agregarNota(createServiceClient(), actorFrom(ctx), args))
            } catch (e) {
                return fail(e)
            }
        }
    )

    server.registerTool(
        'guardar_link_carpeta',
        {
            title: 'Guardar link de la carpeta de Drive',
            description:
                'Guarda el link de la carpeta de Google Drive del evento. Solo si el evento todavía no tiene una; cambiarla se hace desde el panel.',
            inputSchema: z.object({
                orderId,
                url: z.string().describe('Link a la carpeta: https://drive.google.com/drive/folders/…'),
            }),
            annotations: { ...ADDITIVE_WRITE, idempotentHint: true },
        },
        async (args, ctx) => {
            try {
                return ok(await guardarLinkCarpeta(createServiceClient(), actorFrom(ctx), args))
            } catch (e) {
                return fail(e)
            }
        }
    )

    server.registerTool(
        'proponer_cambio',
        {
            title: 'Proponer un cambio en el evento',
            description:
                'Propone cambiar un dato del evento a partir de lo que dice un mail. NO aplica el cambio: queda pendiente hasta que una persona lo acepte en el panel. ' +
                `Campos permitidos: ${Object.entries(PROPOSAL_FIELDS)
                    .map(([k, v]) => `${k} (${v.label})`)
                    .join(', ')}.`,
            inputSchema: z.object({
                orderId,
                campo: z.enum(Object.keys(PROPOSAL_FIELDS) as [string, ...string[]]),
                valor: z.string().describe('Valor nuevo. Fecha AAAA-MM-DD, hora HH:MM, invitados como número.'),
                cita: z.string().optional().describe('Frase textual del mail que justifica el cambio.'),
                linkHilo: z.string().optional().describe('Link al hilo de Gmail, si lo tenés.'),
            }),
            annotations: ADDITIVE_WRITE,
        },
        async (args, ctx) => {
            try {
                return ok(await proponerCambio(createServiceClient(), actorFrom(ctx), args))
            } catch (e) {
                return fail(e)
            }
        }
    )
})

const authHandler = withMcpAuth(handler, (_req, token) => verifyAgentToken(token, authConfigFromEnv()), {
    required: true,
    resourceMetadataPath: '/.well-known/oauth-protected-resource',
})

export { authHandler as GET, authHandler as POST }
