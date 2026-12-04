import {createContext, useContext, useEffect, type ReactNode} from 'react';

import type {Crumb} from '../ui/PageHeader';

export type WebhooksConfig = {
    /** Where the webhooks pages are in the app's router, such as `/webhooks`: the endpoints, `/events` and `/{endpointId}` below it. */
    basePath: string;
    /** The app's pages above the webhooks pages in the breadcrumbs, such as its settings. */
    parentCrumbs?: Crumb[];
    /** Goes to another page of the app, through its router. Without it the page loads from the server. */
    navigate?: (path: string) => void;
    /** Sets the page title, such as `Events · Webhooks`; the app adds its own name. */
    setTitle?: (title: string) => void;
};

const WebhooksContext = createContext<WebhooksConfig>({basePath: '/webhooks'});

/** Tells the webhooks pages where they are in the app and how to navigate, around the page the app renders. */
export function WebhooksProvider({children, ...config}: WebhooksConfig & {children: ReactNode}) {
    return <WebhooksContext.Provider value={config}>{children}</WebhooksContext.Provider>;
}

export function useWebhooks() {
    const config = useContext(WebhooksContext);
    const basePath = config.basePath.replace(/\/$/, '');

    return {
        ...config,
        basePath,
        endpointPath: (id: string) => `${basePath}/${encodeURIComponent(id)}`,
        eventsPath: `${basePath}/events`,
        navigate: config.navigate ?? ((path: string) => window.location.assign(path)),
        /** The breadcrumbs of a webhooks page: the app's parents, the webhooks overview, then the page's own. */
        crumbs: (...trail: Crumb[]): Crumb[] => [...(config.parentCrumbs ?? []), trail.length === 0 ? {label: 'Webhooks'} : {label: 'Webhooks', href: basePath}, ...trail],
    };
}

/** Sets the page title through the app, see `WebhooksConfig.setTitle`. */
export function useWebhooksTitle(title: string) {
    const {setTitle} = useContext(WebhooksContext);

    useEffect(() => setTitle?.(title), [setTitle, title]);
}
