import {Brand, Button, Dropdown, Header, Main, Modal, Navbar, Navlist, Profile, Spacer, modal} from '@fluxui-dev/react';
import {useCallback, type CSSProperties, type ReactNode} from 'react';

import type {ShellMenuItem, ShellTheme} from '../shell-data.js';
import {CommandPalette, openCommandPalette} from './CommandPalette.js';
import {useChiefShell, useShellMenu} from './context.js';
import {FontAwesomeIcon} from './icon.js';
import {useChiefTheme} from './theme.js';

const MOBILE_MENU = 'chief-shell-mobile-menu';

const themes: Array<{theme: ShellTheme; label: string; icon: string}> = [
    {theme: 'light', label: 'Light', icon: 'fa-sun-bright'},
    {theme: 'dark', label: 'Dark', icon: 'fa-moon'},
    {theme: 'system', label: 'System', icon: 'fa-display'},
];

const label = (item: ShellMenuItem) => String(item.text ?? item.label ?? '');

const badge = (item: ShellMenuItem) => (item.badge === null || item.badge === undefined || item.badge === '' || item.badge === 0 ? null : item.badge);

function csrfToken(): string {
    return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
}

export type ChiefShellProps = {
    /** The page. */
    children: ReactNode;
    /**
     * Navigates to a URL the palette chose, by default a full page load. Pass the router's navigate for in-app URLs;
     * the shell already sends links in its menus through ChiefShellProvider's `link`.
     */
    navigate?: (href: string) => void;
};

/**
 * The Chief Tools shell around a single page app: the tool's logo, the menu, the team menu, the app switcher, the
 * account menu with the theme, and the command palette, from the same data as the Blade shell.
 */
