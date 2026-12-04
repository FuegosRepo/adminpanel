'use client'

import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
    CheckCircle2,
    Circle,
    Copy,
    Sparkles,
    Check,
    X,
    StickyNote,
    FolderOpen,
    FileEdit,
    History,
    ListChecks,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useChangeProposals } from '@/hooks/useChangeProposals'
import { fetchRecentAgentActions, type AgentAction } from '@/services/agentActionsService'
import { formatLocalDate } from '@/utils/dateUtils'

export interface ConnectorSetup {
    workosConfigured: boolean
    serviceKeyConfigured: boolean
    allowedUsers: number
    /** URL a cargar en Claude. null si MCP_RESOURCE_URL no está configurada. */
    resourceUrl: string | null
}

const TOOL_LABELS: Record<string, { label: string; icon: typeof StickyNote }> = {
    agregar_nota: { label: 'Agregó una nota', icon: StickyNote },
    guardar_link_carpeta: { label: 'Guardó la carpeta de Drive', icon: FolderOpen },
    proponer_cambio: { label: 'Propuso un cambio', icon: FileEdit },
}

function Step({ done, title, detail }: { done: boolean; title: string; detail: string }) {
    return (
        <li className="flex items-start gap-2">
            {done ? (
                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-green-600" />
            ) : (
                <Circle className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
            )}
            <div>
                <p className={`text-sm font-medium ${done ? '' : 'text-muted-foreground'}`}>{title}</p>
                <p className="text-xs text-muted-foreground">{detail}</p>
            </div>
        </li>
    )
}

function actionSummary(a: AgentAction): string {
    const p = a.payload || {}
    if (a.tool === 'agregar_nota') return `"${String(p.texto ?? '').slice(0, 120)}"${p.origen ? ` — ${p.origen}` : ''}`
    if (a.tool === 'proponer_cambio') return `${String(p.campo ?? '')} → ${String(p.valor ?? '')}`
    if (a.tool === 'guardar_link_carpeta') return String(p.url ?? '')
    return ''
}

/** Cómo se ven en un pedido las propuestas y las notas de Claude. Datos de ejemplo. */
function Example() {
    return (
        <Card className="border-dashed">
            <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                    Así se ve en la fila de un pedido
                    <Badge variant="outline" className="text-[10px]">Ejemplo, no son datos reales</Badge>
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                <div className="rounded-lg border border-violet-200 bg-violet-50 dark:bg-violet-950/30 dark:border-violet-900 p-3 space-y-2">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-violet-900 dark:text-violet-200">
                        <Sparkles className="h-4 w-4" />
                        Claude propone un cambio a partir de mails
                    </p>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md bg-background/80 px-3 py-2 text-sm">
                        <div className="space-y-0.5">
                            <p>
                                <span className="font-medium">Invitados:</span>{' '}
                                <span className="text-muted-foreground line-through">120</span> →{' '}
                                <span className="font-semibold">140</span>
                            </p>
                            <p className="text-xs italic text-muted-foreground">«Au final nous serons 140, merci !»</p>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                            <Button size="sm" variant="outline" disabled>
                                <X className="h-3.5 w-3.5 mr-1" /> Rechazar
                            </Button>
                            <Button size="sm" disabled>
                                <Check className="h-3.5 w-3.5 mr-1" /> Aceptar
                            </Button>
                        </div>
                    </div>
                </div>

                <div className="rounded-md border bg-background p-3 text-sm space-y-1">
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                        05/12/2026 10:42
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 text-[10px] font-medium">
                            <Sparkles className="h-2.5 w-2.5" /> Claude
                        </span>
                    </p>
                    <p>Hay que llegar a las 17 h: el salón cierra la entrada de proveedores a las 18 h.</p>
                    <p className="text-[11px] italic text-muted-foreground">Mail del 04/12 — Re: Anniversaire 28 mai</p>
                </div>

                <p className="inline-flex items-center gap-1.5 text-sm text-primary">
                    <FolderOpen className="h-4 w-4" /> Carpeta del evento en Drive
                </p>
            </CardContent>
        </Card>
    )
}

