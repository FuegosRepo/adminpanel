import { redirect } from 'next/navigation'

/** Dirección vieja de la vista previa de cobros: ahora la pantalla está en /payments. */
export default function PagosPreviewPage() {
    redirect('/payments')
}
