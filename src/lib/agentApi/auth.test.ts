// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest'
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWK } from 'jose'
import { verifyAgentToken, type AgentAuthConfig } from './auth'

/**
 * Tokens firmados acá con una clave propia, para probar todas las formas en
 * que un token tiene que ser rechazado. Sin red: el JWKS es local.
 */
const ISSUER = 'https://fuegos-test.authkit.app'
const AUDIENCE = 'https://panel.example.com/api/mcp'
const ALLOWED = 'user_jero'

let privateKey: CryptoKey
let otherKey: CryptoKey
let config: AgentAuthConfig

async function token(claims: Record<string, unknown> = {}, opts: { key?: CryptoKey; exp?: string; iss?: string; aud?: string; sub?: string } = {}) {
    return new SignJWT(claims)
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setIssuer(opts.iss ?? ISSUER)
        .setAudience(opts.aud ?? AUDIENCE)
        .setSubject(opts.sub ?? ALLOWED)
        .setIssuedAt()
        .setExpirationTime(opts.exp ?? '10m')
        .sign(opts.key ?? privateKey)
}

beforeAll(async () => {
    const pair = await generateKeyPair('RS256', { extractable: true })
    privateKey = pair.privateKey
    otherKey = (await generateKeyPair('RS256')).privateKey
    const jwk: JWK = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' }
    config = { issuer: ISSUER, audience: AUDIENCE, allowedSubjects: [ALLOWED], jwks: createLocalJWKSet({ keys: [jwk] }) }
})

describe('verifyAgentToken', () => {
    it('acepta un token válido de un usuario autorizado', async () => {
        const info = await verifyAgentToken(await token({ scope: 'openid profile' }), config)
        expect(info?.extra?.subject).toBe(ALLOWED)
        expect(info?.scopes).toEqual(['openid', 'profile'])
    })

    it('sin token o sin configuración: rechaza', async () => {
        expect(await verifyAgentToken(undefined, config)).toBeUndefined()
        expect(await verifyAgentToken(await token(), null)).toBeUndefined()
    })

    it('rechaza un token emitido para otro recurso (audience)', async () => {
        expect(await verifyAgentToken(await token({}, { aud: 'https://otro.example.com/mcp' }), config)).toBeUndefined()
    })

    it('rechaza otro emisor', async () => {
        expect(await verifyAgentToken(await token({}, { iss: 'https://evil.authkit.app' }), config)).toBeUndefined()
    })

    it('rechaza un token firmado con otra clave', async () => {
        expect(await verifyAgentToken(await token({}, { key: otherKey }), config)).toBeUndefined()
    })

    it('rechaza un token vencido', async () => {
        expect(await verifyAgentToken(await token({}, { exp: '-1m' }), config)).toBeUndefined()
    })

    it('rechaza tokens de agentes de IA de terceros', async () => {
        expect(await verifyAgentToken(await token({ sub_profile: 'ai_agent' }), config)).toBeUndefined()
    })

    it('rechaza usuarios que no están en la lista', async () => {
        expect(await verifyAgentToken(await token({}, { sub: 'user_otro' }), config)).toBeUndefined()
    })

    it('con la lista vacía no entra nadie', async () => {
        expect(await verifyAgentToken(await token(), { ...config, allowedSubjects: [] })).toBeUndefined()
    })

    it('el token de desarrollo solo funciona si está configurado', async () => {
        expect(await verifyAgentToken('dev-123', config)).toBeUndefined()
        expect((await verifyAgentToken('dev-123', { ...config, devToken: 'dev-123' }))?.clientId).toBe('dev-local')
    })
})
