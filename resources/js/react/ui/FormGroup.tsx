import {Heading, Text} from '@fluxui-dev/react';
import type {ReactNode} from 'react';

/**
 * A group of fields inside a form section: a small heading with an explanation on the left, the fields on the right
 * (stacked on small screens). Groups are divided by lines, so a long form stays one section with one Save.
 */
export function FormGroup({heading, description, children}: {heading: ReactNode; description?: ReactNode; children: ReactNode}) {
    return (
        <div className="grid gap-x-8 gap-y-4 py-6 first:pt-0 last:pb-0 md:grid-cols-3">
            <div>
                <Heading level={3}>{heading}</Heading>
                {description && (
                    <Text size="sm" className="mt-1">
                        {description}
                    </Text>
                )}
            </div>
            <div className="space-y-4 md:col-span-2">{children}</div>
        </div>
    );
}

/** The groups of a form section, divided by lines. */
export function FormGroups({children}: {children: ReactNode}) {
    return <div className="divide-line divide-y">{children}</div>;
}
