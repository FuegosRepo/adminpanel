'use client'

import { SendStripeLinkDialog } from './components/SendStripeLinkDialog'
import { ManualPaymentDialog } from './components/ManualPaymentDialog'
import type { usePaymentActions } from './hooks/usePaymentActions'

/** Los dos diálogos de cobro, conectados a usePaymentActions. */
export function PaymentDialogs({ actions }: { actions: ReturnType<typeof usePaymentActions> }) {
    return (
        <>
            <SendStripeLinkDialog
                row={actions.linkDialog?.row ?? null}
                purpose={actions.linkDialog?.purpose ?? 'deposit'}
                sending={actions.sendingLink}
                onClose={actions.closeLinkDialog}
                onSend={actions.handleSendLink}
            />
            <ManualPaymentDialog
                row={actions.manualDialogRow}
                saving={actions.savingManual}
                onClose={actions.closeManualDialog}
                onSave={actions.handleSaveManual}
            />
        </>
    )
}
