import {Button, Modal, type ModalProps} from '@fluxui-dev/react';

/**
 * A modal that is a section card, like the rest of the app: the heading on the card, the content in the inset panel and
 * the buttons in the footer. Put a `Section` in it (with `ModalCloseButton` as its actions); Flux's own panel is left
 * out (`bare`), so only the card shows on the backdrop.
 */
export function ModalCard({className = 'w-full max-w-lg', children, ...props}: Omit<ModalProps, 'variant'>) {
    return (
        <Modal variant="bare" className={className} data-modal-card="" {...props}>
            {children}
        </Modal>
    );
}

/** The close button in the header of a `ModalCard`'s section. */
export function ModalCloseButton({onClick}: {onClick?: () => void}) {
    const button = <Button size="sm" variant="ghost" square icon={<i className="fal fa-fw fa-xmark" aria-hidden="true" />} aria-label="Close" onClick={onClick} />;

    return onClick ? button : <Modal.Close>{button}</Modal.Close>;
}
