import { SHOPPING_LIST_PROMPT_SEED } from './promptSeed'
import { CALCULATION_MANUAL_SEED } from './calculationManualSeed'
import { loadSetting, saveSetting, worstResult, type SaveResult } from '@/lib/settings/adminSettings'

/**
 * Prompt y manual del asistente de compras. Se guardan en la base
 * (compartidos entre dispositivos) con respaldo en el navegador; ver
 * lib/settings/adminSettings.ts.
 */
// Subir el sufijo de versión cada vez que se cambie SHOPPING_LIST_PROMPT_SEED
// o CALCULATION_MANUAL_SEED de forma significativa: una copia vieja guardada
// queda huérfana y el código vuelve a usar el seed actualizado solo, sin
// depender de que alguien abra el diálogo y clickee "Restablecer valores" a
// mano (pasó: un admin tenía guardada una versión de semanas atrás y ningún
// arreglo posterior le llegaba).
const PROMPT_KEY = 'fuegos.asistentes.shoppingListPrompt.v10'
const MANUAL_KEY = 'fuegos.asistentes.calculationManual.v10'

export function getStoredPrompt(): Promise<string> {
    return loadSetting(PROMPT_KEY, SHOPPING_LIST_PROMPT_SEED)
}

export function getStoredManual(): Promise<string> {
    return loadSetting(MANUAL_KEY, CALCULATION_MANUAL_SEED)
}

export async function savePrompt(prompt: string, manual: string): Promise<SaveResult> {
    const results = await Promise.all([saveSetting(PROMPT_KEY, prompt), saveSetting(MANUAL_KEY, manual)])
    return worstResult(results)
}
