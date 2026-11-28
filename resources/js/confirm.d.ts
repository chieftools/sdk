export type ConfirmDialogOptions = {
    title: string;
    /** Plain text below the title; it is inserted as HTML, so escape anything user controlled. */
    text?: string;
    /** HTML for the body instead of `text`. */
    html?: string;
    confirm?: string;
    cancel?: string;
    color?: 'brand' | 'warning' | 'danger' | string;
    icon?: string;
    closeOnConfirm?: boolean;
    withoutCancel?: boolean;
    onConfirm?: () => void;
    onOpened?: () => void;
    onClosed?: () => void;
};

/** Opens the SDK's confirmation dialog (Alpine), returns its element; dispatch `close` on it to close it. */
export declare function confirmDialog(options: ConfirmDialogOptions): HTMLElement;
