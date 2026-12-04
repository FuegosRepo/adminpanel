import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from 'mcp-handler'

/**
 * Metadata del recurso protegido (RFC 9728). Claude la lee al recibir el 401
 * del conector para saber dónde iniciar sesión (WorkOS AuthKit).
 * `resource` tiene que coincidir exactamente con la URL cargada en Claude.
 */
const authServer = (process.env.WORKOS_AUTHKIT_DOMAIN || '').replace(/\/+$/, '')

const handler = protectedResourceHandler({
    authServerUrls: authServer ? [authServer] : [],
    resourceUrl: process.env.MCP_RESOURCE_URL,
})

const corsHandler = metadataCorsOptionsRequestHandler()

export { handler as GET, corsHandler as OPTIONS }