export function ConnectorDashboard({ setup }: { setup: ConnectorSetup }) {
    const { proposals, accept, reject, busy } = useChangeProposals()
    const { data: activity } = useQuery({
        queryKey: ['agentActions'],
        queryFn: () => fetchRecentAgentActions(30),
        staleTime: 30_000,
    })
    const migrationApplied = activity ? !activity.tableMissing : false

    const copyUrl = async () => {
        if (!setup.resourceUrl) return
        try {
            await navigator.clipboard.writeText(setup.resourceUrl)
            toast.success('URL copiada.')
        } catch {
            toast.error('No se pudo copiar. Seleccionala a mano.')
        }
    }

    return (
        <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <ListChecks className="h-4 w-4" /> Configuración
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-3">
                            <Step
                                done={migrationApplied}
                                title="Migración de la base"
                                detail="database/2026-12-05_conector_claude.sql (después del backup)."
                            />
                            <Step
                                done={setup.workosConfigured}
                                title="Login con WorkOS"
                                detail="Variables WORKOS_AUTHKIT_DOMAIN y MCP_RESOURCE_URL en el servidor."
                            />
                            <Step
                                done={setup.serviceKeyConfigured}
                                title="Clave de servicio de Supabase"
                                detail="SUPABASE_SERVICE_ROLE_KEY en el servidor."
                            />
                            <Step
                                done={setup.allowedUsers > 0}
                                title="Usuarios autorizados"
                                detail={
                                    setup.allowedUsers > 0
                                        ? `${setup.allowedUsers} usuario(s) en MCP_ALLOWED_SUBJECTS.`
                                        : 'Nadie todavía: después del primer intento, el id del usuario aparece en los logs para agregarlo a MCP_ALLOWED_SUBJECTS.'
                                }
                            />
                        </ul>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Sparkles className="h-4 w-4" /> Conectarlo en Claude
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                        <div className="space-y-1">
                            <p className="text-xs font-medium text-muted-foreground">URL del conector</p>
                            {setup.resourceUrl ? (
                                <div className="flex items-center gap-2">
                                    <code className="flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{setup.resourceUrl}</code>
                                    <Button size="sm" variant="outline" onClick={copyUrl}>
                                        <Copy className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            ) : (
                                <p className="text-xs text-muted-foreground">Falta configurar MCP_RESOURCE_URL.</p>
                            )}
                        </div>
                        <ol className="list-decimal pl-4 space-y-1 text-muted-foreground">
                            <li>
                                Un Owner del Team: <em>Organization settings → Connectors → Add → Custom → Web</em>, pegar la
                                URL.
                            </li>
                            <li>
                                Cada persona: <em>Customize → Connectors</em>, buscar el conector y apretar <em>Connect</em>.
                            </li>
                            <li>
                                Recomendado: dejar <em>agregar_nota</em>, <em>guardar_link_carpeta</em> y{' '}
                                <em>proponer_cambio</em> en <em>Needs approval</em>.
                            </li>
                        </ol>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                        <FileEdit className="h-4 w-4" /> Propuestas pendientes
                        {proposals.length > 0 && <Badge className="bg-violet-600">{proposals.length}</Badge>}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {proposals.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {migrationApplied ? 'No hay propuestas pendientes.' : 'Aparecen cuando la migración esté aplicada y Claude empiece a usar el conector.'}
                        </p>
                    ) : (
                        <div className="space-y-2">
                            {proposals.map((p) => (
                                <div key={p.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                                    <div className="min-w-0">
                                        <p className="font-medium">
                                            {p.orderName || 'Evento'}{' '}
                                            <span className="text-xs font-normal text-muted-foreground">{formatLocalDate(p.orderDate)}</span>
                                        </p>
                                        <p>
                                            {p.fieldLabel}: <span className="text-muted-foreground line-through">{p.currentValue || '—'}</span> →{' '}
                                            <span className="font-semibold">{p.proposedValue}</span>
                                        </p>
                                        {p.sourceQuote && <p className="text-xs italic text-muted-foreground truncate">«{p.sourceQuote}»</p>}
                                    </div>
                                    <div className="flex gap-1.5 shrink-0">
                                        <Button size="sm" variant="outline" disabled={busy} onClick={() => reject(p)}>
                                            <X className="h-3.5 w-3.5 mr-1" /> Rechazar
                                        </Button>
                                        <Button size="sm" disabled={busy} onClick={() => accept(p)}>
                                            <Check className="h-3.5 w-3.5 mr-1" /> Aceptar
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                        <History className="h-4 w-4" /> Actividad de Claude
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {!activity || activity.actions.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {migrationApplied ? 'Claude todavía no escribió nada.' : 'Aparece cuando la migración esté aplicada.'}
                        </p>
                    ) : (
                        <ul className="divide-y">
                            {activity.actions.map((a) => {
                                const meta = TOOL_LABELS[a.tool] ?? { label: a.tool, icon: Sparkles }
                                const Icon = meta.icon
                                return (
                                    <li key={a.id} className="flex items-start gap-2 py-2 text-sm">
                                        <Icon className="h-4 w-4 mt-0.5 shrink-0 text-violet-600" />
                                        <div className="min-w-0">
                                            <p>
                                                <span className="font-medium">{meta.label}</span>
                                                {a.orderName && <span className="text-muted-foreground"> · {a.orderName}</span>}
                                            </p>
                                            <p className="text-xs text-muted-foreground truncate">{actionSummary(a)}</p>
                                        </div>
                                        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                                            {new Date(a.createdAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}
                                        </span>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                </CardContent>
            </Card>

            <Example />
        </div>
    )
}
