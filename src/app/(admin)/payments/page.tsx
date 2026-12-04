import { AlertTriangle, CreditCard } from 'lucide-react'
import { PaymentsManager } from '@/components/Payments/PaymentsManager'

/**
 * Cobros: adelanto, saldo y cobros manuales sobre los pedidos aprobados.
 * Reemplaza a la pantalla vieja (PaymentTracker), que se borró.
 *
 * El aviso de modo de prueba sale solo mientras la clave de Stripe sea de
 * test. La página es estática: el aviso se calcula al compilar, así que al
 * cambiar a la clave real hay que redesplegar (Netlify lo hace al cambiar
 * variables de entorno).
 */
export default function PaymentsPage() {
    const stripeTestMode = (process.env.STRIPE_SECRET_KEY || '').startsWith('sk_test')

    return (
        <div className="w-full max-w-[1200px] mx-auto p-4 md:p-6 space-y-4">
            {stripeTestMode && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-4 py-3 text-sm">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <div>
                        <p className="font-medium">Stripe en modo de prueba</p>
                        <p className="text-amber-800/90">
                            Los links de pago no cobran plata real. Los cobros manuales sí quedan
                            guardados en el pedido.
                        </p>
                    </div>
                </div>
            )}

            <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-primary" />
                <h1 className="text-lg font-semibold">Cobros</h1>
            </div>

            <PaymentsManager />
        </div>
    )
}
