import {createContext, useContext, type AnchorHTMLAttributes, type ComponentType, type ReactNode} from 'react';

/** The props the app's link component gets: those of an anchor, with its `href`. */
export type ChiefLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {href: string};

const LinkContext = createContext<ComponentType<ChiefLinkProps> | null>(null);

/**
 * Gives the SDK's components the app's link component, the same one the app passes to `FluxProvider` (such as one that
 * routes paths of a single page app within it). Without it, links are plain anchors that load the page.
 */
export function ChiefLinkProvider({link, children}: {link: ComponentType<ChiefLinkProps>; children: ReactNode}) {
    return <LinkContext.Provider value={link}>{children}</LinkContext.Provider>;
}

/** A link through the app's link component (see `ChiefLinkProvider`), styled by its own classes only, unlike Flux's `Link`. */
export function ChiefLink(props: ChiefLinkProps) {
    const Link = useContext(LinkContext);

    return Link ? <Link {...props} /> : <a {...props} />;
}
