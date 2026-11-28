// The contract between the shell and a single page app rendered inside it (React, Vue, ...):
//
//  - Clicking a same-origin link in the shell (menu, palette, ...) dispatches a cancelable `chief:navigate` event on
//    `window` with `detail.url`. An app that renders that URL itself calls `preventDefault()` and routes to it, the
//    shell then skips the page load and closes its menus. Unhandled, the browser loads the page as usual.
//  - After the app navigated, it dispatches `chief:navigated` with `detail.url`, so the shell marks the current menu
//    item: items with `match` patterns carry `data-shell-match`, and `data-shell-on` / `data-shell-off` hold the
//    classes that differ between the active and inactive item, so it looks exactly as rendered by the server.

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

export const NAVIGATE_EVENT = 'chief:navigate';
export const NAVIGATED_EVENT = 'chief:navigated';

/** Ask the app to navigate to the URL, true when the app handled it and the shell must not load the page. */
export function requestNavigation(url) {
    const event = new CustomEvent(NAVIGATE_EVENT, {cancelable: true, detail: {url}});

    window.dispatchEvent(event);

    return event.defaultPrevented;
}

/** Tell the shell the app is now on the URL. */
export function announceNavigation(url = window.location.href) {
    window.dispatchEvent(new CustomEvent(NAVIGATED_EVENT, {detail: {url}}));
}

function swapClasses(element, active) {
    const on = (element.dataset.shellOn || '').split(' ').filter(Boolean);
    const off = (element.dataset.shellOff || '').split(' ').filter(Boolean);

    element.classList.remove(...(active ? off : on));
    element.classList.add(...(active ? on : off));
}

/** Mark the menu items matching the URL as current, everywhere the shell shows them (top bar, sidebar, drawer). */
export function markActiveMenuItems(url, root = document) {
    root.querySelectorAll('[data-shell-match]').forEach(item => {
        let patterns = [];

        try {
            patterns = [].concat(JSON.parse(item.dataset.shellMatch));
        } catch {
            return;
        }

        const active = patterns.some(pattern => urlMatchesPattern(url, pattern));

        swapClasses(item, active);
        item.querySelectorAll('[data-shell-on], [data-shell-off]').forEach(element => swapClasses(element, active));

        if (active) {
            item.setAttribute('aria-current', 'page');
        } else {
            item.removeAttribute('aria-current');
        }
    });
}

/** Whether a click on the link is a plain in-tab navigation a single page app may take over. */
export function isNavigationClick(event, link) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return false;
    }

    if (link.hasAttribute('download') || (link.target && link.target !== '_self') || link.hasAttribute('wire:navigate')) {
        return false;
    }

    const url = new URL(link.href, window.location.href);

    return url.origin === window.location.origin && !(url.pathname === window.location.pathname && url.search === window.location.search && url.hash !== '');
}

let listening = false;

/** Keep the menu in sync with the app's navigation; registered once for the page. */
export function listenForNavigation() {
    if (listening || typeof window === 'undefined') {
        return;
    }

    window.addEventListener(NAVIGATED_EVENT, event => markActiveMenuItems(event.detail?.url ?? window.location.href));
    listening = true;
}
