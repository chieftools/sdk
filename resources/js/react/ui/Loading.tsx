import {Card, Skeleton} from '@fluxui-dev/react';
import {useEffect, useState} from 'react';

/**
 * Whether a placeholder should show: only once loading takes longer than `delay`, so fast loads (and data Apollo
 * already has) don't flash a placeholder for a moment.
 */
export function useShowAfter(active: boolean, delay = 250): boolean {
    const [show, setShow] = useState(false);

    useEffect(() => {
        if (!active) {
            setShow(false);

            return;
        }

        const timer = window.setTimeout(() => setShow(true), delay);

        return () => window.clearTimeout(timer);
    }, [active, delay]);

    return show;
}

/** Rows shaped like the rows of a section while they load: a title line, a detail line and an action. */
export function RowsPlaceholder({count = 3, actions = true}: {count?: number; actions?: boolean}) {
    const show = useShowAfter(true);

    return (
        <Card.Bleed>
            <Skeleton.Group animate="pulse" className={`divide-line divide-y transition-opacity ${show ? 'opacity-100' : 'opacity-0'}`} aria-busy="true" aria-label="Loading">
                {Array.from({length: count}, (_, index) => (
                    <div key={index} className="flex items-center gap-6 px-(--flux-bleed-x) py-4">
                        <div className="min-w-0 flex-1 space-y-2">
                            <Skeleton.Line className={index % 2 ? 'w-40' : 'w-56'} />
                            <Skeleton.Line className={index % 2 ? 'w-64' : 'w-48'} />
                        </div>
                        {actions && <Skeleton className="h-8 w-16 rounded-lg" />}
                    </div>
                ))}
            </Skeleton.Group>
        </Card.Bleed>
    );
}

/** Form fields while the saved values load: a label and an input each. */
export function FieldsPlaceholder({count = 3}: {count?: number}) {
    const show = useShowAfter(true);

    return (
        <Skeleton.Group animate="pulse" className={`space-y-6 transition-opacity ${show ? 'opacity-100' : 'opacity-0'}`} aria-busy="true" aria-label="Loading">
            {Array.from({length: count}, (_, index) => (
                <div key={index} className="space-y-2">
                    <Skeleton.Line className="w-24" />
                    <Skeleton className="h-10 w-full rounded-lg" />
                </div>
            ))}
        </Skeleton.Group>
    );
}

/** A page title while it loads, the size of a short title. */
export function TitlePlaceholder() {
    return <Skeleton.Line size="lg" animate="pulse" className="inline-block w-48 align-middle" />;
}
