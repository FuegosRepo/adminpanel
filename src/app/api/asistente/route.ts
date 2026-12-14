import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@/utils/supabase/server'
import { createServiceClient } from '@/lib/agentApi/serviceClient'
import { describeApiError, runTurn, validateHistory, type AssistantEvent, type Decisions } from '@/lib/assistant/chat'

/**
 * Chat del Asistente del panel. Solo para usuarios logueados en el panel
 * (el proxy ya exige sesión; acá se vuelve a comprobar). Responde NDJSON:
 * una línea JSON por evento (texto, estado, acción pendiente, fin).
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

function json(status: number, message: string) {
    return Response.json({ error: message }, { status })
}

export async function POST(request: Request) {
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    if (!user) return json(401, 'Tenés que iniciar sesión en el panel.')

    if (!process.env.ANTHROPIC_API_KEY) {
        return json(503, 'Falta configurar ANTHROPIC_API_KEY en el servidor.')
    }

    let body: { messages?: unknown; decisions?: unknown }
    try {
        body = await request.json()
    } catch {
        return json(400, 'Pedido inválido.')
    }

    let messages
    try {
        messages = validateHistory(body.messages)
    } catch (err) {
        return json(400, err instanceof Error ? err.message : 'Pedido inválido.')
    }

    let decisions: Decisions | undefined
    if (body.decisions !== undefined) {
        if (!body.decisions || typeof body.decisions !== 'object' || Array.isArray(body.decisions)) {
            return json(400, 'Decisiones inválidas.')
        }
        decisions = Object.fromEntries(
            Object.entries(body.decisions as Record<string, unknown>).map(([k, v]) => [k, v === true])
        )
    }

    const anthropic = new Anthropic({ maxRetries: 1 })
    const db = createServiceClient()
    const actor = { id: `panel:${user.email ?? user.id}` }
    const encoder = new TextEncoder()

    const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
            const emit = (event: AssistantEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
            try {
                await runTurn({ anthropic, db, actor, messages, decisions, emit })
            } catch (err) {
                console.error('[asistente] error:', err)
                emit({ type: 'error', message: describeApiError(err) })
            } finally {
                controller.close()
            }
        },
    })

    return new Response(stream, {
        headers: {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Accel-Buffering': 'no',
        },
    })
}
