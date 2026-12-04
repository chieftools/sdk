import type {ReactNode} from 'react';

import {focusIfNavigated} from '../focus';
import {ChiefLink} from '../link';

export type Crumb = {label: string; href?: string};

/**
 * The page header of every Chief Tools app: the SDK's `x-tw::page-header` (home icon, breadcrumbs, title with its
 * icon, actions on the right), the same markup and classes so React pages line up with the Blade and Livewire ones.
 * Only the top padding: the page's `space-y-4` puts the same 16px between header and content as the Livewire apps.
 * `aside` is small muted text after the title, such as a count. `icon` is a Font Awesome light icon (`fa-code`), or a
 * full class for other styles (`fab fa-github`).
 */
export function PageHeader({title, icon, crumbs = [], actions, aside}: {title: ReactNode; icon?: string; crumbs?: Crumb[]; actions?: ReactNode; aside?: ReactNode}) {
    return (
        <header className="pt-4">
            <div className="mx-auto flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                <div className="min-w-0 flex-[1_1_max-content]">
                    {crumbs.length > 0 && (
                        <nav className="flex" aria-label="Breadcrumbs">
                            <ol className="ml-1.5 flex items-center space-x-2">
                                <li>
                                    <div>
                                        <a href={(window as {HOME?: string}).HOME ?? '/'} className="text-brand-500 hover:text-brand-700" aria-label="Home">
                                            <i className="fa fa-fw fa-house text-brand text-sm" aria-hidden="true" />
                                        </a>
                                    </div>
                                </li>
                                {crumbs.map((crumb, index) => (
                                    <li key={`${crumb.label}-${index}`}>
                                        <div className="flex items-center">
                                            <i className="fas fa-fw fa-chevron-right text-muted text-xs" aria-hidden="true" />
                                            {index === crumbs.length - 1 || !crumb.href ? (
                                                <span className="text-fg-muted ml-2 text-sm">{crumb.label}</span>
                                            ) : (
                                                <ChiefLink href={crumb.href} className="text-brand-500 hover:text-brand-700 ml-2 text-sm">
                                                    {crumb.label}
                                                </ChiefLink>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </nav>
                    )}

                    {/* Focused after navigating within the app (see `main.tsx`), so keyboard and screen reader users start at the page */}
                    <h1 ref={focusIfNavigated} tabIndex={-1} className="text-fg mt-2 text-2xl leading-7 outline-none sm:truncate">
                        {icon && <i className={`${icon.includes(' ') ? icon : `fal ${icon}`} fa-fw text-fg-subtle`} aria-hidden="true" />} {title}
                        {aside && <span className="text-fg-muted ml-1.5 text-base">{aside}</span>}
                    </h1>
                </div>

                {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
            </div>
        </header>
    );
}
