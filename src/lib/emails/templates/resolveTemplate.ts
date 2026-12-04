import type { SupabaseClient } from '@supabase/supabase-js'
import type { EmailTemplate } from '@/types'
import { findPreset, isPresetId } from './presets'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** email_logs.template_id es un uuid con FK a email_templates: las predefinidas no van ahí. */
export function templateIdForLog(templateId: string | null | undefined): string | null {
    return templateId && UUID.test(templateId) ? templateId : null
}

/**
 * Busca una plantilla por id: predefinida (en el código) o personalizada
 * (tabla email_templates). null si no existe.
 */
export async function resolveTemplate(
    supabase: SupabaseClient,
    templateId: string | null | undefined
): Promise<EmailTemplate | null> {
    if (!templateId) return null
    if (isPresetId(templateId)) return findPreset(templateId) ?? null
    if (!UUID.test(templateId)) return null

    const { data, error } = await supabase
        .from('email_templates')
        .select('id, name, subject, content, type')
        .eq('id', templateId)
        .maybeSingle()
    if (error || !data) return null
    return data as EmailTemplate
}