export function ChiefShell({children, navigate}: ChiefShellProps) {
    const {data} = useChiefShell();
    const menu = useShellMenu();
    const {theme, setTheme} = useChiefTheme(data.theme.preference, data.theme.updateUrl);

    const go = useCallback(
        (href: string, target: string | null) => {
            const url = new URL(href, window.location.href);

            if (target === '_blank') {
                window.open(url, '_blank', 'noopener');
            } else if (navigate && url.origin === window.location.origin) {
                navigate(url.pathname + url.search + url.hash);
            } else {
                window.location.assign(url);
            }
        },
        [navigate]
    );

    const menuItems = [...menu.main, ...menu.pinned];

    return (
        <div className="min-h-screen" style={data.tool.color ? ({'--brand-color': data.tool.color} as CSSProperties) : undefined}>
            <Header container sticky className="border-b border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                <Button
                    variant="ghost"
                    square
                    className="md:hidden"
                    aria-label="Menu"
                    onClick={() => modal(MOBILE_MENU).open()}
                    icon={<FontAwesomeIcon icon="fa fa-bars" />}
                />

                <Brand href={data.tool.href} name={data.tool.name} logo={data.tool.logo ?? <FontAwesomeIcon icon={data.tool.icon} />} className="me-4" />

                <Navbar className="max-md:hidden">
                    {menuItems.map(item => (
                        <Navbar.Item
                            key={item.href ?? label(item)}
                            href={item.href ?? '#'}
                            current={Boolean(item.active)}
                            icon={<FontAwesomeIcon icon={item.icon} />}
                            badge={badge(item)}
                            target={item.target ?? undefined}
                        >
                            {label(item)}
                        </Navbar.Item>
                    ))}
                </Navbar>

                <Spacer />

                {data.palette.enabled && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={openCommandPalette}
                        icon={<FontAwesomeIcon icon="fa fa-magnifying-glass" />}
                        aria-label="Search or jump to..."
                        className="me-1"
                    >
                        <span className="max-sm:hidden">Search</span>
                        <kbd className="ms-2 text-xs text-zinc-400 max-sm:hidden">⌘K</kbd>
                    </Button>
                )}

                {data.apps.enabled && data.apps.items.length > 0 && (
                    <Dropdown position="bottom" align="end">
                        <Dropdown.Trigger>
                            <Button variant="ghost" square aria-label="Chief Tools" icon={<FontAwesomeIcon icon="fad fa-grid-2" />} />
                        </Dropdown.Trigger>
                        <Dropdown.Menu>
                            <Dropdown.Heading>Chief Tools</Dropdown.Heading>
                            {data.apps.items.map(app => (
                                <Dropdown.Item
                                    key={app.id}
                                    href={app.href}
                                    target={app.target ?? undefined}
                                    icon={<FontAwesomeIcon icon={app.icon} />}
                                    suffix={app.badge ?? undefined}
                                >
                                    {app.name}
                                </Dropdown.Item>
                            ))}
                            <Dropdown.Separator />
                            <Dropdown.Item href={data.apps.allUrl} target="_blank" icon={<FontAwesomeIcon icon="fa-toolbox" />}>
                                All apps
                            </Dropdown.Item>
                        </Dropdown.Menu>
                    </Dropdown>
                )}

                {data.team.visible && (
                    <Dropdown position="bottom" align="end">
                        <Dropdown.Trigger>
                            <Profile
                                name={data.team.label ?? ''}
                                avatar={data.team.current?.avatarUrl ?? null}
                                chevron
                                className="max-sm:[&_[data-flux-profile-name]]:hidden"
                            />
                        </Dropdown.Trigger>
                        <Dropdown.Menu>
                            <Dropdown.Heading>{data.team.label}</Dropdown.Heading>
                            {data.team.current?.planUrl && (
                                <Dropdown.Item href={data.team.current.planUrl} target="_blank" icon={<FontAwesomeIcon icon="fa-credit-card" />}>
                                    Plan
                                </Dropdown.Item>
                            )}
                            {data.team.current?.manageUrl && (
                                <Dropdown.Item href={data.team.current.manageUrl} target="_blank" icon={<FontAwesomeIcon icon="fa-gear" />}>
                                    Settings
                                </Dropdown.Item>
                            )}
                            {(data.team.others.length > 0 || data.team.globalUrl) && <Dropdown.Separator />}
                            {data.team.globalUrl && (
                                <Dropdown.Item href={data.team.globalUrl} icon={<FontAwesomeIcon icon="fa-layer-group" />}>
                                    All teams
                                </Dropdown.Item>
                            )}
                            {data.team.others.map(team =>
                                team.href ? (
                                    <Dropdown.Item
                                        key={team.slug}
                                        href={team.href}
                                        target={team.restricted ? '_blank' : undefined}
                                        icon={<img src={team.avatarUrl} alt="" className="size-4 rounded" />}
                                        suffix={team.restricted ? <FontAwesomeIcon icon="fa-lock" /> : undefined}
                                    >
                                        {team.name}
                                    </Dropdown.Item>
                                ) : null
                            )}
                            {(data.team.newUrl || data.team.manageUrl) && <Dropdown.Separator />}
                            {data.team.newUrl && (
                                <Dropdown.Item href={data.team.newUrl} icon={<FontAwesomeIcon icon="fa-plus" />}>
                                    New team
                                </Dropdown.Item>
                            )}
                            {data.team.manageUrl && (
                                <Dropdown.Item href={data.team.manageUrl} target="_blank" icon={<FontAwesomeIcon icon="fa-people-group" />}>
                                    Manage teams
                                </Dropdown.Item>
                            )}
                        </Dropdown.Menu>
                    </Dropdown>
                )}

                {data.account && (
                    <Dropdown position="bottom" align="end">
                        <Dropdown.Trigger>
                            <Profile avatar={data.account.avatarUrl} name={data.account.name} className="[&_[data-flux-profile-name]]:hidden" />
                        </Dropdown.Trigger>
                        <Dropdown.Menu>
                            <Dropdown.Heading>
                                <span className="block truncate font-medium text-zinc-800 dark:text-white">{data.account.name}</span>
                                <span className="block truncate font-normal">{data.account.email}</span>
                            </Dropdown.Heading>
                            {data.theme.selectable && (
                                <Dropdown.RadioGroup value={theme} onValueChange={value => setTheme(value as ShellTheme)}>
                                    {themes.map(option => (
                                        <Dropdown.Radio key={option.theme} value={option.theme} keepOpen>
                                            {option.label}
                                        </Dropdown.Radio>
                                    ))}
                                </Dropdown.RadioGroup>
                            )}
                            {data.account.links.map((link, index) => (
                                <div key={link.href} className="contents">
                                    {index === 0 || data.account!.links[index - 1].group !== link.group ? <Dropdown.Separator /> : null}
                                    <Dropdown.Item href={link.href} target={link.target ?? undefined} icon={<FontAwesomeIcon icon={link.icon} />}>
                                        {link.label}
                                    </Dropdown.Item>
                                </div>
                            ))}
                            {data.account.logoutUrl && (
                                <>
                                    <Dropdown.Separator />
                                    <form method="POST" action={data.account.logoutUrl}>
                                        <input type="hidden" name="_token" value={csrfToken()} />
                                        <Dropdown.Item render={<button type="submit" className="w-full" />} icon={<FontAwesomeIcon icon="fa fa-sign-out" />}>
                                            Sign out
                                        </Dropdown.Item>
                                    </form>
                                </>
                            )}
                        </Dropdown.Menu>
                    </Dropdown>
                )}
            </Header>

            <Modal name={MOBILE_MENU} flyout position="left" className="w-72">
                <Navlist>
                    {menuItems.map(item => (
                        <Navlist.Item
                            key={item.href ?? label(item)}
                            href={item.href ?? '#'}
                            current={Boolean(item.active)}
                            icon={<FontAwesomeIcon icon={item.icon} />}
                            badge={badge(item)}
                            onClick={() => modal(MOBILE_MENU).close()}
                        >
                            {label(item)}
                        </Navlist.Item>
                    ))}
                </Navlist>
            </Modal>

            <CommandPalette navigate={go} />

            <Main container>{children}</Main>
        </div>
    );
}
