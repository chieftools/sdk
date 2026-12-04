import {Card, Text} from '@fluxui-dev/react';
import type {ReactNode} from 'react';

export type SectionProps = {
    heading?: ReactNode;
    subheading?: ReactNode;
    /** Buttons or links on the right of the heading. */
    actions?: ReactNode;
    footer?: ReactNode;
    children?: ReactNode;
    className?: string;
    /** Classes for the inset panel, such as less padding around tiles. */
    bodyClassName?: string;
    /**
     * The content brings its own inset panels (`Tiles`), so it goes on the card without the one panel around it:
     * each tile is a panel of the card, next to each other like separate cards.
     */
    panels?: boolean;
    id?: string;
};

/**
 * A section of a page, the card the Livewire Flux apps use everywhere (`body="inset" variant="soft" size="lg"`): the
 * heading and subheading on the card, the content in the inset panel below, an optional footer for the buttons.
 */
export function Section({heading, subheading, actions, footer, children, className, bodyClassName, panels = false, id}: SectionProps) {
    return (
        <Card id={id} body="inset" variant="soft" size="lg" className={className}>
            {(heading || actions) && (
                <Card.Header>
                    {heading && <Card.Heading level={2}>{heading}</Card.Heading>}
                    {subheading && <Card.Subheading>{subheading}</Card.Subheading>}
                    {actions && <Card.Actions className="my-0 self-center">{actions}</Card.Actions>}
                </Card.Header>
            )}
            {panels ? children : <Card.Body className={bodyClassName}>{children}</Card.Body>}
            {footer && <Card.Footer>{footer}</Card.Footer>}
        </Card>
    );
}

/** Rows that run to the edges of a section's panel, divided by lines, like the lists of the Livewire apps. */
export function Rows({children, className = ''}: {children: ReactNode; className?: string}) {
    return (
        <Card.Bleed>
            <div className={`divide-line divide-y ${className}`}>{children}</div>
        </Card.Bleed>
    );
}

/**
 * One row of `Rows`: the content on the left, the actions on the right (stacked on small screens). Rows whose content
 * can grow (such as a chain that unfolds) keep their actions at the top with `align="start"`, so they don't move.
 */
export function Row({children, actions, align = 'center', className = ''}: {children: ReactNode; actions?: ReactNode; align?: 'center' | 'start'; className?: string}) {
    return (
        <div
            className={`flex flex-col gap-3 px-(--flux-bleed-x) py-4 sm:flex-row sm:justify-between sm:gap-6 ${align === 'start' ? 'sm:items-start' : 'sm:items-center'} ${className}`}
        >
            <div className="min-w-0 flex-1">{children}</div>
            {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
        </div>
    );
}

/** What a section shows when there is nothing in it. */
export function Empty({children}: {children: ReactNode}) {
    return <Text className="py-2 text-center">{children}</Text>;
}

/** The buttons in a section's footer: optional ones on the left, the main ones on the right. */
export function FooterActions({start, children}: {start?: ReactNode; children: ReactNode}) {
    return (
        <div className="flex items-center gap-2">
            {start}
            <div className="ms-auto flex items-center gap-2">{children}</div>
        </div>
    );
}
