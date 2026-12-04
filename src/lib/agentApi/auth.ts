import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose'
import type { AuthInfo } from '@modelcontextprotocol/server'

/**
 * Autenticación del conector de Claude con WorkOS AuthKit.
 *
 * Variables de entorno:
 * - WORKOS_AUTHKIT_DOMAIN   Dominio de AuthKit, ej. https://fuegos.authkit.app (emisor de los tokens).
 * - MCP_RESOURCE_URL        URL pública exacta del conector, ej. https://panel.example.com/api/mcp.
 *                           Es el "audience" del token y lo que se carga en Claude.
 * - MCP_ALLOWED_SUBJECTS    Usuarios de WorkOS autorizados (ids "user_…", separados por coma).
 *                           Vacío = no entra nadie. Los rechazados quedan en el log con su id.
 * - MCP_DEV_TOKEN           Solo fuera de producción: token fijo para probar en local.
 */

export interface AgentAuthConfig {
    issuer: string
    audience: string
    allowedSubjects: string[]
    jwks: JWTVerifyGetKey
    devToken?: string
}

let cachedJwks: { url: string; jwks: JWTVerifyGetKey } | null = null

export function authConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AgentAuthConfig | null {
    const issuer = env.WORKOS_AUTHKIT_DOMAIN?.replace(/\/+$/, '')
    const audience = env.MCP_RESOURCE_URL?.trim()
    if (!issuer || !audience) return null

    const jwksUrl = `${issuer}/oauth2/jwks`
    if (!cachedJwks || cachedJwks.url !== jwksUrl) {
        cachedJwks = { url: jwksUrl, jwks: createRemoteJWKSet(new URL(jwksUrl)) }
    }

    return {
        issuer,
        audience,
        allowedSubjects: (env.MCP_ALLOWED_SUBJECTS || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        jwks: cachedJwks.jwks,
        devToken: env.NODE_ENV !== 'production' ? env.MCP_DEV_TOKEN || undefined : undefined,
    }
}

/**
 * Devuelve AuthInfo si el token es válido y el usuario está autorizado;
 * undefined en cualquier otro caso (mcp-handler responde 401).
 */
export async function verifyAgentToken(
    bearerToken: string | undefined,
    config: AgentAuthConfig | null
): Promise<AuthInfo | undefined> {
    if (!bearerToken || !config) return undefined

    if (config.devToken && bearerToken === config.devToken) {
        return { token: bearerToken, clientId: 'dev-local', scopes: [], extra: { subject: 'dev-local' } }
    }

    try {
        const { payload } = await jwtVerify(bearerToken, config.jwks, {
            issuer: config.issuer,
            audience: config.audience,
        })

        // AuthKit firma con el mismo emisor los tokens de agentes de IA de terceros: no se aceptan.
        if (payload.sub_profile === 'ai_agent') return undefined

        const subject = payload.sub
        if (!subject) return undefined
        if (!config.allowedSubjects.includes(subject)) {
            console.warn(`[conector] usuario de WorkOS no autorizado: ${subject}. Agregarlo a MCP_ALLOWED_SUBJECTS si corresponde.`)
            return undefined
        }

        return {
            token: bearerToken,
            clientId: typeof payload.client_id === 'string' ? payload.client_id : subject,
            scopes: typeof payload.scope === 'string' ? payload.scope.split(' ') : [],
            expiresAt: payload.exp,
            extra: { subject },
        }
    } catch {
        return undefined
    }
}
