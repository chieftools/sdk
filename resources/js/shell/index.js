import {isNavigationClick, listenForNavigation, requestNavigation} from './navigation.js';

let registrationBridgeRegistered = false;
const registeredAlpineInstances = new WeakSet();
const shellMenuCenteredClasses = ['md:absolute', 'md:inset-y-0', 'md:left-1/2', 'md:w-max', 'md:-translate-x-1/2', 'md:flex-none', 'md:justify-center-safe'];

function normalize(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function commandParts(query) {
    const parts = String(query || '')
        .split('>')
        .map(part => part.trim());
    const scoped = parts.length > 1;

    return {
        scoped,
        scope: scoped ? parts.slice(0, -1).filter(Boolean).join(' > ') : '',
        term: scoped ? parts.at(-1) : query,
    };
}

// The sidebar layout's collapsed state lives on the html element, which Livewire's navigation replaces, so it is
// kept per browser and applied again after each navigation
function storedSidebarCollapsed() {
    try {
        return localStorage.getItem('chief-shell-sidebar') === 'collapsed';
    } catch (error) {
        return false;
    }
}

function applySidebarCollapsed(collapsed) {
    if (collapsed) {
        document.documentElement.dataset.shellSidebar = 'collapsed';
    } else {
        delete document.documentElement.dataset.shellSidebar;
    }
}

function currentAlpine() {
    if (typeof window === 'undefined') {
        return null;
    }

    return window.Alpine || null;
}

function registerChiefShellBridge() {
    if (registrationBridgeRegistered || typeof document === 'undefined') {
        return;
    }

    document.addEventListener('alpine:init', () => registerChiefShell(currentAlpine()));
    document.addEventListener('livewire:navigating', () => registerChiefShell(currentAlpine()));
    document.addEventListener('livewire:navigated', () => {
        if (document.querySelector('[data-shell-layout="sidebar"]')) {
            applySidebarCollapsed(storedSidebarCollapsed());
        }
    });

    registrationBridgeRegistered = true;
}

function chiefShell() {
    return {
        menuOpen: false,
        accountOpen: false,
        teamOpen: false,
        themeOpen: false,
        brandOpen: false,
        brandCopy: {file: null, done: false},
        brandCopyTimer: null,
        paletteOpen: false,
        paletteQuery: '',
        activeIndex: 0,
        remoteResults: [],
        paletteNavigationStack: [],
        paletteContextLabels: [],
        remoteLoading: false,
        remoteError: false,
        remoteSearchUrl: null,
        remoteSearchTimer: null,
        remoteSearchAbort: null,
        themeUpdateUrl: null,
        theme: 'light',
        systemThemeQuery: null,
        systemThemeHandler: null,
        desktopMenuQuery: null,
        desktopMenuHandler: null,
        shellElement: null,
        shellChromeObserver: null,
        shellResizeHandler: null,
        shellLayoutFrame: null,
        shellMenuCentered: false,
        menuScrolledFromStart: false,
        menuScrolledToEnd: false,
        mobileMenuTop: 0,
        sidebarCollapsed: false,
        railTip: {visible: false, text: '', top: 0, left: 0},

        init() {
            this.shellElement = this.$el;
            // A single page app inside the shell can take over its links, see `navigation.js`
            listenForNavigation();
            this.navigationClickHandler = event => {
                const link = event.target.closest?.('a[href]');

                if (!link || !isNavigationClick(event, link) || !requestNavigation(link.href)) {
                    return;
                }

                event.preventDefault();
                this.menuOpen = false;
                this.accountOpen = false;
                this.teamOpen = false;
                this.closePalette();
            };
            // Captured: the palette and the drawer stop clicks from bubbling up to the shell
            this.shellElement.addEventListener('click', this.navigationClickHandler, true);
            if (this.shellElement.dataset.shellLayout === 'sidebar') {
                this.sidebarCollapsed = storedSidebarCollapsed();
                applySidebarCollapsed(this.sidebarCollapsed);
            }
            this.remoteSearchUrl = this.shellElement.dataset.commandPaletteSearchUrl || null;
            this.themeUpdateUrl = this.shellElement.dataset.themeUpdateUrl || null;
            this.theme = this.shellElement.dataset.themePreference || this.shellElement.dataset.theme || 'light';
            this.systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
            this.systemThemeHandler = () => {
                if (this.theme === 'system') {
                    this.applyTheme();
                }
            };
            this.systemThemeQuery.addEventListener?.('change', this.systemThemeHandler);
            this.applyTheme();
            // The sidebar layout shows its menu from the lg breakpoint, the top bar from md
            this.desktopMenuQuery = window.matchMedia(this.shellElement.dataset.shellLayout === 'sidebar' ? '(min-width: 1024px)' : '(min-width: 768px)');
            this.desktopMenuHandler = event => {
                if (event.matches) {
                    this.menuOpen = false;
                }
            };
            this.desktopMenuQuery.addEventListener?.('change', this.desktopMenuHandler);
            this.$watch('menuOpen', open => {
                if (open) {
                    // Start the drawer below the header, even when the page is scrolled and the header partially left the viewport
                    this.mobileMenuTop = Math.max(0, this.$refs.shellHeader?.closest('header')?.getBoundingClientRect().bottom ?? 0);
                }

                this.lockPageScroll(open);
            });
            this.$nextTick(() => {
                this.watchShellChrome();
                this.$refs.shellSidebar?.querySelector('[aria-current="page"]')?.scrollIntoView({block: 'nearest'});
            });
        },

        destroy() {
            this.shellElement?.removeEventListener('click', this.navigationClickHandler, true);
            this.systemThemeQuery?.removeEventListener?.('change', this.systemThemeHandler);
            this.desktopMenuQuery?.removeEventListener?.('change', this.desktopMenuHandler);
            this.lockPageScroll(false);
            this.shellChromeObserver?.disconnect();

            if (this.shellResizeHandler) {
                window.removeEventListener('resize', this.shellResizeHandler);
            }

            if (this.shellLayoutFrame) {
                cancelAnimationFrame(this.shellLayoutFrame);
            }
        },

        // Saves the user's layout as their preference and reloads, as the layout is drawn on the server
        setLayout(layout) {
            const url = this.shellElement.dataset.layoutUpdateUrl;

            if (!url || layout === this.shellElement.dataset.shellLayout) {
                return;
            }

            fetch(url, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.content ?? '',
                },
                credentials: 'same-origin',
                body: JSON.stringify({identity: `preference:${this.shellElement.dataset.layoutPreference}`, state: layout === 'sidebar'}),
            })
                .then(response => {
                    if (response.ok) {
                        window.location.reload();
                    }
                })
                .catch(() => {});
        },

        toggleSidebar() {
            this.sidebarCollapsed = !this.sidebarCollapsed;
            this.accountOpen = false;
            this.teamOpen = false;
            this.hideRailTip();

            applySidebarCollapsed(this.sidebarCollapsed);

            try {
                localStorage.setItem('chief-shell-sidebar', this.sidebarCollapsed ? 'collapsed' : 'expanded');
            } catch (error) {}
        },

        // The collapsed sidebar shows only icons, so it names what the pointer or focus is on
        showRailTip(element) {
            if (!this.sidebarCollapsed || this.teamOpen || this.accountOpen) {
                return;
            }

            const rect = element.getBoundingClientRect();

            this.railTip = {visible: true, text: element.dataset.shellLabel || '', top: rect.top + rect.height / 2, left: rect.right + 12};
        },

        hideRailTip() {
            this.railTip.visible = false;
        },

        resolvedTheme() {
            if (this.theme === 'system') {
                return this.systemThemeQuery?.matches ? 'dark' : 'light';
            }

            return this.theme === 'dark' ? 'dark' : 'light';
        },

        applyTheme() {
            const theme = this.resolvedTheme();
            const shellElement = this.shellElement || this.$root || this.$el;
            const rootElement = document.documentElement;

            shellElement.dataset.theme = theme;
            shellElement.dataset.themePreference = this.theme;
            shellElement.classList.toggle('dark', theme === 'dark');
            shellElement.style.colorScheme = theme;

            rootElement.dataset.theme = theme;
            rootElement.dataset.themePreference = this.theme;
            rootElement.classList.toggle('dark', theme === 'dark');
            rootElement.style.colorScheme = theme;
        },

        setTheme(theme) {
            this.theme = ['light', 'dark', 'system'].includes(theme) ? theme : 'light';
            this.applyTheme();
            this.persistTheme();
        },

        persistTheme() {
            if (!this.themeUpdateUrl) {
                return;
            }

            const url = this.themeUpdateUrl.replace('__theme__', encodeURIComponent(this.theme));

            fetch(url, {
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                credentials: 'same-origin',
            }).catch(() => {});
        },

        themeButtonClasses(theme) {
            if (this.theme === theme) {
                return 'bg-surface-raised text-fg shadow-sm';
            }

            return 'text-fg-subtle hover:text-fg';
        },

        watchShellChrome() {
            const elements = [this.$refs.shellHeader, this.$refs.shellLeft, this.$refs.shellActions].filter(Boolean);

            if (!elements.length || typeof ResizeObserver === 'undefined') {
                this.scheduleShellMenuLayout();
                return;
            }

            this.shellResizeHandler = () => this.scheduleShellMenuLayout();
            this.shellChromeObserver = new ResizeObserver(this.shellResizeHandler);
            elements.forEach(element => this.shellChromeObserver.observe(element));
            window.addEventListener('resize', this.shellResizeHandler, {passive: true});
            document.fonts?.ready?.then(() => this.scheduleShellMenuLayout());
            this.scheduleShellMenuLayout();
        },

        scheduleShellMenuLayout() {
            if (this.shellLayoutFrame) {
                return;
            }

            this.shellLayoutFrame = requestAnimationFrame(() => {
                this.shellLayoutFrame = null;
                this.updateShellMenuLayout();
                this.revealActiveShellMenuItem();
                this.$nextTick(() => this.updateShellMenuScrollState());
            });
        },

        revealActiveShellMenuItem() {
            const menu = this.$refs.shellMenu;

            // Layout passes (fonts loading, resizes) keep the active item in view until the user scrolls the menu themselves
            if (!menu || this.shellMenuScrolledByUser || menu.scrollWidth <= menu.clientWidth) {
                return;
            }

            if (!this.shellMenuUserScrollHandler) {
                this.shellMenuUserScrollHandler = () => (this.shellMenuScrolledByUser = true);
                ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(event => menu.addEventListener(event, this.shellMenuUserScrollHandler, {passive: true, once: true}));
            }

            const active = menu.querySelector('[aria-current="page"]');

            if (!active) {
                return;
            }

            // Keep the item clear of the 1.5rem edge fades, not just inside the scroll box
            const fade = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.5;
            const menuRect = menu.getBoundingClientRect();
            const itemRect = active.getBoundingClientRect();

            if (itemRect.left < menuRect.left + fade) {
                menu.scrollLeft -= menuRect.left + fade - itemRect.left;
            } else if (itemRect.right > menuRect.right - fade) {
                menu.scrollLeft += itemRect.right - (menuRect.right - fade);
            }
        },

        updateShellMenuLayout() {
            const header = this.$refs.shellHeader;
            const left = this.$refs.shellLeft;
            const menu = this.$refs.shellMenu;
            const right = this.$refs.shellActions;

            if (!header || !left || !menu || !right) {
                this.shellMenuCentered = false;
                return;
            }

            if (menu.dataset.shellMenuAutoCenter !== 'true') {
                this.shellMenuCentered = false;
                this.applyShellMenuCentering(false);
                return;
            }

            const headerRect = header.getBoundingClientRect();
            const leftRect = left.getBoundingClientRect();
            const rightRect = right.getBoundingClientRect();
            const center = headerRect.left + headerRect.width / 2;
            const gutter = 16;
            const centeredWidth = Math.max(0, Math.min(center - leftRect.right - gutter, rightRect.left - center - gutter) * 2);
            const menuItemsWidth = Array.from(menu.children).reduce((width, item) => width + item.getBoundingClientRect().width, 0);

            this.shellMenuCentered = menuItemsWidth <= Math.floor(centeredWidth);
            this.applyShellMenuCentering(this.shellMenuCentered);
        },

        applyShellMenuCentering(centered) {
            const menu = this.$refs.shellMenu;

            if (!menu) {
                return;
            }

            shellMenuCenteredClasses.forEach(className => menu.classList.toggle(className, centered));
        },

        updateShellMenuScrollState() {
            const menu = this.$refs.shellMenu;

            if (!menu) {
                this.menuScrolledFromStart = false;
                this.menuScrolledToEnd = false;
                return;
            }

            this.menuScrolledFromStart = menu.scrollLeft > 0;
            this.menuScrolledToEnd = Math.ceil(menu.scrollLeft + menu.clientWidth) < menu.scrollWidth;
        },

        openPalette(query = '') {
            this.resetPaletteNavigation();
            this.paletteQuery = query;
            this.activeIndex = 0;
            this.menuOpen = false;
            this.accountOpen = false;
            this.teamOpen = false;
            this.themeOpen = false;
            this.paletteOpen = true;
            this.$nextTick(() => {
                this.$refs.paletteSearch?.focus();
                this.$refs.paletteSearch?.setSelectionRange(this.paletteQuery.length, this.paletteQuery.length);
                this.syncPaletteActive();
                this.queueRemoteSearch();
            });
        },

        closePalette() {
            this.paletteOpen = false;
            this.activeIndex = 0;
            this.remoteSearchAbort?.abort();
            this.remoteResults = [];
            this.remoteLoading = false;
            this.resetPaletteNavigation();
        },

        togglePalette(mode = 'empty') {
            const query = mode === 'switcher' ? 'Chief Tools > ' : '';

            // Mode is inferred from the current query so that the filter
            // chips and manual typing stay consistent with the keyboard
            // shortcuts. Cmd+K means "I want the empty palette"; if we're
            // already there, close. If we're in switcher mode, swap to empty
            // without closing. Same logic mirrored for Cmd+J / 'switcher'.
            if (this.paletteOpen) {
                const currentMode = this.paletteQuery.startsWith('Chief Tools > ') ? 'switcher' : 'empty';

                if (currentMode === mode) {
                    this.closePalette();
                    return;
                }

                this.resetPaletteNavigation();
                this.remoteResults = [];
                this.paletteQuery = query;
                this.activeIndex = 0;
                this.$nextTick(() => {
                    this.$refs.paletteSearch?.focus();
                    this.$refs.paletteSearch?.setSelectionRange(query.length, query.length);
                    this.syncPaletteActive();
                    this.queueRemoteSearch();
                });

                return;
            }

            this.openPalette(query);
        },

        closePanels() {
            this.accountOpen = false;
            this.teamOpen = false;
            this.themeOpen = false;
            this.brandOpen = false;
            this.closePalette();
        },

        openBrandMenu(event) {
            // The browser has useful actions for a link too, such as opening it in a new tab
            if (event.shiftKey || event.pointerType === 'touch') {
                return;
            }

            event.preventDefault();
            this.closePanels();
            this.menuOpen = false;
            this.resetBrandCopy();
            this.brandOpen = true;

            // Opened with the keyboard
            if (event.button !== 2) {
                this.focusFirstMenuItem(this.$refs.brandMenu);
            }
        },

        async copyBrandFile(file, url) {
            this.resetBrandCopy();

            let done = false;

            try {
                // Safari only allows this during the click, so the clipboard gets a promise of the file
                const svg = fetch(url).then(async response => {
                    if (!response.ok) {
                        throw new Error(`Could not load ${url}`);
                    }

                    return new Blob([await response.text()], {type: 'text/plain'});
                });

                await navigator.clipboard.write([new ClipboardItem({'text/plain': svg})]);
                done = true;
            } catch (error) {}

            this.brandCopy = {file, done};
            this.brandCopyTimer = setTimeout(() => {
                this.resetBrandCopy();

                if (done) {
                    this.brandOpen = false;
                }
            }, 1500);
        },

        resetBrandCopy() {
            clearTimeout(this.brandCopyTimer);
            this.brandCopy = {file: null, done: false};
        },

        lockPageScroll(locked) {
            document.documentElement.style.overflow = locked ? 'hidden' : '';
        },

        menuItems(menu) {
            return [...(menu?.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])') ?? [])].filter(item => item.offsetParent !== null);
        },

        focusMenuItem(menu, delta) {
            const items = this.menuItems(menu);

            if (!items.length) {
                return;
            }

            const index = items.indexOf(document.activeElement);
            const next = index === -1 ? (delta > 0 ? 0 : items.length - 1) : (index + delta + items.length) % items.length;

            items[next].focus();
        },

        focusFirstMenuItem(menu) {
            // Alpine holds next ticks until the menu's enter transition made it visible
            this.$nextTick(() => {
                if (!menu.contains(document.activeElement)) {
                    this.focusMenuItem(menu, 1);
                }
            });
        },

        normalize(value) {
            return normalize(value);
        },

        fuzzy(value, query) {
            const haystack = normalize(value);
            const needle = normalize(query);

            if (!needle) {
                return true;
            }

            let position = 0;

            for (const character of needle) {
                position = haystack.indexOf(character, position);

                if (position === -1) {
                    return false;
                }

                position++;
            }

            return true;
        },

        commandParts(query) {
            return commandParts(query);
        },

        commandScore(query, title, category, body = '') {
            const parts = commandParts(query);

            if (parts.scoped && !this.fuzzy(category, parts.scope)) {
                return 0;
            }

            const heading = normalize(title);
            const details = normalize(body);
            const categoryText = normalize(category);
            const term = normalize(parts.term);
            const combined = `${categoryText} ${heading} ${details}`;

            if (!term) {
                return parts.scoped ? 20 : 10;
            }

            if (heading === term || categoryText === term) {
                return 1000;
            }

            if (heading.startsWith(term)) {
                return 950 - heading.length;
            }

            if (heading.split(' ').some(word => word.startsWith(term))) {
                return 900 - heading.indexOf(term);
            }

            if (heading.includes(term)) {
                return 750 - heading.indexOf(term);
            }

            if (this.fuzzy(heading, term)) {
                return 550 - Math.max(0, heading.length - term.length);
            }

            if (term.length <= 2) {
                if (details.split(' ').some(word => word.startsWith(term))) {
                    return 250 - details.indexOf(term);
                }

                if (details.includes(term)) {
                    return 100 - details.indexOf(term);
                }

                return 0;
            }

            if (details.split(' ').some(word => word.startsWith(term))) {
                return 450 - details.indexOf(term);
            }

            if (details.includes(term)) {
                return 300 - details.indexOf(term);
            }

            if (combined.includes(term)) {
                return 250 - combined.indexOf(term);
            }

            if (this.fuzzy(details, term)) {
                return 100 - Math.max(0, details.length - term.length);
            }

            if (this.fuzzy(combined, term)) {
                return 50 - Math.max(0, combined.length - term.length);
            }

            return 0;
        },

        commandOrder(query, title, category, body = '') {
            const score = this.commandScore(query, title, category, body);

            return score > 0 ? 10000 - score : 10000;
        },

        paletteItemOrder(query, title, category, body = '', unfilteredOrder = 10000) {
            const parts = commandParts(query);

            if (!parts.scoped && !normalize(parts.term)) {
                return unfilteredOrder;
            }

            return this.commandOrder(query, title, category, body);
        },

        matchesCommand(query, title, category, body = '') {
            return this.commandScore(query, title, category, body) > 0;
        },

        paletteQueryChanged() {
            this.activeIndex = 0;
            this.queueRemoteSearch();
            this.$nextTick(() => this.syncPaletteActive());
        },

        setPaletteQuery(query) {
            this.paletteQuery = query;
            this.paletteQueryChanged();
            this.$nextTick(() => this.$refs.paletteSearch?.focus());
        },

        shouldSearchRemote() {
            if (!this.remoteSearchUrl || this.hasNestedPaletteContext()) {
                return false;
            }

            const parts = commandParts(this.paletteQuery);
            const term = normalize(parts.term);

            return term.length >= (parts.scoped ? 1 : 2);
        },

        queueRemoteSearch() {
            clearTimeout(this.remoteSearchTimer);

            if (this.hasNestedPaletteContext()) {
                this.remoteSearchAbort?.abort();
                this.remoteLoading = false;
                this.remoteError = false;
                return;
            }

            if (!this.shouldSearchRemote()) {
                this.remoteSearchAbort?.abort();
                this.remoteResults = [];
                this.remoteLoading = false;
                this.remoteError = false;
                return;
            }

            this.remoteSearchTimer = setTimeout(() => this.fetchRemoteSearch(), 150);
        },

        fetchRemoteSearch() {
            if (!this.shouldSearchRemote()) {
                return;
            }

            this.remoteSearchAbort?.abort();
            this.remoteSearchAbort = new AbortController();
            this.remoteLoading = true;
            this.remoteError = false;

            const url = new URL(this.remoteSearchUrl, window.location.origin);
            url.searchParams.set('q', this.paletteQuery);
            url.searchParams.set('limit', '8');

            const headers = {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            };

            // Search the team of this page, the session holds the team of the page opened last which can be another tab
            if (this.shellElement.dataset.teamSlug) {
                headers['X-Chief-Team'] = this.shellElement.dataset.teamSlug;
            }

            fetch(url, {
                headers,
                credentials: 'same-origin',
                signal: this.remoteSearchAbort.signal,
            })
                .then(response => {
                    if (!response.ok) {
                        throw new Error('Command palette search failed');
                    }

                    return response.json();
                })
                .then(payload => {
                    this.remoteResults = Array.isArray(payload.data) ? payload.data : [];
                    this.remoteLoading = false;
                    this.$nextTick(() => this.syncPaletteActive());
                })
                .catch(error => {
                    if (error.name === 'AbortError') {
                        return;
                    }

                    this.remoteResults = [];
                    this.remoteLoading = false;
                    this.remoteError = true;
                    this.$nextTick(() => this.syncPaletteActive());
                });
        },

        visiblePaletteItems() {
            return Array.from(this.$refs.paletteItems?.querySelectorAll('[data-shell-command]') || [])
                .filter(item => item.offsetParent !== null)
                .sort((a, b) => Number(a.style.order || 10000) - Number(b.style.order || 10000));
        },

        hasPaletteItems() {
            return this.visiblePaletteItems().length > 0;
        },

        hasPaletteSearchTerm() {
            return normalize(commandParts(this.paletteQuery).term).length > 0;
        },

        hasNestedPaletteContext() {
            return this.paletteNavigationStack.length > 0;
        },

        paletteContextTitle() {
            return this.paletteContextLabels.join(' > ');
        },

        resetPaletteNavigation() {
            this.paletteNavigationStack = [];
            this.paletteContextLabels = [];
        },

        hasPaletteChildren(result) {
            return Array.isArray(result?.children) && result.children.length > 0;
        },

        enterPaletteChildren(result) {
            if (!this.hasPaletteChildren(result)) {
                return false;
            }

            this.remoteSearchAbort?.abort();
            this.paletteNavigationStack.push({
                query: this.paletteQuery,
                results: this.remoteResults,
                activeIndex: this.activeIndex,
            });
            this.paletteContextLabels.push(result.title || '');
            this.paletteQuery = '';
            this.remoteResults = result.children;
            this.remoteLoading = false;
            this.remoteError = false;
            this.activeIndex = 0;
            this.$nextTick(() => {
                this.$refs.paletteSearch?.focus();
                this.syncPaletteActive();
            });

            return true;
        },

        leavePaletteContext() {
            const parent = this.paletteNavigationStack.pop();

            if (!parent) {
                return false;
            }

            this.paletteContextLabels.pop();
            this.paletteQuery = parent.query;
            this.remoteResults = parent.results;
            this.remoteLoading = false;
            this.remoteError = false;
            this.activeIndex = parent.activeIndex;
            this.$nextTick(() => {
                this.$refs.paletteSearch?.focus();
                this.$refs.paletteSearch?.setSelectionRange(this.paletteQuery.length, this.paletteQuery.length);
                this.syncPaletteActive();
            });

            return true;
        },

        remoteResultForItem(item) {
            const id = item?.dataset?.shellCommandId;

            if (!id) {
                return null;
            }

            return this.remoteResults.find(result => String(result.id) === id) || null;
        },

        activePaletteResult() {
            return this.remoteResultForItem(this.visiblePaletteItems()[this.activeIndex]);
        },

        activePaletteHasChildren() {
            return this.hasPaletteChildren(this.activePaletteResult());
        },

        drillIntoPalette() {
            return this.enterPaletteChildren(this.activePaletteResult());
        },

        handlePaletteRight(event) {
            const input = event.currentTarget;
            const caretAtEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;

            if (caretAtEnd && this.drillIntoPalette()) {
                event.preventDefault();
            }
        },

        handlePaletteLeft(event) {
            const input = event.currentTarget;
            const caretAtStart = input.selectionStart === 0 && input.selectionEnd === 0;

            if (this.hasNestedPaletteContext() && !this.hasPaletteSearchTerm() && caretAtStart) {
                event.preventDefault();
                this.leavePaletteContext();
            }
        },

        handlePaletteBackspace(event) {
            if (this.hasNestedPaletteContext() && !this.hasPaletteSearchTerm()) {
                event.preventDefault();
                this.leavePaletteContext();
            }
        },

        syncPaletteActive() {
            const items = this.visiblePaletteItems();

            if (items.length === 0) {
                this.activeIndex = 0;
                return;
            }

            this.activeIndex = Math.max(0, Math.min(this.activeIndex, items.length - 1));

            items.forEach((item, index) => {
                if (index === this.activeIndex) {
                    item.setAttribute('data-active', 'true');
                    item.scrollIntoView({block: 'nearest'});
                } else {
                    item.removeAttribute('data-active');
                }
            });
        },

        movePalette(delta) {
            const items = this.visiblePaletteItems();

            if (items.length === 0) {
                return;
            }

            this.activeIndex = (this.activeIndex + delta + items.length) % items.length;
            this.syncPaletteActive();
        },

        activatePalette() {
            const item = this.visiblePaletteItems()[this.activeIndex];

            if (!item) {
                return;
            }

            (item.querySelector?.('[data-shell-command-primary]') || item).click();
        },
    };
}

export function registerChiefShell(Alpine = currentAlpine()) {
    registerChiefShellBridge();

    if (!Alpine || registeredAlpineInstances.has(Alpine)) {
        return false;
    }

    Alpine.data('chiefShell', chiefShell);
    registeredAlpineInstances.add(Alpine);

    return true;
}

export {chiefShell};
