export declare const SHELL_DATA_VERSION: 1;

export interface ShellMenuItem {
    href?: string;
    text?: string;
    label?: string;
    icon?: string | null;
    active?: boolean | string;
    /** `Request::is()` patterns telling when the item is active, `*` matches anything. */
    match?: string | string[];
    pinned?: boolean;
    /** The parent's label, for nested items in `palette.menu`. */
    parent?: string | null;
    group?: string;
    badge?: string | number | null;
    badge_tone?: string;
    badge_label?: string;
    target?: string | null;
    children?: ShellMenuItem[];
    [key: string]: unknown;
}

export interface ShellCommand {
    label: string;
    href: string;
    icon: string;
    category: string;
    description: string;
    keywords: string;
    target: string | null;
    wire: boolean;
}

export interface ShellApp {
    id: string;
    name: string;
    short: string;
    icon: string;
    brandIcon: string | null;
    color: string;
    href: string;
    logoUrl: string | null;
    description: string;
    badge: string | null;
    target: string | null;
}

export type ShellTheme = 'light' | 'dark' | 'system';

export interface ShellData {
    version: number;
    /** Where to fetch the shell data again, `null` when the app has no `chief.shell.provider`. */
    dataUrl: string | null;
    layout: {
        current: 'topbar' | 'sidebar';
        fullwidth: boolean;
        minimal: boolean;
        switchable: boolean;
        updateUrl: string | null;
        preference: string | null;
    };
    theme: {
        preference: ShellTheme;
        current: 'light' | 'dark';
        selectable: boolean;
        /** Contains `__theme__` where the chosen theme goes. */
        updateUrl: string | null;
    };
    tool: {
        id: string;
        name: string;
        short: string;
        href: string;
        icon: string | null;
        brandIcon: string | null;
        color: string | null;
        logoUrl: string | null;
        logoColorUrl: string | null;
        logo: string | null;
        [key: string]: unknown;
    };
    menu: {
        main: ShellMenuItem[];
        pinned: ShellMenuItem[];
        attention: string[];
    };
    team: {
        visible: boolean;
        label: string | null;
        globalView: boolean;
        current: {slug: string; name: string; avatarUrl: string; planUrl: string | null; manageUrl: string | null} | null;
        /** The user's other teams; restricted teams link to where access can be requested. */
        others: Array<{slug: string; name: string; avatarUrl: string; href: string | null; restricted: boolean}>;
        globalUrl: string | null;
        newUrl: string | null;
        manageUrl: string | null;
    };
    account: {
        name: string;
        email: string;
        avatarUrl: string;
        links: Array<{group: 'account' | 'developer' | 'support' | string; label: string; href: string; icon: string; target: string | null}>;
        /** Sign out with a POST and the page's CSRF token. */
        logoutUrl: string | null;
    } | null;
    apps: {
        enabled: boolean;
        items: ShellApp[];
        allUrl: string;
    };
    palette: {
        enabled: boolean;
        menu: ShellMenuItem[];
        commands: ShellCommand[];
        context: {label: string; commands: ShellCommand[]};
        theme: Array<{theme: ShellTheme; label: string; icon: string; description: string}>;
        layout: {layout: 'topbar' | 'sidebar'; label: string; icon: string; description: string} | null;
        searchUrl: string | null;
        teamSlug: string | null;
    };
}

export declare function readShellData(elementId?: string): ShellData | null;

export declare function fetchShellData(url: string | null, options?: {teamSlug?: string | null; fetch?: typeof fetch}): Promise<ShellData>;

export declare function urlMatchesPattern(url: string | URL, pattern: string): boolean;

export declare function isMenuItemActive(item: ShellMenuItem, url: string | URL): boolean;

export declare function withActiveMenuItems<T extends ShellMenuItem>(items: T[], url: string | URL): T[];
