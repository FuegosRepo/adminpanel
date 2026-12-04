import type { EmailTemplate } from '@/types'

export { TEMPLATE_VARIABLES, SAMPLE_VARIABLES } from '@/lib/emails/templates/variables'

/**
 * Plantilla tal como la maneja la pantalla: predefinida (código, solo
 * lectura), personalizada guardada (tabla email_templates) o borrador
 * todavía sin guardar (id "draft:…").
 */
export interface EditableTemplate extends EmailTemplate {
    isPreset: boolean
    isDraft?: boolean
}

export const DRAFT_PREFIX = 'draft:'
