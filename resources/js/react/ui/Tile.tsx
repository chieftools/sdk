import {Card, Tooltip} from '@fluxui-dev/react';
import type {ReactNode} from 'react';

import {ChiefLink} from '../link';

/**
 * The tiles of a section, in a grid: put them in a `Section` with `panels`. Each tile is an inset panel of the card
 * (Flux styles a card's bodies one wrapper deep), the gap between them is the card's gutter around its panels.
 */
export function Tiles({children, className = 'grid-cols-2 sm:grid-cols-4'}: {children: ReactNode; className?: string}) {
    return <dl className={`grid gap-1 ${className}`}>{children}</dl>;
}

export type TileProps = {
    label: ReactNode;
    children: ReactNode;
    /** Below the value, such as "2 muted". */
    note?: ReactNode;
    /** Makes the whole tile a link (within the app or not). */
    href?: string;
    /** An external page about what the tile shows, as a small icon next to the label. */
    about?: {href: string; label: string; external?: boolean};
    /** Explains the value, as an info icon next to the label. */
    info?: ReactNode;
    className?: string;
};

/**
 * A labelled value on a tile of its own, such as a count on the dashboard or a check of a domain: an inset panel of the
 * card, so tiles next to each other read as separate cards. Its sides are padded like every other inset panel, so its
 * content lines up with the section's heading and with the panels of the sections around it.
 */
export function Tile({label, children, note, href, about, info, className = ''}: TileProps) {
    return (
        <Card.Body
            className={`relative px-(--flux-card-body-px) py-2.5 ${href ? 'has-[a[data-tile-link]:focus-visible]:outline-brand-500 transition-colors hover:bg-zinc-900/3 has-[a[data-tile-link]:focus-visible]:outline-2 dark:hover:bg-white/3' : ''} ${className}`}
        >
            <dt className="text-fg-muted flex h-5 items-center justify-between gap-2 text-xs font-medium">
                <span className="flex min-w-0 items-center gap-1">
                    <span className="truncate">{label}</span>
                    {info && (
                        <Tooltip content={info}>
                            <i className="fal fa-fw fa-circle-info text-fg-subtle relative z-10 cursor-help" role="img" aria-label="More about this" />
                        </Tooltip>
                    )}
                </span>
                {about && (
                    <Tooltip content={about.label}>
                        <a
                            href={about.href}
                            {...(about.external ? {target: '_blank', rel: 'noopener'} : {})}
                            className="text-fg-subtle hover:text-brand-500 relative z-10"
                            aria-label={about.label}
                        >
                            <i className="fal fa-fw fa-arrow-up-right-from-square" aria-hidden="true" />
                        </a>
                    </Tooltip>
                )}
            </dt>
            <dd className="mt-0.5">{children}</dd>
            {note && <dd className="text-fg-subtle relative z-10 mt-0.5 text-xs">{note}</dd>}
            {href && (
                <ChiefLink href={href} data-tile-link="" className="absolute inset-0 rounded-lg focus:outline-none">
                    <span className="sr-only">{label}</span>
                </ChiefLink>
            )}
        </Card.Body>
    );
}
