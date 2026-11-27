// The shell data of `ChiefTools\SDK\UI\Shell\ShellData::toArray()` for shells rendered in the browser. Nothing here
// depends on a framework or router: shells pass the current URL and get back which menu items are active

export const SHELL_DATA_VERSION = 1;

const SHELL_DATA_ELEMENT_ID = 'chief-shell-data';

/** Read the shell data the page embedded with the `chief::partial.shell.data` view, `null` when it has none. */
export function readShellData(elementId = SHELL_DATA_ELEMENT_ID) {
    const element = typeof document === 'undefined' ? null : document.getElementById(elementId);

    if (!element) {
        return null;
    }

    try {
        return JSON.parse(element.textContent || 'null');
    } catch {
        return null;
    }
}

/**
 * Fetch the shell data again from its `dataUrl`, such as after switching teams. Sends the team of the page in the `X-Chief-Team` header,
 * like the command palette, so the shell is the one of that team and not the last team opened in the session.
 */
export async function fetchShellData(url, {teamSlug = null, fetch: fetchImplementation = globalThis.fetch} = {}) {
    if (!url) {
        throw new Error('The shell data has no `dataUrl`, the app needs a `chief.shell.provider` to fetch it');
    }

    const headers = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };

    if (teamSlug) {
        headers['X-Chief-Team'] = teamSlug;
    }

    const response = await fetchImplementation(url, {headers, credentials: 'same-origin'});

    if (!response.ok) {
        throw new Error(`Fetching the shell data failed with status ${response.status}`);
    }

    return (await response.json()).data;
}

// The path the way Laravel's `Request::is()` sees it: decoded, without the leading slash, and `/` for the root
function requestPath(url) {
    const pathname = new URL(String(url), 'http://localhost').pathname;
    const path = decodeURIComponent(pathname).replace(/^\/+|\/+$/g, '');

    return path === '' ? '/' : path;
}

/** Whether the URL matches a `Request::is()` pattern (Laravel's `Str::is()`): `*` matches anything, slashes too. */
export function urlMatchesPattern(url, pattern) {
    const path = requestPath(url);

    if (pattern === path) {
        return true;
    }

    const expression = String(pattern)
        .split('*')
        .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*');

    return new RegExp(`^${expression}$`, 'su').test(path);
}

/**
 * Whether a menu item is active at the URL: by its `match` patterns when it has them, otherwise when the URL is its
 * `href` or below it. Items without either keep the `active` flag of the page the shell data came from.
 */
export function isMenuItemActive(item, url) {
    if (item.match) {
        return [].concat(item.match).some(pattern => urlMatchesPattern(url, pattern));
    }

    if (item.href) {
        const itemPath = requestPath(item.href);
        const path = requestPath(url);

        return itemPath === '/' ? path === '/' : path === itemPath || path.startsWith(`${itemPath}/`);
    }

    return Boolean(item.active);
}

/** The menu items with their `active` flags (and those of their children) for the URL. */
export function withActiveMenuItems(items, url) {
    return items.map(item => ({
        ...item,
        active: isMenuItemActive(item, url),
        ...(Array.isArray(item.children) ? {children: withActiveMenuItems(item.children, url)} : {}),
    }));
}
