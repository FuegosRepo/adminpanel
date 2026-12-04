// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'

/**
 * La ruta MCP de punta a punta (sin base): sin token responde 401 con la
 * metadata de autorización; con el token de desarrollo lista las 7
 * herramientas, ni una más.
 */
const BASE = 'http://localhost:3001/api/mcp'
let GET: (req: Request) => Promise<Response>
let POST: (req: Request) => Promise<Response>

beforeAll(async () => {
    process.env.WORKOS_AUTHKIT_DOMAIN = 'https://fuegos-test.authkit.app'
    process.env.MCP_RESOURCE_URL = BASE
    process.env.MCP_DEV_TOKEN = 'dev-token-de-prueba'
    process.env.MCP_ALLOWED_SUBJECTS = ''
    ;({ GET, POST } = await import('./route'))
})

function rpc(method: string, params: Record<string, unknown> = {}, token?: string) {
    return new Request(BASE, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
            'mcp-protocol-version': '2025-06-18',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
}

/** La respuesta puede venir como JSON o como evento SSE. */
async function body(res: Response) {
    const text = await res.text()
    const data = text.includes('data:') ? text.split('\n').find((l) => l.startsWith('data:'))!.slice(5) : text
    return JSON.parse(data)
}

describe('ruta /api/mcp', () => {
    it('sin token: 401 con la metadata de autorización', async () => {
        const res = await POST(rpc('tools/list'))
        expect(res.status).toBe(401)
        expect(res.headers.get('www-authenticate')).toMatch(/resource_metadata=".*\/\.well-known\/oauth-protected-resource"/)
        expect((await GET(new Request(BASE))).status).toBe(401)
    })

    it('con token inválido: 401', async () => {
        expect((await POST(rpc('tools/list', {}, 'cualquier-cosa'))).status).toBe(401)
    })

    it('con token válido: exactamente las 7 herramientas, con sus anotaciones', async () => {
        const token = 'dev-token-de-prueba'
        await POST(
            rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } }, token)
        )
        const res = await POST(rpc('tools/list', {}, token))
        expect(res.status).toBe(200)
        const { result } = await body(res)
        const tools = result.tools as Array<{ name: string; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }>
        expect(tools.map((t) => t.name).sort()).toEqual(
            [
                'agregar_nota',
                'buscar_cliente',
                'eventos_de_la_semana',
                'eventos_sin_carpeta',
                'guardar_link_carpeta',
                'proponer_cambio',
                'ver_evento',
            ].sort()
        )
        const byName = Object.fromEntries(tools.map((t) => [t.name, t]))
        for (const n of ['buscar_cliente', 'ver_evento', 'eventos_de_la_semana', 'eventos_sin_carpeta']) {
            expect(byName[n].annotations?.readOnlyHint).toBe(true)
        }
        for (const n of ['agregar_nota', 'guardar_link_carpeta', 'proponer_cambio']) {
            expect(byName[n].annotations?.destructiveHint).toBe(false)
        }
    })
})
