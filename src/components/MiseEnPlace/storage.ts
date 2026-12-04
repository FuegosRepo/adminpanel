import { OPS_PROMPT_SEED } from './opsPromptSeed'
import type { StaffMember } from './types'
import { loadSetting, saveSetting, type SaveResult } from '@/lib/settings/adminSettings'

/**
 * Prompt de operaciones, equipo y asignaciones de la organización semanal.
 * Se guardan en la base (compartidos entre dispositivos y entre quienes usan
 * el panel) con respaldo en el navegador; ver lib/settings/adminSettings.ts.
 */
// Subir el sufijo del prompt cada vez que OPS_PROMPT_SEED cambie de forma
// significativa, para que una copia vieja guardada no tape los arreglos
// nuevos (mismo criterio que promptStorage.ts).
const PROMPT_KEY = 'fuegos.mep.prompt.v4'
const STAFF_KEY = 'fuegos.mep.staff.v1'
const ASSIGNMENTS_KEY = 'fuegos.mep.assignments.v1'

export function getOpsPrompt(): Promise<string> {
    return loadSetting(PROMPT_KEY, OPS_PROMPT_SEED)
}

export function saveOpsPrompt(prompt: string): Promise<SaveResult> {
    return saveSetting(PROMPT_KEY, prompt)
}

export function getStaff(): Promise<StaffMember[]> {
    return loadSetting<StaffMember[]>(STAFF_KEY, [])
}

export function saveStaff(staff: StaffMember[]): Promise<SaveResult> {
    return saveSetting(STAFF_KEY, staff)
}

/** orderId → ids de colaboradores asignados. */
export function getAssignments(): Promise<Record<string, string[]>> {
    return loadSetting<Record<string, string[]>>(ASSIGNMENTS_KEY, {})
}

export function saveAssignments(assignments: Record<string, string[]>): Promise<SaveResult> {
    return saveSetting(ASSIGNMENTS_KEY, assignments)
}
