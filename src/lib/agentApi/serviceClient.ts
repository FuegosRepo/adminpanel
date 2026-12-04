import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Cliente de Supabase con la clave de servicio, para el conector de Claude
 * (las llamadas de Claude no tienen sesión de Supabase). Solo servidor:
 * nunca importar desde un componente.
 */
export function createServiceClient(): SupabaseClient {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY')
    return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
