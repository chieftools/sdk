/** Until when a page title that mounts takes the focus (pages render a placeholder header first, then the real one). */
let focusTitleUntil = 0;

/** After navigating within the app: the page's title takes the focus once it renders, like after a full page load. */
export function focusPageTitleSoon(): void {
    focusTitleUntil = Date.now() + 2000;
}

/** Focuses the title when the page just changed and the focus is still nowhere in particular (never steals it). */
export function focusIfNavigated(title: HTMLElement | null): void {
    if (title && Date.now() < focusTitleUntil && (document.activeElement === null || document.activeElement === document.body)) {
        title.focus({preventScroll: true});
    }
}
