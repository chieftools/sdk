import {Callout} from '@fluxui-dev/react';
import type {ReactNode} from 'react';

/**
 * Shows the loading placeholder (`children`) until the data is there, or why it will not come: it could not be loaded
 * (`error`) or it does not exist (anymore, `missing`), instead of a placeholder that never goes away.
 */
export function Unavailable({error, missing, what, children}: {error?: {message: string} | null; missing: boolean; what: string; children: ReactNode}) {
    if (error) {
        return (
            <Callout
                variant="danger"
                icon={<i className="fal fa-fw fa-circle-exclamation" aria-hidden="true" />}
                heading={`The ${what} could not be loaded`}
                text={error.message}
            />
        );
    }

    if (missing) {
        return <Callout variant="warning" icon={<i className="fal fa-fw fa-circle-question" aria-hidden="true" />} heading={`This ${what} does not exist (anymore)`} />;
    }

    return children;
}
