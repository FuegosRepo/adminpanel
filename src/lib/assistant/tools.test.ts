import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

vi.mock('@/lib/agentApi/functions', () => ({ AgentError: class extends Error {} }))

import { MAX_QUERY_RESULT_CHARS, isWriteTool, runTool } from './tools'

function dbWith(result: { data?: unknown; error?: { message: string } | null }) {
    const rpc = vi.fn(async () => ({ data: result.data ?? null, error: result.error ?? null }))
    return { db: { rpc } as unknown as SupabaseClient, rpc }
}

const actor = { id: 'panel:test' }

describe('consultar_datos', () => {
    it('llama a la función de solo lectura con la consulta', async () => {
        const { db, rpc } = dbWith({ data: { filas: [{ n: 3 }], cantidad: 1, cortado: false } })
        const r = await runTool(db, actor, 'consultar_datos', { consulta: '  select count(*) n from eventos ', para_que: 'contar' })
        expect(rpc).toHaveBeenCalledWith('asistente_consulta', { consulta: 'select count(*) n from eventos' })
        expect(r.isError).toBe(false)
        expect(JSON.parse(r.content).filas[0].n).toBe(3)
    })

    it('devuelve el error de Postgres para que el modelo corrija', async () => {
        const { db } = dbWith({ error: { message: 'column "precio" does not exist' } })
        const r = await runTool(db, actor, 'consultar_datos', { consulta: 'select precio from eventos' })
        expect(r.isError).toBe(true)
        expect(r.content).toContain('column "precio" does not exist')
    })

    it('rechaza una consulta vacía sin llamar a la base', async () => {
        const { db, rpc } = dbWith({})
        const r = await runTool(db, actor, 'consultar_datos', { consulta: '   ' })
        expect(r.isError).toBe(true)
        expect(rpc).not.toHaveBeenCalled()
    })

    it('corta resultados enormes', async () => {
        const filas = Array.from({ length: 200 }, (_, i) => ({ i, texto: 'x'.repeat(1000) }))
        const { db } = dbWith({ data: { filas, cantidad: 200, cortado: false } })
        const r = await runTool(db, actor, 'consultar_datos', { consulta: 'select * from eventos' })
        expect(r.content.length).toBeLessThan(MAX_QUERY_RESULT_CHARS + 200)
        expect(r.content).toContain('resultado cortado')
    })

    it('es de lectura: no pide confirmación', () => {
        expect(isWriteTool('consultar_datos')).toBe(false)
    })
})
