// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

/**
 * Claude exige que `resource` sea exactamente la URL del conector (con /api/mcp)
 * y usa el primer authorization_server para iniciar el login con WorkOS.
 */
describe('metadata del recurso protegido', () => {
    it('anuncia la URL exacta del conector y el dominio de AuthKit', async () => {
        vi.stubEnv('WORKOS_AUTHKIT_DOMAIN', 'https://fuegos.authkit.app/')
        vi.stubEnv('MCP_RESOURCE_URL', 'https://panel.example.com/api/mcp')
        vi.resetModules()
        const { GET } = await import('./route')
        const res = await GET(new Request('https://panel.example.com/.well-known/oauth-protected-resource'))
        expect(res.status).toBe(200)
        const json = await res.json()
        expect(json.resource).toBe('https://panel.example.com/api/mcp')
        expect(json.authorization_servers).toEqual(['https://fuegos.authkit.app'])
        vi.unstubAllEnvs()
    })
})
