'use client'

import { useEffect, useRef, useState } from 'react'
import type Anthropic from '@anthropic-ai/sdk'
import { CheckCircle2, Loader2, RotateCcw, Send, Sparkles, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import type { AssistantEvent, PendingAction } from '@/lib/assistant/chat'

type Item =
    | { kind: 'user'; text: string }
    | { kind: 'assistant'; text: string; status?: string; error?: string }
    | { kind: 'action'; summary: string; ok: boolean; detail?: string }

interface SavedChat {
    apiMessages: Anthropic.MessageParam[]
    items: Item[]
    pending: PendingAction[] | null
}

const STORAGE_KEY = 'asistente:v1'

const SUGGESTIONS = [
    '¿Qué eventos tengo en los próximos 14 días?',
    '¿Qué eventos aceptados no tienen carpeta de Drive?',
    'Buscá el evento de [apellido del cliente] y mostrame todo lo que tiene cargado.',
    'Agregá una nota al evento de [cliente]: llegar a las 17 h.',
]

function loadSaved(): SavedChat | null {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY)
        return raw ? (JSON.parse(raw) as SavedChat) : null
    } catch {
        return null
    }
}

export function AssistantChat({ configured, model }: { configured: boolean; model: string }) {
    const [apiMessages, setApiMessages] = useState<Anthropic.MessageParam[]>([])
    const [items, setItems] = useState<Item[]>([])
    const [pending, setPending] = useState<PendingAction[] | null>(null)
    const [decisions, setDecisions] = useState<Record<string, boolean>>({})
    const [input, setInput] = useState('')
    const [busy, setBusy] = useState(false)
    const bottomRef = useRef<HTMLDivElement>(null)
    const loaded = useRef(false)

    // La conversación sobrevive a cambiar de pantalla (no a cerrar la pestaña).
    useEffect(() => {
        const saved = loadSaved()
        if (saved) {
            setApiMessages(saved.apiMessages)
            setItems(saved.items)
            setPending(saved.pending)
        }
        loaded.current = true
    }, [])

    useEffect(() => {
        if (!loaded.current) return
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ apiMessages, items, pending } satisfies SavedChat))
        } catch {
            // Sin espacio: la conversación sigue en memoria.
        }
    }, [apiMessages, items, pending])

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }, [items, pending])

    function updateLastAssistant(fn: (item: Extract<Item, { kind: 'assistant' }>) => Item) {
        setItems((prev) => {
            const idx = prev.map((i) => i.kind).lastIndexOf('assistant')
            if (idx === -1) return prev
            const next = [...prev]
            next[idx] = fn(prev[idx] as Extract<Item, { kind: 'assistant' }>)
            return next
        })
    }

    async function run(messages: Anthropic.MessageParam[], decisionsToSend?: Record<string, boolean>): Promise<boolean> {
        setBusy(true)
        setItems((prev) => [...prev, { kind: 'assistant', text: '', status: 'Pensando…' }])
        let finished = false
        try {
            const res = await fetch('/api/asistente', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages, decisions: decisionsToSend }),
            })
            if (!res.ok || !res.body) {
                const data = await res.json().catch(() => null)
                throw new Error(data?.error || `Error ${res.status}`)
            }
            const reader = res.body.getReader()
            const decoder = new TextDecoder()
            let buffer = ''
            for (;;) {
                const { value, done } = await reader.read()
                if (done) break
                buffer += decoder.decode(value, { stream: true })
                const lines = buffer.split('\n')
                buffer = lines.pop() ?? ''
                for (const line of lines) {
                    if (!line.trim()) continue
                    const ev = JSON.parse(line) as AssistantEvent
                    switch (ev.type) {
                        case 'text':
                            updateLastAssistant((it) => ({ ...it, text: it.text + ev.delta, status: undefined }))
                            break
                        case 'status':
                            updateLastAssistant((it) => ({ ...it, status: ev.text }))
                            break
                        case 'action':
                            setItems((prev) => {
                                const action: Item = { kind: 'action', summary: ev.summary, ok: ev.ok, detail: ev.detail }
                                const last = prev[prev.length - 1]
                                // La acción va antes de la respuesta que la comenta.
                                if (last?.kind === 'assistant' && !last.text) return [...prev.slice(0, -1), action, last]
                                return [...prev, action]
                            })
                            break
                        case 'pending':
                            setPending(ev.actions)
                            setDecisions({})
                            break
                        case 'done':
                            setApiMessages(ev.messages)
                            finished = true
                            break
                        case 'error':
                            throw new Error(ev.message)
                    }
                }
            }
            if (!finished) throw new Error('La respuesta se cortó. Probá de nuevo.')
            // Quitar la burbuja vacía si Claude no escribió nada (por ejemplo, solo pidió confirmar).
            setItems((prev) => {
                const last = prev[prev.length - 1]
                return last?.kind === 'assistant' && !last.text && !last.error ? prev.slice(0, -1) : prev
            })
            return true
        } catch (err) {
            updateLastAssistant((it) => ({ ...it, status: undefined, error: err instanceof Error ? err.message : 'Error' }))
            return false
        } finally {
            setBusy(false)
        }
    }

    async function send(text: string) {
        const clean = text.trim()
        if (!clean || busy || pending) return
        setInput('')
        setItems((prev) => [...prev, { kind: 'user', text: clean }])
        const ok = await run([...apiMessages, { role: 'user', content: clean }])
        if (!ok) setInput(clean)
    }

    async function submitDecisions() {
        if (!pending) return
        const toSend = Object.fromEntries(pending.map((p) => [p.id, decisions[p.id] === true]))
        const previous = pending
        setPending(null)
        const ok = await run(apiMessages, toSend)
        if (!ok) setPending(previous)
    }

    function decide(id: string, value: boolean) {
        const next = { ...decisions, [id]: value }
        setDecisions(next)
        if (pending && pending.length === 1) {
            // Una sola acción: no hace falta un segundo botón.
            const previous = pending
            setPending(null)
            void run(apiMessages, { [id]: value }).then((ok) => {
                if (!ok) setPending(previous)
            })
        }
    }

    function reset() {
        setApiMessages([])
        setItems([])
        setPending(null)
        setDecisions({})
        setInput('')
        sessionStorage.removeItem(STORAGE_KEY)
    }

    const allDecided = pending ? pending.every((p) => p.id in decisions) : false

    return (
        <div className="flex h-[calc(100vh-7rem)] flex-col gap-3">
            {!configured && (
                <Card className="border-amber-300 bg-amber-50">
                    <CardContent className="py-3 text-sm text-amber-900">
                        Falta configurar la clave de la API de Anthropic (<code>ANTHROPIC_API_KEY</code>) en Netlify. Hasta entonces el
                        Asistente no puede responder.
                    </CardContent>
                </Card>
            )}

            <div className="flex-1 space-y-3 overflow-y-auto rounded-lg border bg-muted/20 p-4">
                {items.length === 0 && (
                    <div className="mx-auto max-w-xl space-y-4 py-8 text-center">
                        <Sparkles className="mx-auto h-8 w-8 text-primary" />
                        <div>
                            <p className="font-semibold">¿En qué te ayudo?</p>
                            <p className="text-sm text-muted-foreground">
                                Puedo consultar eventos y clientes, agregar notas, guardar carpetas de Drive y proponer cambios. Antes de
                                guardar algo, te pido que confirmes.
                            </p>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {SUGGESTIONS.map((s) => (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() => (s.includes('[') ? setInput(s) : send(s))}
                                    disabled={!configured || busy}
                                    className="rounded-md border bg-background px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {items.map((item, i) => {
                    if (item.kind === 'user') {
                        return (
                            <div key={i} className="flex justify-end">
                                <div className="max-w-[80%] whitespace-pre-wrap rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
                                    {item.text}
                                </div>
                            </div>
                        )
                    }
                    if (item.kind === 'action') {
                        return (
                            <div key={i} className="flex items-start gap-2 text-xs">
                                {item.ok ? (
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                ) : (
                                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                                )}
                                <span className={item.ok ? 'text-emerald-800' : 'text-muted-foreground'}>
                                    {item.ok ? 'Hecho: ' : ''}
                                    {item.summary}
                                    {item.detail ? ` — ${item.detail}` : ''}
                                </span>
                            </div>
                        )
                    }
                    return (
                        <div key={i} className="flex justify-start">
                            <div className="max-w-[85%] space-y-1 rounded-lg border bg-background px-3 py-2 text-sm">
                                {item.text && <div className="whitespace-pre-wrap">{item.text}</div>}
                                {item.status && (
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> {item.status}
                                    </div>
                                )}
                                {item.error && <div className="text-xs text-red-600">{item.error}</div>}
                            </div>
                        </div>
                    )
                })}

                {pending && (
                    <Card className="border-violet-300 bg-violet-50">
                        <CardContent className="space-y-3 py-3">
                            <p className="text-sm font-semibold text-violet-900">
                                {pending.length === 1 ? 'Claude quiere hacer esto:' : 'Claude quiere hacer estas acciones:'}
                            </p>
                            {pending.map((p) => (
                                <div key={p.id} className="space-y-2 rounded-md border border-violet-200 bg-background p-2">
                                    <p className="text-sm">{p.summary}</p>
                                    <div className="flex gap-2">
                                        <Button
                                            size="sm"
                                            variant={decisions[p.id] === true ? 'default' : 'outline'}
                                            onClick={() => decide(p.id, true)}
                                            disabled={busy}
                                        >
                                            Confirmar
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant={decisions[p.id] === false ? 'secondary' : 'ghost'}
                                            onClick={() => decide(p.id, false)}
                                            disabled={busy}
                                        >
                                            Cancelar
                                        </Button>
                                    </div>
                                </div>
                            ))}
                            {pending.length > 1 && (
                                <Button size="sm" onClick={submitDecisions} disabled={!allDecided || busy}>
                                    Listo, seguir
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                )}
                <div ref={bottomRef} />
            </div>

            <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                    e.preventDefault()
                    void send(input)
                }}
            >
                <Textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            void send(input)
                        }
                    }}
                    placeholder={pending ? 'Primero confirmá o cancelá la acción de arriba.' : 'Escribí tu pregunta… (Enter para mandar)'}
                    disabled={!configured || busy || !!pending}
                    rows={2}
                    className="min-h-[44px] flex-1 resize-none bg-background"
                />
                <Button type="submit" disabled={!configured || busy || !!pending || !input.trim()} aria-label="Mandar">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
                <Button type="button" variant="outline" onClick={reset} disabled={busy} title="Nueva conversación" aria-label="Nueva conversación">
                    <RotateCcw className="h-4 w-4" />
                </Button>
            </form>
            <p className="text-center text-[11px] text-muted-foreground">
                Modelo: {model}. Claude puede equivocarse: revisá los datos importantes en el panel.
            </p>
        </div>
    )
}
