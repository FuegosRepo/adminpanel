'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, Loader2 } from 'lucide-react'
import ConfirmationModal from '@/components/common/ConfirmationModal'
import { useEmailTemplates } from '@/hooks/useEmailTemplates'
import { TemplateList } from './components/TemplateList'
import { TemplateEditor } from './components/TemplateEditor'
import { DRAFT_PREFIX, type EditableTemplate } from './types'

/**
 * Pantalla de Plantillas.
 * - Predefinidas: vienen del código, solo lectura; se duplican para editarlas.
 * - Personalizadas: se guardan en la tabla email_templates.
 * - Nueva / Duplicar crean un borrador que se guarda recién con "Guardar".
 */
export function EmailTemplatesManager() {
    const { templates, loading, loadError, createTemplate, updateTemplate, deleteTemplate, saving, deleting } =
        useEmailTemplates()

    const [drafts, setDrafts] = useState<EditableTemplate[]>([])
    const [edits, setEdits] = useState<Record<string, Partial<EditableTemplate>>>({})
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [toDelete, setToDelete] = useState<EditableTemplate | null>(null)

    const all: EditableTemplate[] = useMemo(
        () => [...templates.map((t) => ({ ...t, ...edits[t.id] })), ...drafts.map((d) => ({ ...d, ...edits[d.id] }))],
        [templates, drafts, edits]
    )

    useEffect(() => {
        if (!selectedId && all.length > 0) setSelectedId(all[0].id)
    }, [all, selectedId])

    const selected = all.find((t) => t.id === selectedId) ?? null
    const isDirty = (id: string) => id.startsWith(DRAFT_PREFIX) || Object.keys(edits[id] || {}).length > 0

    const newDraft = (base: Pick<EditableTemplate, 'name' | 'subject' | 'content' | 'type'>) => {
        const draft: EditableTemplate = { ...base, id: `${DRAFT_PREFIX}${Date.now()}`, isPreset: false, isDraft: true }
        setDrafts((prev) => [...prev, draft])
        setSelectedId(draft.id)
    }

    const handleNew = () =>
        newDraft({
            name: 'Nueva plantilla',
            subject: 'Asunto del email',
            content: "Bonjour {name},\n\n[Escribí el contenido acá]\n\nCordialement,\nL'équipe Fuegos d'Azur",
            type: 'custom',
        })

    const handleDuplicate = (id: string) => {
        const original = all.find((t) => t.id === id)
        if (!original) return
        newDraft({
            name: `${original.name} (copia)`,
            subject: original.subject,
            content: original.content,
            type: original.type,
        })
        toast.info('Copia creada. Editala y apretá "Guardar" para que quede guardada.')
    }

    const handleChange = (updates: Partial<EditableTemplate>) => {
        if (!selected || selected.isPreset) return
        setEdits((prev) => ({ ...prev, [selected.id]: { ...prev[selected.id], ...updates } }))
    }

    const handleSave = async () => {
        if (!selected || selected.isPreset) return
        const input = { name: selected.name.trim(), subject: selected.subject, content: selected.content, type: selected.type }
        try {
            if (selected.isDraft) {
                const created = await createTemplate(input)
                setDrafts((prev) => prev.filter((d) => d.id !== selected.id))
                setSelectedId(created.id)
            } else {
                await updateTemplate({ id: selected.id, input })
            }
            setEdits((prev) => {
                const next = { ...prev }
                delete next[selected.id]
                return next
            })
            toast.success('Plantilla guardada.')
        } catch (e) {
            toast.error(`No se pudo guardar: ${e instanceof Error ? e.message : String(e)}`)
        }
    }

    const handleDeleteRequest = (id: string) => {
        const template = all.find((t) => t.id === id)
        if (!template || template.isPreset) return
        if (template.isDraft) {
            setDrafts((prev) => prev.filter((d) => d.id !== id))
            if (selectedId === id) setSelectedId(null)
            return
        }
        setToDelete(template)
    }

    const confirmDelete = async () => {
        if (!toDelete) return
        try {
            await deleteTemplate(toDelete.id)
            if (selectedId === toDelete.id) setSelectedId(null)
            toast.success('Plantilla borrada.')
        } catch (e) {
            toast.error(`No se pudo borrar: ${e instanceof Error ? e.message : String(e)}`)
        } finally {
            setToDelete(null)
        }
    }

    const handleSelect = (id: string) => {
        if (selected && isDirty(selected.id) && !selected.isDraft && id !== selected.id) {
            if (!window.confirm('Tenés cambios sin guardar en esta plantilla. ¿Descartarlos?')) return
            setEdits((prev) => {
                const next = { ...prev }
                delete next[selected.id]
                return next
            })
        }
        setSelectedId(id)
    }

    if (loading) {
        return (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando plantillas...
            </div>
        )
    }

    return (
        <div className="space-y-4">
            {loadError && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-4 py-3 text-sm">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <p>
                        No se pudieron leer las plantillas personalizadas ({loadError}). Las predefinidas se pueden usar
                        igual.
                    </p>
                </div>
            )}

            <div className="grid md:grid-cols-[280px_1fr] gap-4 items-start">
                <TemplateList
                    templates={all}
                    selectedId={selectedId}
                    onSelect={handleSelect}
                    onDuplicate={handleDuplicate}
                    onDelete={handleDeleteRequest}
                    onNew={handleNew}
                />
                {selected ? (
                    <TemplateEditor
                        template={selected}
                        onChange={handleChange}
                        onSave={handleSave}
                        saving={saving}
                        dirty={isDirty(selected.id)}
                    />
                ) : (
                    <p className="text-sm text-muted-foreground p-6 text-center">Elegí una plantilla de la lista.</p>
                )}
            </div>

            <ConfirmationModal
                isOpen={!!toDelete}
                onClose={() => setToDelete(null)}
                onConfirm={confirmDelete}
                title="¿Borrar plantilla?"
                message={`Se borra "${toDelete?.name ?? ''}". Los mails ya enviados con ella no cambian.`}
                confirmLabel={deleting ? 'Borrando…' : 'Borrar'}
                variant="danger"
            />
        </div>
    )
}
