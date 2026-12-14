'use client'

import { toast } from 'sonner'
import { Copy, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

/**
 * Guía para conectar Claude, pensada para que la siga el cliente solo.
 * Claude no permite que una app se agregue sola a una cuenta: los botones
 * abren las pantallas exactas de claude.ai y la URL queda lista para copiar.
 *
 * Pantallas según la ayuda de Claude (support.claude.com, verificado 2026-12-14):
 * - Organization settings → Connectors (solo Owner del Team)
 * - Customize → Connectors (cada persona)
 */
const ADMIN_CONNECTORS = 'https://claude.ai/admin-settings/connectors'
const MY_CONNECTORS = 'https://claude.ai/customize/connectors'

const TEST_PROMPTS = [
    '¿Qué eventos tengo en los próximos 14 días?',
    'Buscá el evento de [apellido del cliente] y mostrame todo lo que tiene cargado.',
    'Leé los últimos mails de [cliente] y anotá en su evento lo importante para el día del evento.',
    '¿Qué eventos aprobados no tienen carpeta de Drive?',
]

async function copy(text: string, label: string) {
    try {
        await navigator.clipboard.writeText(text)
        toast.success(`${label} copiado.`)
    } catch {
        toast.error('No se pudo copiar. Seleccionalo a mano.')
    }
}

function StepTitle({ n, who, title }: { n: number; who: string; title: string }) {
    return (
        <div className="flex items-start gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {n}
            </span>
            <div>
                <p className="font-semibold leading-6">{title}</p>
                <p className="text-xs text-muted-foreground">{who}</p>
            </div>
        </div>
    )
}

function OpenButton({ href, children }: { href: string; children: React.ReactNode }) {
    return (
        <Button size="sm" asChild>
            <a href={href} target="_blank" rel="noopener noreferrer">
                {children} <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </a>
        </Button>
    )
}

export function ConnectGuide({ resourceUrl }: { resourceUrl: string | null }) {
    return (
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4" /> Conectar Claude, paso a paso
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 text-sm">
                {/* URL */}
                <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">Dirección del conector</p>
                    {resourceUrl ? (
                        <div className="flex items-center gap-2">
                            <code className="flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{resourceUrl}</code>
                            <Button size="sm" variant="outline" onClick={() => copy(resourceUrl, 'Dirección')}>
                                <Copy className="mr-1 h-3.5 w-3.5" /> Copiar
                            </Button>
                        </div>
                    ) : (
                        <p className="text-xs text-muted-foreground">Falta configurar MCP_RESOURCE_URL en el servidor.</p>
                    )}
                </div>

                {/* 1. Owner */}
                <div className="space-y-2">
                    <StepTitle n={1} who="Solo el Owner del equipo de Claude, una vez" title="Agregar los conectores al equipo" />
                    <div className="ml-8 space-y-2">
                        <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
                            <li>
                                Abrir los conectores del equipo y apretar <em>Add</em> → <em>Custom</em> → <em>Web</em>.
                            </li>
                            <li>
                                Nombre: <strong>Panel Fuegos</strong>. URL: la dirección de arriba. Client ID y secret: vacíos.
                            </li>
                            <li>
                                Si <strong>Gmail</strong> y <strong>Google Drive</strong> no están en la lista: <em>Browse connectors</em> → elegir
                                cada uno → <em>Add to your team</em>.
                            </li>
                        </ol>
                        <OpenButton href={ADMIN_CONNECTORS}>Abrir conectores del equipo</OpenButton>
                    </div>
                </div>

                {/* 2. Permisos */}
                <div className="space-y-2">
                    <StepTitle n={2} who="Solo el Owner, en la misma pantalla" title="Pedir confirmación antes de escribir" />
                    <div className="ml-8 space-y-1.5 text-muted-foreground">
                        <p className="flex items-start gap-1.5">
                            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            Claude lee mails de clientes y de desconocidos. Para que un mail no le pueda dar órdenes, en cada conector →{' '}
                            <em>Tools</em>:
                        </p>
                        <ul className="list-disc space-y-0.5 pl-10">
                            <li>
                                <strong>Gmail</strong>: mandar, responder y reenviar → <em>Always ask</em> o <em>Blocked</em>. Leer y buscar →{' '}
                                <em>Always allow</em>.
                            </li>
                            <li>
                                <strong>Google Drive</strong>: crear y mover → <em>Always ask</em>.
                            </li>
                            <li>
                                <strong>Panel Fuegos</strong>: agregar nota, guardar carpeta y proponer cambio → <em>Always ask</em>.
                            </li>
                        </ul>
                    </div>
                </div>

                {/* 3. Cada persona */}
                <div className="space-y-2">
                    <StepTitle n={3} who="Cada persona que lo vaya a usar" title="Conectar tu cuenta" />
                    <div className="ml-8 space-y-2">
                        <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
                            <li>
                                Abrir tus conectores y apretar <em>Connect</em> en <strong>Panel Fuegos</strong>. Iniciás sesión con el usuario que
                                te creamos (no se puede crear uno desde ahí).
                            </li>
                            <li>
                                Hacer lo mismo con <strong>Gmail</strong> y <strong>Google Drive</strong>, con la cuenta de Google de Fuegos.
                            </li>
                            <li>
                                En cada chat: botón <em>+</em> → <em>Connectors</em> → prender los tres.
                            </li>
                        </ol>
                        <OpenButton href={MY_CONNECTORS}>Abrir mis conectores</OpenButton>
                    </div>
                </div>

                {/* 4. Probar */}
                <div className="space-y-2">
                    <StepTitle n={4} who="Para ver que anda" title="Probar con un chat nuevo" />
                    <div className="ml-8 space-y-1.5">
                        {TEST_PROMPTS.map((p) => (
                            <div key={p} className="flex items-center gap-2 rounded-md border bg-muted/30 px-2 py-1.5">
                                <span className="flex-1 text-xs">{p}</span>
                                <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => copy(p, 'Frase')}>
                                    <Copy className="h-3.5 w-3.5" />
                                </Button>
                            </div>
                        ))}
                        <p className="text-xs text-muted-foreground">
                            Lo que Claude escriba aparece abajo en <em>Actividad de Claude</em>, y los cambios que proponga, en{' '}
                            <em>Propuestas pendientes</em> y en la fila del evento.
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}
