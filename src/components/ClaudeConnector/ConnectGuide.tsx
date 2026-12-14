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
 * - Customize → Connectors (cada persona; en planes individuales se agrega ahí)
 * - Organization settings → Connectors (en planes Team, lo agrega el Owner)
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

                {/* 1. Agregar */}
                <div className="space-y-2">
                    <StepTitle n={1} who="Una sola vez, desde la computadora" title="Agregar el panel a Claude" />
                    <div className="ml-8 space-y-2">
                        <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
                            <li>Apretá el botón de abajo (se abre claude.ai, en Conectores).</li>
                            <li>
                                Apretá <em>Agregar conector personalizado</em> (<em>Add custom connector</em>).
                            </li>
                            <li>
                                Nombre: <strong>Panel Fuegos</strong>. URL: apretá <em>Copiar</em> arriba y pegala. Lo demás, vacío.
                            </li>
                            <li>
                                Apretá <em>Agregar</em> (<em>Add</em>).
                            </li>
                        </ol>
                        <OpenButton href={MY_CONNECTORS}>Abrir Conectores de Claude</OpenButton>
                        <p className="text-xs text-muted-foreground">
                            Si tu Claude es de un equipo y no te deja agregarlo, lo agrega el administrador del equipo desde{' '}
                            <a href={ADMIN_CONNECTORS} target="_blank" rel="noopener noreferrer" className="underline">
                                esta pantalla
                            </a>
                            .
                        </p>
                    </div>
                </div>

                {/* 2. Entrar */}
                <div className="space-y-2">
                    <StepTitle n={2} who="En la misma pantalla" title="Entrar al panel" />
                    <ol className="ml-8 list-decimal space-y-1 pl-4 text-muted-foreground">
                        <li>
                            Al lado de <strong>Panel Fuegos</strong>, apretá <em>Conectar</em> (<em>Connect</em>).
                        </li>
                        <li>
                            Se abre una página para iniciar sesión: poné <strong>el mail y la contraseña que te pasó Franco</strong>. Si te pide un
                            código, pedíselo a Franco.
                        </li>
                        <li>
                            Si pregunta si permitís el acceso: <em>Permitir</em> (<em>Allow</em>). Vas a volver a Claude con Panel Fuegos conectado.
                        </li>
                    </ol>
                </div>

                {/* 3. Gmail y Drive */}
                <div className="space-y-2">
                    <StepTitle n={3} who="En la misma pantalla" title="Conectar Gmail y Google Drive" />
                    <ol className="ml-8 list-decimal space-y-1 pl-4 text-muted-foreground">
                        <li>
                            Buscá <strong>Gmail</strong>, apretá <em>Conectar</em> y elegí tu cuenta de Google de Fuegos.
                        </li>
                        <li>
                            Lo mismo con <strong>Google Drive</strong>.
                        </li>
                        <li className="flex list-none items-start gap-1.5 -ml-4">
                            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            <span>
                                Recomendado: en cada uno, en las acciones de <strong>enviar, responder, crear o guardar</strong>, elegí{' '}
                                <em>Preguntar siempre</em> (<em>Always ask</em>). Así Claude no manda ni cambia nada sin tu sí.
                            </span>
                        </li>
                    </ol>
                </div>

                {/* 4. Probar */}
                <div className="space-y-2">
                    <StepTitle n={4} who="Para ver que anda" title="Probar en un chat nuevo" />
                    <div className="ml-8 space-y-1.5">
                        <p className="text-xs text-muted-foreground">
                            En claude.ai abrí un chat nuevo, apretá <em>+</em> al lado de donde escribís → <em>Conectores</em> y fijate que estén
                            prendidos Panel Fuegos, Gmail y Drive. Después copiá una frase:
                        </p>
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
