import { useState, useEffect } from 'react'
import { CateringOrder } from '@/types'
import { useEmailTemplates } from '@/hooks/useEmailTemplates'
import { applyTemplate, variablesFromOrder } from '@/lib/emails/templates/variables'
import styles from './EmailModal.module.css'

export interface SendEmailPayload {
  orderId: string
  subject: string
  content: string
  /** Plantilla elegida: id predefinido ("preset:…") o uuid de email_templates. */
  templateId: string
  /** "reminder" activa el diseño de relance y suma al contador de relances. */
  type?: string
}

interface EmailModalProps {
  order: CateringOrder
  isOpen: boolean
  onClose: () => void
  onSend: (payload: SendEmailPayload) => void
}

/**
 * Envío de un email a un cliente a partir de una plantilla (predefinida o
 * personalizada). El texto se puede retocar antes de enviar; las variables
 * ({name}, {eventDate}…) las reemplaza el servidor con la misma función que
 * usa esta vista previa.
 */
export default function EmailModal({ order, isOpen, onClose, onSend }: EmailModalProps) {
  const { templates, relanceTemplateId } = useEmailTemplates()
  const [selectedTemplate, setSelectedTemplate] = useState<string>(relanceTemplateId)
  const [subject, setSubject] = useState<string>('')
  const [content, setContent] = useState<string>('')

  // Cargar plantilla cuando se abre el modal o cambia la plantilla seleccionada
  useEffect(() => {
    if (!isOpen) return
    const template = templates.find(t => t.id === selectedTemplate)
    if (template) {
      setSubject(template.subject)
      setContent(template.content)
    }
    // templates cambia de referencia en cada render; alcanza con su largo
    // para enterarse de que llegaron las personalizadas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedTemplate, templates.length])

  const variables = variablesFromOrder(order)
  const replaceVariables = (text: string): string => applyTemplate(text, variables)

  const resetToRelance = () => setSelectedTemplate(relanceTemplateId)

  const handleSend = () => {
    if (subject.trim() && content.trim()) {
      const currentTemplate = templates.find(t => t.id === selectedTemplate)
      onSend({ orderId: order.id, subject, content, templateId: selectedTemplate, type: currentTemplate?.type })
      onClose()
      resetToRelance()
    }
  }

  const handleClose = () => {
    onClose()
    resetToRelance()
  }

  if (!isOpen) return null

  return (
    <div className={styles.overlay} onClick={handleClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>Enviar Email</h2>
          <p className={styles.clientInfo}>
            Para: {order.contact.name} ({order.contact.email})
          </p>
        </div>

        <div className={styles.content}>
          <div className={styles.formGroup}>
            <label className={styles.label}>Plantilla de Email</label>
            <select
              value={selectedTemplate}
              onChange={(e) => setSelectedTemplate(e.target.value)}
              className={styles.select}
            >
              <optgroup label="Predefinidas">
                {templates.filter(t => t.isPreset).map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </optgroup>
              {templates.some(t => !t.isPreset) && (
                <optgroup label="Personalizadas">
                  {templates.filter(t => !t.isPreset).map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Asunto</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className={styles.input}
              placeholder="Asunto del email..."
            />
          </div>

          <div className={styles.formGroup}>
            <label className={styles.label}>Contenido</label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className={styles.textarea}
              placeholder="Escriba su mensaje aquí..."
            />
            <div className={styles.preview}>
              <p className={styles.previewTitle}>Vista previa (con variables reemplazadas):</p>
              <div className={styles.previewContent}>
                <strong>Asunto:</strong> {replaceVariables(subject)}
                <br /><br />
                {replaceVariables(content)}
              </div>
            </div>
          </div>

          <div className={styles.actions}>
            <button onClick={handleClose} className={`${styles.button} ${styles.cancelButton}`}>
              Cancelar
            </button>
            <button
              onClick={handleSend}
              disabled={!subject.trim() || !content.trim()}
              className={`${styles.button} ${styles.sendButton}`}
            >
              Enviar Email
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
