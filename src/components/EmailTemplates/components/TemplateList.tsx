'use client'

import { FileText, Lock, Copy, Plus, Trash2 } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { EditableTemplate } from '../types'

interface TemplateListProps {
    templates: EditableTemplate[]
    selectedId: string | null
    onSelect: (id: string) => void
    onDuplicate: (id: string) => void
    onDelete: (id: string) => void
    onNew: () => void
}

export function TemplateList({ templates, selectedId, onSelect, onDuplicate, onDelete, onNew }: TemplateListProps) {
    return (
        <div className="space-y-2">
            <Button variant="outline" className="w-full justify-start gap-2" onClick={onNew}>
                <Plus className="h-4 w-4" />
                Nueva plantilla
            </Button>

            <div className="space-y-1.5 pt-1">
                {templates.map((template) => (
                    <Card
                        key={template.id}
                        onClick={() => onSelect(template.id)}
                        className={`p-3 cursor-pointer transition-colors hover:bg-accent ${
                            selectedId === template.id ? 'border-primary bg-accent' : ''
                        }`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                                <FileText className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
                                <div className="min-w-0">
                                    <p className="text-sm font-medium truncate">{template.name}</p>
                                    <p className="text-xs text-muted-foreground truncate">{template.subject}</p>
                                </div>
                            </div>
                            {template.isPreset ? (
                                <Badge variant="secondary" className="shrink-0 gap-1 text-[10px]">
                                    <Lock className="h-2.5 w-2.5" />
                                    Predefinida
                                </Badge>
                            ) : template.isDraft ? (
                                <Badge variant="outline" className="shrink-0 text-[10px] border-amber-400 text-amber-700">
                                    Sin guardar
                                </Badge>
                            ) : (
                                <Badge variant="outline" className="shrink-0 text-[10px]">
                                    Personalizada
                                </Badge>
                            )}
                        </div>

                        <div className="flex gap-1 mt-2">
                            {!template.isDraft && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 px-1.5 text-muted-foreground"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        onDuplicate(template.id)
                                    }}
                                >
                                    <Copy className="h-3 w-3 mr-1" />
                                    {template.isPreset ? 'Duplicar para editar' : 'Duplicar'}
                                </Button>
                            )}
                            {!template.isPreset && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 px-1.5 text-muted-foreground hover:text-destructive"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        onDelete(template.id)
                                    }}
                                >
                                    <Trash2 className="h-3 w-3 mr-1" />
                                    {template.isDraft ? 'Descartar' : 'Borrar'}
                                </Button>
                            )}
                        </div>
                    </Card>
                ))}
            </div>
        </div>
    )
}
