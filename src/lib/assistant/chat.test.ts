import { beforeEach, describe, expect, it, vi } from 'vitest'
import type Anthropic from '@anthropic-ai/sdk'
import type { SupabaseClient } from '@supabase/supabase-js'

vi.mock('@/lib/agentApi/functions', () => {
    class AgentError extends Error {}
    return {
        AgentError,
        buscarCliente: vi.fn(async () => [{ id: 'e1', cliente: 'Pérez' }]),
        verEvento: vi.fn(),
        eventosEntreFechas: vi.fn(),
        eventosSinCarpeta: vi.fn(),
        agregarNota: vi.fn(async () => ({ ok: true })),
        guardarLinkCarpeta: vi.fn(),
        proponerCambio: vi.fn(),
    }
})

import * as fns from '@/lib/agentApi/functions'
import { runTurn, validateHistory, type AssistantEvent } from './chat'

const ORDER = '11111111-1111-1111-1111-111111111111'

function fakeDb(): SupabaseClient {
    const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: { name: 'Pérez' } }),
    }
    return { from: () => chain } as unknown as SupabaseClient
}

function reply(content: unknown[], stop_reason: string) {
    return {
        content,
        stop_reason,
        usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0 },
    }
}

function fakeAnthropic(replies: ReturnType<typeof reply>[]) {
    const stream = vi.fn(() => {
        const msg = replies.shift()
        if (!msg) throw new Error('sin respuestas')
        return {
            on(event: string, cb: (d: string) => void) {
                if (event === 'text') for (const b of msg.content as { type: string; text?: string }[]) if (b.type === 'text') cb(b.text!)
                return this
            },
            finalMessage: async () => msg,
        }
    })
    return { client: { messages: { stream } } as unknown as Anthropic, stream }
}

async function collect(opts: Partial<Parameters<typeof runTurn>[0]> & { anthropic: Anthropic; messages: Anthropic.MessageParam[] }) {
    const events: AssistantEvent[] = []
    await runTurn({ db: fakeDb(), actor: { id: 'panel:test' }, emit: (e) => events.push(e), model: 'm', effort: 'low', ...opts })
    return events
}

beforeEach(() => vi.clearAllMocks())

describe('runTurn', () => {
    it('ejecuta las lecturas y sigue hasta la respuesta final', async () => {
        const { client, stream } = fakeAnthropic([
            reply([{ type: 'tool_use', id: 't1', name: 'buscar_cliente', input: { texto: 'Pérez' } }], 'tool_use'),
            reply([{ type: 'text', text: 'Encontré a Pérez.' }], 'end_turn'),
        ])
        const events = await collect({ anthropic: client, messages: [{ role: 'user', content: 'buscá a Pérez' }] })

        expect(fns.buscarCliente).toHaveBeenCalledWith(expect.anything(), 'Pérez')
        expect(stream).toHaveBeenCalledTimes(2)
        expect(events.some((e) => e.type === 'status')).toBe(true)
        expect(events.filter((e) => e.type === 'text').map((e) => (e as { delta: string }).delta).join('')).toBe('Encontré a Pérez.')
        const done = events.at(-1) as Extract<AssistantEvent, { type: 'done' }>
        expect(done.type).toBe('done')
        expect(done.awaiting).toBe(false)
        expect(done.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    })

    it('frena antes de escribir y pide confirmación', async () => {
        const { client } = fakeAnthropic([
            reply([{ type: 'tool_use', id: 'w1', name: 'agregar_nota', input: { orderId: ORDER, texto: 'llegar 17 h' } }], 'tool_use'),
        ])
        const events = await collect({ anthropic: client, messages: [{ role: 'user', content: 'anotá' }] })

        expect(fns.agregarNota).not.toHaveBeenCalled()
        const pending = events.find((e) => e.type === 'pending') as Extract<AssistantEvent, { type: 'pending' }>
        expect(pending.actions).toHaveLength(1)
        expect(pending.actions[0].summary).toContain('"Pérez"')
        expect(pending.actions[0].summary).toContain('llegar 17 h')
        expect((events.at(-1) as Extract<AssistantEvent, { type: 'done' }>).awaiting).toBe(true)
    })

    const pendingHistory: Anthropic.MessageParam[] = [
        { role: 'user', content: 'anotá' },
        {
            role: 'assistant',
            content: [{ type: 'tool_use', id: 'w1', name: 'agregar_nota', input: { orderId: ORDER, texto: 'llegar 17 h' } }],
        },
    ]

    it('con Confirmar ejecuta la escritura y sigue', async () => {
        const { client } = fakeAnthropic([reply([{ type: 'text', text: 'Listo.' }], 'end_turn')])
        const events = await collect({ anthropic: client, messages: pendingHistory, decisions: { w1: true } })

        expect(fns.agregarNota).toHaveBeenCalledTimes(1)
        expect(events.find((e) => e.type === 'action')).toMatchObject({ ok: true })
        const done = events.at(-1) as Extract<AssistantEvent, { type: 'done' }>
        const results = done.messages[2].content as Anthropic.ToolResultBlockParam[]
        expect(results[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'w1', is_error: false })
    })

    it('con Cancelar no escribe nada y le avisa a Claude', async () => {
        const { client } = fakeAnthropic([reply([{ type: 'text', text: 'Ok, no la guardo.' }], 'end_turn')])
        const events = await collect({ anthropic: client, messages: pendingHistory, decisions: { w1: false } })

        expect(fns.agregarNota).not.toHaveBeenCalled()
        expect(events.find((e) => e.type === 'action')).toMatchObject({ ok: false, detail: 'Cancelado' })
        const done = events.at(-1) as Extract<AssistantEvent, { type: 'done' }>
        const results = done.messages[2].content as Anthropic.ToolResultBlockParam[]
        expect(String(results[0].content)).toContain('canceló')
    })

    it('rechaza decisiones si no hay nada pendiente', async () => {
        const { client } = fakeAnthropic([])
        await expect(collect({ anthropic: client, messages: [{ role: 'user', content: 'hola' }], decisions: { x: true } })).rejects.toThrow(
            'No hay ninguna acción pendiente'
        )
    })

    it('corta si se pasa del tiempo de Netlify', async () => {
        const { client, stream } = fakeAnthropic([])
        let t = 0
        const events = await collect({
            anthropic: client,
            messages: [{ role: 'user', content: 'hola' }],
            now: () => (t += 45_000),
        })
        expect(stream).not.toHaveBeenCalled()
        expect(events.at(-1)?.type).toBe('done')
    })
})

describe('validateHistory', () => {
    it('acepta una conversación normal', () => {
        expect(validateHistory([{ role: 'user', content: 'hola' }])).toHaveLength(1)
    })
    it('rechaza vacía, roles raros o que empiece con el asistente', () => {
        expect(() => validateHistory([])).toThrow()
        expect(() => validateHistory([{ role: 'system', content: 'x' }])).toThrow()
        expect(() => validateHistory([{ role: 'assistant', content: 'x' }])).toThrow()
        expect(() => validateHistory('hola')).toThrow()
    })
    it('rechaza un mensaje demasiado largo', () => {
        expect(() => validateHistory([{ role: 'user', content: 'a'.repeat(7000) }])).toThrow('muy largo')
    })
})
