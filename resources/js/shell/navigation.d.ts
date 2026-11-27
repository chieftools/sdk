export declare const NAVIGATE_EVENT: 'chief:navigate';
export declare const NAVIGATED_EVENT: 'chief:navigated';

export type ShellNavigateEvent = CustomEvent<{url: string}>;

export declare function urlMatchesPattern(url: string | URL, pattern: string): boolean;
export declare function requestNavigation(url: string): boolean;
export declare function announceNavigation(url?: string): void;
export declare function markActiveMenuItems(url: string, root?: ParentNode): void;
export declare function isNavigationClick(event: MouseEvent, link: HTMLAnchorElement): boolean;
export declare function listenForNavigation(): void;

declare global {
    interface WindowEventMap {
        'chief:navigate': ShellNavigateEvent;
        'chief:navigated': ShellNavigateEvent;
    }
}
