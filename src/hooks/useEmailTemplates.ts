import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PRESET_TEMPLATES, RELANCE_TEMPLATE_ID, type PresetEmailTemplate } from '@/lib/emails/templates/presets'
import {
    createTemplate,
    deleteTemplate,
    fetchCustomTemplates,
    updateTemplate,
    type CustomEmailTemplate,
    type TemplateInput,
} from '@/services/emailTemplatesService'

export type AnyEmailTemplate = PresetEmailTemplate | CustomEmailTemplate

const QUERY_KEY = ['emailTemplates']

/**
 * Todas las plantillas: primero las predefinidas (código), después las
 * personalizadas (base). Si la base falla, igual devuelve las predefinidas.
 */
export function useEmailTemplates() {
    const queryClient = useQueryClient()

    const query = useQuery({
        queryKey: QUERY_KEY,
        queryFn: fetchCustomTemplates,
        staleTime: 60_000,
    })

    const custom = query.data?.templates ?? []
    const templates: AnyEmailTemplate[] = [...PRESET_TEMPLATES, ...custom]

    const invalidate = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY })

    const create = useMutation({ mutationFn: (input: TemplateInput) => createTemplate(input), onSuccess: invalidate })
    const update = useMutation({
        mutationFn: ({ id, input }: { id: string; input: TemplateInput }) => updateTemplate(id, input),
        onSuccess: invalidate,
    })
    const remove = useMutation({ mutationFn: (id: string) => deleteTemplate(id), onSuccess: invalidate })

    return {
        templates,
        presets: PRESET_TEMPLATES,
        custom,
        loading: query.isLoading,
        /** Error al leer las personalizadas (las predefinidas igual se muestran). */
        loadError: query.data?.error ?? null,
        relanceTemplateId: RELANCE_TEMPLATE_ID,
        createTemplate: create.mutateAsync,
        updateTemplate: update.mutateAsync,
        deleteTemplate: remove.mutateAsync,
        saving: create.isPending || update.isPending,
        deleting: remove.isPending,
    }
}
