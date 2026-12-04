import type { EmailTemplate } from '@/types'

/**
 * Plantillas predefinidas: viven en el código, no en la base. No se editan ni
 * se borran desde el panel; se pueden duplicar como plantilla personalizada.
 * Las personalizadas están en la tabla email_templates.
 *
 * Movidas sin cambios de texto desde src/data/mockData.ts (antes ids "1".."5").
 * Para sumar las que mande el cliente, agregarlas acá con un id "preset:…".
 */
export interface PresetEmailTemplate extends EmailTemplate {
    isPreset: true
}

const PRESETS_BASE: EmailTemplate[] = [
  {
    id: 'preset:rappel-paiement',
    name: 'Rappel de paiement',
    subject: 'Rappel - Paiement en attente pour votre événement',
    content: `Bonjour {name},

Nous espérons que vous allez bien. Nous vous contactons concernant votre événement prévu le {eventDate}.

Votre devis a été approuvé mais nous n'avons pas encore reçu le paiement d'acompte.

Merci de nous faire parvenir le règlement dans les plus brefs délais pour confirmer votre réservation.

Cordialement,
L'équipe Fuegos d'Azur`,
    type: 'reminder'
  },
  {
    id: 'preset:devis-approuve',
    name: 'Devis approuvé',
    subject: 'Félicitations ! Votre devis a été approuvé',
    content: `Bonjour {name},

Excellente nouvelle ! Nous avons le plaisir de vous confirmer que votre devis pour l'événement du {eventDate} a été approuvé.

Détails de votre commande :
- Date : {eventDate}
- Nombre d'invités : {guestCount}
- Type d'événement : {eventType}

Nous vous contacterons prochainement pour finaliser les derniers détails.

Cordialement,
L'équipe Fuegos d'Azur`,
    type: 'approval'
  },
  {
    id: 'preset:devis-rejete',
    name: 'Devis rejeté',
    subject: 'Concernant votre demande de devis',
    content: `Bonjour {name},

Nous vous remercions pour votre intérêt pour nos services.

Malheureusement, nous ne pourrons pas donner suite à votre demande pour l'événement du {eventDate} pour les raisons suivantes :
- [Raison à personnaliser]

Nous restons à votre disposition pour toute future demande.

Cordialement,
L'équipe Fuegos d'Azur`,
    type: 'rejection'
  },
  {
    id: 'preset:devis-mis-a-jour',
    name: 'Devis mis à jour',
    subject: 'Votre devis a été mis à jour',
    content: `Bonjour {name},

Nous avons mis à jour votre devis pour l'événement du {eventDate} selon vos dernières demandes.

Vous pouvez consulter les modifications apportées dans votre espace client.

N'hésitez pas à nous contacter si vous avez des questions.

Cordialement,
L'équipe Fuegos d'Azur`,
    type: 'quote_update'
  },
  {
    id: 'preset:relance-devis',
    name: 'Relance devis',
    subject: 'Relance - Votre devis Fuegos d\'Azur',
    content: `Je me permets de revenir vers vous concernant le devis que nous vous avons envoyé il y a quelques jours pour votre événement.

Avez-vous eu l’occasion de le consulter tranquillement ?

N’hésitez pas à revenir vers nous si vous avez :

• Des modifications à apporter (menu, format, nombre d’invités, options)

• Des questions spécifiques sur notre fonctionnement ou nos services

• Ou simplement envie d’en discuter plus en détail par téléphone

Notre équipe est à votre écoute pour ajuster l’offre au plus près de vos envies et vous accompagner dans la réalisation d’un événement unique et sur mesure.

Dans l’attente de votre retour,`,
    type: 'reminder'
  }
]

export const PRESET_TEMPLATES: PresetEmailTemplate[] = PRESETS_BASE.map((t) => ({ ...t, isPreset: true }))

/** La que usan el botón "Relanzar" y el relance masivo. */
export const RELANCE_TEMPLATE_ID = 'preset:relance-devis'

export function isPresetId(id: string | null | undefined): boolean {
    return !!id && id.startsWith('preset:')
}

export function findPreset(id: string | null | undefined): PresetEmailTemplate | undefined {
    return PRESET_TEMPLATES.find((t) => t.id === id)
}

export function relanceTemplate(): PresetEmailTemplate {
    const t = findPreset(RELANCE_TEMPLATE_ID)
    if (!t) throw new Error('Falta la plantilla de relance predefinida')
    return t
}
