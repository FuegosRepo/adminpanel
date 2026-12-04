import { beforeEach, describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AgentError, agregarNota, guardarLinkCarpeta, proponerCambio, buscarCliente } from './functions'

/**
 * Base simulada mínima: guarda filas por tabla y registra cada operación,
 * para comprobar qué escribe cada función (y qué NO escribe).
 */
type Row = Record<string, unknown>
const ORDER_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7'

function fakeDb(initial: Record<string, Row[]>) {
    const tables: Record<string, Row[]> = JSON.parse(JSON.stringify(initial))
    const writes: Array<{ table: string; op: 'update' | 'insert'; values: Row }> = []

    function builder(table: string) {
        let op: 'select' | 'update' | 'insert' = 'select'
        let values: Row = {}
        const filters: Array<(r: Row) => boolean> = []
        const rows = () => (tables[table] ||= []).filter((r) => filters.every((f) => f(r)))
        const run = () => {
            if (op === 'update') {
                const matched = rows()
                matched.forEach((r) => Object.assign(r, values))
                writes.push({ table, op, values })
                return { data: matched, error: null }
            }
            if (op === 'insert') {
                const row = { id: `new-${writes.length}`, ...values }
                tables[table].push(row)
                writes.push({ table, op, values })
                return { data: [row], error: null }
            }
            return { data: rows(), error: null }
        }
        const b = {
            select: () => b,
            eq: (col: string, v: unknown) => (filters.push((r) => r[col] === v), b),
            is: (col: string, v: unknown) => (filters.push((r) => (r[col] ?? null) === v), b),
            neq: () => b,
            gte: () => b,
            lte: () => b,
            or: () => b,
            order: () => b,
            limit: () => b,
            update: (v: Row) => ((op = 'update'), (values = v), b),
            insert: (v: Row) => ((op = 'insert'), (values = v), (tables[table] ||= []), b),
            maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
            single: async () => ({ data: run().data[0] ?? null, error: null }),
            then: (resolve: (v: unknown) => void) => resolve(run()),
        }
        return b
    }

    return { db: { from: builder } as unknown as SupabaseClient, tables, writes }
}

const actor = { id: 'user_jero' }
let fake: ReturnType<typeof fakeDb>

beforeEach(() => {
    fake = fakeDb({
        catering_orders: [
            {
                id: ORDER_ID,
                name: 'Jean Dupont',
                guest_count: 120,
                event_date: '2027-06-19',
                drive_folder_url: null,
                internal_note: [{ text: 'Nota vieja del panel', createdAt: '2026-11-01T00:00:00Z' }],
            },
        ],
        change_proposals: [],
        agent_actions: [],
    })
})

describe('agregarNota', () => {
    it('agrega la nota primero, conserva las anteriores y la registra', async () => {
        await agregarNota(fake.db, actor, { orderId: ORDER_ID, texto: 'Llegar a las 17 h', origen: 'Mail del 12/08' })
        const notes = fake.tables.catering_orders[0].internal_note as Array<Row>
        expect(notes).toHaveLength(2)
        expect(notes[0]).toMatchObject({ text: 'Llegar a las 17 h', source: 'claude', sourceRef: 'Mail del 12/08' })
        expect(notes[1]).toMatchObject({ text: 'Nota vieja del panel' })
        expect(fake.tables.agent_actions).toHaveLength(1)
        expect(fake.tables.agent_actions[0]).toMatchObject({ actor: 'user_jero', tool: 'agregar_nota', order_id: ORDER_ID })
    })

    it('no escribe nada si la nota está vacía o el id no es válido', async () => {
        await expect(agregarNota(fake.db, actor, { orderId: ORDER_ID, texto: '   ' })).rejects.toBeInstanceOf(AgentError)
        await expect(agregarNota(fake.db, actor, { orderId: 'x', texto: 'hola' })).rejects.toBeInstanceOf(AgentError)
        expect(fake.writes).toHaveLength(0)
    })
})

describe('guardarLinkCarpeta', () => {
    const url = 'https://drive.google.com/drive/folders/1AbC'

    it('guarda el link si el evento no tenía carpeta', async () => {
        await guardarLinkCarpeta(fake.db, actor, { orderId: ORDER_ID, url })
        expect(fake.tables.catering_orders[0].drive_folder_url).toBe(url)
        expect(fake.tables.agent_actions).toHaveLength(1)
    })

    it('no reemplaza una carpeta que ya existe', async () => {
        fake.tables.catering_orders[0].drive_folder_url = 'https://drive.google.com/drive/folders/otra'
        await expect(guardarLinkCarpeta(fake.db, actor, { orderId: ORDER_ID, url })).rejects.toThrow(/ya tiene otra carpeta/)
        expect(fake.tables.catering_orders[0].drive_folder_url).toBe('https://drive.google.com/drive/folders/otra')
    })

    it('rechaza links que no son de Drive', async () => {
        await expect(
            guardarLinkCarpeta(fake.db, actor, { orderId: ORDER_ID, url: 'https://evil.com/drive/folders/1' })
        ).rejects.toBeInstanceOf(AgentError)
        expect(fake.writes).toHaveLength(0)
    })
})

describe('proponerCambio', () => {
    it('crea una propuesta pendiente y NO toca el pedido', async () => {
        const result = await proponerCambio(fake.db, actor, {
            orderId: ORDER_ID,
            campo: 'guest_count',
            valor: '140',
            cita: 'au final nous serons 140',
        })
        expect(result.ok).toBe(true)
        expect(fake.tables.catering_orders[0].guest_count).toBe(120)
        expect(fake.writes.filter((w) => w.table === 'catering_orders')).toHaveLength(0)
        expect(fake.tables.change_proposals[0]).toMatchObject({
            order_id: ORDER_ID,
            field: 'guest_count',
            current_value: '120',
            proposed_value: '140',
            source_quote: 'au final nous serons 140',
        })
    })

    it('rechaza campos que no se pueden proponer (precio, estado, pagos…)', async () => {
        for (const campo of ['estimated_price', 'status', 'payment', 'email']) {
            await expect(proponerCambio(fake.db, actor, { orderId: ORDER_ID, campo, valor: '0' })).rejects.toBeInstanceOf(
                AgentError
            )
        }
        expect(fake.writes).toHaveLength(0)
    })

    it('rechaza valores inválidos', async () => {
        await expect(
            proponerCambio(fake.db, actor, { orderId: ORDER_ID, campo: 'event_date', valor: '31/02/2027' })
        ).rejects.toBeInstanceOf(AgentError)
    })

    it('si el valor ya es el mismo, no crea propuesta', async () => {
        const result = await proponerCambio(fake.db, actor, { orderId: ORDER_ID, campo: 'guest_count', valor: '120' })
        expect(result).toMatchObject({ sinCambios: true })
        expect(fake.tables.change_proposals).toHaveLength(0)
    })
})

describe('buscarCliente', () => {
    it('pide al menos 2 letras', async () => {
        await expect(buscarCliente(fake.db, 'a')).rejects.toBeInstanceOf(AgentError)
    })
})
