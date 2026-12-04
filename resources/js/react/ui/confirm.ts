import {confirmDialog, type ConfirmDialogOptions} from '../../confirm';
import {triggerEvent} from '../../dom';
import {toast} from '@fluxui-dev/react';

/** The dialog text is HTML, so escape anything user controlled (names, refs) that goes in it. */
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);

export type ConfirmActionOptions = Omit<ConfirmDialogOptions, 'onConfirm' | 'closeOnConfirm'> & {
    /**
     * The action, after confirming: resolves `true` when it worked (show success and navigate in it), or the error
     * message (or `false`) when it did not. Throwing counts as failing.
     */
    run: () => Promise<true | string | false>;
    /** The error toast when the action failed without a message of its own. */
    failure: string;
    /** Tells while the action runs, for a loading state on the button that opened the dialog. */
    onBusy?: (busy: boolean) => void;
};

/** Asks in the SDK's dialog, then runs the action and closes the dialog; a failure always shows an error toast. */
export function confirmAction({run, failure, onBusy, ...options}: ConfirmActionOptions): void {
    const dialog = confirmDialog({
        ...options,
        closeOnConfirm: false,
        onConfirm: async () => {
            onBusy?.(true);

            const result = await run().catch(() => false as const);

            triggerEvent(dialog, 'close');
            onBusy?.(false);

            if (result !== true) {
                toast({variant: 'danger', text: result || failure});
            }
        },
    });
}
