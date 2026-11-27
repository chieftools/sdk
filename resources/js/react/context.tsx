import {FluxProvider, type FluxLinkComponent} from '@fluxui-dev/react';
import {createContext, useCallback, useContext, useMemo, useState, type ReactNode} from 'react';

import {fetchShellData, readShellData, withActiveMenuItems, type ShellData} from '../shell-data.js';

type ChiefShellContextValue = {
    data: ShellData;
    /** The URL the shell treats as the current page, from the router. */
    currentUrl: string;
    /** Fetch the shell data again, such as after the user switched teams in the app. */
    refresh: () => Promise<void>;
};

const ChiefShellContext = createContext<ChiefShellContextValue | null>(null);

export type ChiefShellProviderProps = {
    /**
     * The router's link component, like FluxProvider's `link`: every same-origin `href` in the shell and in Flux
     * components renders it. The shell also links to pages the server renders (switching teams, settings, sign in), so
     * the component must route only the paths the app knows and render a plain `<a>` for every other URL.
     */
    link?: FluxLinkComponent;
    /** The URL of the current page, from the router (such as `useLocation()`), so the menu marks the current item. */
    currentUrl: string;
    /** The shell data, by default the JSON the page embedded with the `chief::partial.shell.data` view. */
    data?: ShellData | null;
    children: ReactNode;
};

function currentHook(url: string) {
    // FluxProvider takes a hook; the value comes from our own render so it is the same hook every render
    return () => url;
}

/**
 * The Chief Tools shell for single page apps: gives the shell its data and connects Flux to the app's router.
 *
 * It renders FluxProvider with `appearance={false}`: the shell owns the light and dark theme (the `chief_shell_theme`
 * cookie, shared with the Blade shell and every Chief Tool), so Flux must not apply its own choice from localStorage.
 */
export function ChiefShellProvider({link, currentUrl, data: initialData, children}: ChiefShellProviderProps) {
    const [data, setData] = useState<ShellData | null>(() => initialData ?? readShellData());

    const refresh = useCallback(async () => {
        if (!data?.dataUrl) {
            return;
        }

        setData(await fetchShellData(data.dataUrl, {teamSlug: data.team.current?.slug ?? null}));
    }, [data?.dataUrl, data?.team.current?.slug]);

    const useCurrentUrl = useMemo(() => currentHook(currentUrl), [currentUrl]);

    const value = useMemo(() => (data ? {data, currentUrl, refresh} : null), [data, currentUrl, refresh]);

    if (value === null) {
        throw new Error('The Chief Tools shell has no data: include the `chief::partial.shell.data` view in the page or pass `data`.');
    }

    return (
        <FluxProvider link={link} currentUrl={useCurrentUrl} appearance={false}>
            <ChiefShellContext.Provider value={value}>{children}</ChiefShellContext.Provider>
        </FluxProvider>
    );
}

/** The shell data, the current URL and a way to refresh the data. */
export function useChiefShell(): ChiefShellContextValue {
    const value = useContext(ChiefShellContext);

    if (value === null) {
        throw new Error('useChiefShell() must be used inside <ChiefShellProvider>.');
    }

    return value;
}

/** The main and pinned menu items with `active` set for the current URL. */
export function useShellMenu() {
    const {data, currentUrl} = useChiefShell();

    return useMemo(
        () => ({
            main: withActiveMenuItems(data.menu.main, currentUrl),
            pinned: withActiveMenuItems(data.menu.pinned, currentUrl),
        }),
        [data.menu, currentUrl]
    );
}
