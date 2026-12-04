import { supabase } from '@/lib/supabaseClient'
import type { EmailTemplate } from '@/types'

/**
 * Plantillas personalizadas: tabla email_templates (id, name, subject,
 * content, type). Las predefinidas no están acá: viven en el código
 * (lib/emails/templates/presets.ts).
 */

export interface CustomEmailTemplate extends EmailTemplate {
    isPreset: false
    createdAt?: string
}

export type TemplateInput = Pick<EmailTemplate, 'name' | 'subject' | 'content' | 'type'>

/** Mensaje entendible para los errores más probables. */
export function describeTemplateError(error: { code?: string; message?: string }): string {
    if (error.code === '42501' || /row-level security/i.test(error.message || '')) {
        return 'La base no permite guardar plantillas todavía: falta aplicar la migración de permisos (database/2026-12-04_email_templates_permisos.sql).'
    }
    if (error.code === '42P01' || error.code === 'PGRST205') {
        return 'No existe la tabla de plantillas en la base.'
    }
    return error.message || 'Error desconocido'
}

function toTemplate(row: {
    id: string
    name: string
    subject: string
    content: string
    type: string | null
    created_at?: string
}): CustomEmailTemplate {
    return {
        id: row.id,
        name: row.name,
        subject: row.subject,
        content: row.content,
        type: (row.type as EmailTemplate['type']) || 'custom',
        createdAt: row.created_at,
        isPreset: false,
    }
}

/**
 * Si la tabla no existe o no se puede leer, devuelve una lista vacía y el
 * error: la pantalla sigue mostrando las predefinidas.
 */
export async function fetchCustomTemplates(): Promise<{ templates: CustomEmailTemplate[]; error: string | null }> {
    const { data, error } = await supabase
        .from('email_templates')
        .select('id, name, subject, content, type, created_at')
        .order('created_at', { ascending: true })
    if (error) return { templates: [], error: describeTemplateError(error) }
    return { templates: (data || []).map(toTemplate), error: null }
}

export async function createTemplate(input: TemplateInput): Promise<CustomEmailTemplate> {
    const { data, error } = await supabase
        .from('email_templates')
        .insert({ name: input.name, subject: input.subject, content: input.content, type: input.type || 'custom' })
        .select('id, name, subject, content, type, created_at')
        .single()
    if (error) throw new Error(describeTemplateError(error))
    return toTemplate(data)
}

export async function updateTemplate(id: string, input: TemplateInput): Promise<CustomEmailTemplate> {
    const { data, error } = await supabase
        .from('email_templates')
        .update({ name: input.name, subject: input.subject, content: input.content, type: input.type || 'custom' })
        .eq('id', id)
        .select('id, name, subject, content, type, created_at')
        .single()
    if (error) throw new Error(describeTemplateError(error))
    return toTemplate(data)
}

export async function deleteTemplate(id: string): Promise<void> {
    const { error } = await supabase.from('email_templates').delete().eq('id', id)
    if (error) throw new Error(describeTemplateError(error))
}
